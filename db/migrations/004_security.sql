-- =====================================================================
-- LEXCONTROL · Migración 004 · Seguridad: auditoría, RLS y privilegios
-- =====================================================================

-- ---------- Auditoría (append-only) ----------
CREATE TABLE audit_logs (
  id               bigserial PRIMARY KEY,
  organization_id  uuid NOT NULL,
  user_id          uuid,
  table_name       text NOT NULL,
  record_id        text,
  action           text NOT NULL,   -- insert | update | delete | restore | hard_delete
  changed_fields   text[],
  old_data         jsonb,
  new_data         jsonb,
  request_ip       text,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON audit_logs(organization_id, created_at DESC);
CREATE INDEX ON audit_logs(organization_id, table_name, record_id);

-- SECURITY DEFINER: escribe aunque la aplicación no tenga INSERT sobre audit_logs.
CREATE OR REPLACE FUNCTION audit_row() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_old jsonb := CASE WHEN TG_OP IN ('UPDATE','DELETE') THEN to_jsonb(OLD) ELSE NULL END;
  v_new jsonb := CASE WHEN TG_OP IN ('UPDATE','INSERT') THEN to_jsonb(NEW) ELSE NULL END;
  v_row jsonb := coalesce(v_new, v_old);
  v_org uuid;
  v_action text := lower(TG_OP);
  v_fields text[];
  k text;
BEGIN
  IF TG_TABLE_NAME = 'organizations' THEN
    v_org := (v_row->>'id')::uuid;
  ELSE
    v_org := (v_row->>'organization_id')::uuid;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    SELECT array_agg(key) INTO v_fields
    FROM jsonb_each(v_new) n
    WHERE n.key NOT IN ('updated_at') AND n.value IS DISTINCT FROM v_old->n.key;
    IF v_fields IS NULL THEN RETURN NULL; END IF;  -- sin cambios reales
    IF (v_old->>'deleted_at') IS NULL AND (v_new->>'deleted_at') IS NOT NULL THEN v_action := 'delete';
    ELSIF (v_old->>'deleted_at') IS NOT NULL AND (v_new->>'deleted_at') IS NULL THEN v_action := 'restore';
    END IF;
  ELSIF TG_OP = 'DELETE' THEN
    v_action := 'hard_delete';
  END IF;

  -- Nunca registrar secretos
  v_old := v_old - 'password_hash' - 'extracted_text';
  v_new := v_new - 'password_hash' - 'extracted_text';

  INSERT INTO audit_logs(organization_id, user_id, table_name, record_id, action, changed_fields, old_data, new_data, request_ip)
  VALUES (v_org, app_user_id(), TG_TABLE_NAME,
          coalesce(v_row->>'id', v_row->>'matter_id'),
          v_action, v_fields, v_old, v_new,
          NULLIF(current_setting('app.ip', true), ''));
  RETURN NULL;
END $$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['organizations','roles','memberships','clients','cases','matter_statuses','matters',
    'matter_assignees','proceedings','non_working_days','term_rules','deadlines','tasks','events','documents',
    'document_versions','fee_agreements','fee_installments','invoices','incomes','expenses']
  LOOP
    EXECUTE format('CREATE TRIGGER trg_audit AFTER INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION audit_row()', t);
  END LOOP;
END $$;

-- ---------- Alcance por expediente ----------
-- app.scope_all = '1' cuando el usuario puede ver todos los expedientes.
CREATE OR REPLACE FUNCTION app_can_see_matter(p_matter uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT p_matter IS NULL
      OR current_setting('app.scope_all', true) = '1'
      OR EXISTS (SELECT 1 FROM matters m WHERE m.id = p_matter AND m.responsible_id = app_user_id())
      OR EXISTS (SELECT 1 FROM matter_assignees a WHERE a.matter_id = p_matter AND a.user_id = app_user_id())
$$;

CREATE OR REPLACE FUNCTION app_can_see_case(p_case uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT p_case IS NULL
      OR current_setting('app.scope_all', true) = '1'
      OR EXISTS (SELECT 1 FROM cases c WHERE c.id = p_case AND c.responsible_id = app_user_id())
      OR EXISTS (SELECT 1 FROM matters m WHERE m.case_id = p_case AND m.deleted_at IS NULL AND app_can_see_matter(m.id))
$$;

-- ---------- Row Level Security: aislamiento entre organizaciones ----------
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['roles','memberships','counters','clients','cases','matter_statuses','matters',
    'matter_assignees','matter_status_history','proceedings','non_working_days','term_rules','deadlines',
    'tasks','events','documents','document_versions','fee_agreements','fee_installments','invoices',
    'incomes','expenses','notifications','audit_logs']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON %I
                      USING (organization_id = app_org_id())
                      WITH CHECK (organization_id = app_org_id())$p$, t);
  END LOOP;
END $$;
-- El dueño del esquema (migraciones / funciones SECURITY DEFINER) necesita
-- operar sin contexto de tenant: política adicional solo para él.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['roles','memberships','counters','clients','cases','matter_statuses','matters',
    'matter_assignees','matter_status_history','proceedings','non_working_days','term_rules','deadlines',
    'tasks','events','documents','document_versions','fee_agreements','fee_installments','invoices',
    'incomes','expenses','notifications','audit_logs']
  LOOP
    EXECUTE format('CREATE POLICY owner_all ON %I TO lexcontrol_owner USING (true) WITH CHECK (true)', t);
  END LOOP;
END $$;

-- Las notificaciones son además personales.
CREATE POLICY own_notifications ON notifications AS RESTRICTIVE
  USING (user_id = app_user_id() OR current_user = 'lexcontrol_owner');

ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE organizations FORCE ROW LEVEL SECURITY;
CREATE POLICY org_self ON organizations USING (id = app_org_id()) WITH CHECK (id = app_org_id());
CREATE POLICY owner_all ON organizations TO lexcontrol_owner USING (true) WITH CHECK (true);

-- ---------- Funciones globales controladas (SECURITY DEFINER) ----------
-- Lista de organizaciones a las que pertenece un usuario.
CREATE OR REPLACE FUNCTION user_organizations(p_user uuid)
RETURNS TABLE(organization_id uuid, organization_name text, role_name text, is_demo boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT o.id, o.name, r.name, o.is_demo
  FROM memberships m
  JOIN organizations o ON o.id = m.organization_id
  JOIN roles r ON r.id = m.role_id
  WHERE m.user_id = p_user AND m.is_active
  ORDER BY o.name
$$;

-- Crea una organización con roles del sistema, estados procesales y la
-- membresía de administrador para quien la crea.
CREATE OR REPLACE FUNCTION create_organization(p_user uuid, p_name text, p_nit text, p_city text, p_demo boolean DEFAULT false)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_org uuid; v_admin uuid; i int := 0; s record;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM users WHERE id = p_user AND is_active) THEN
    RAISE EXCEPTION 'Usuario inválido';
  END IF;
  INSERT INTO organizations(name, nit, city, created_by, is_demo)
  VALUES (trim(p_name), NULLIF(trim(p_nit),''), NULLIF(trim(p_city),''), p_user, p_demo)
  RETURNING id INTO v_org;

  INSERT INTO roles(organization_id, key, name, description, permissions, is_system) VALUES
  (v_org,'admin','Administrador','Gestiona toda la organización',
    ARRAY['org.manage','audit.view','clients.view','clients.manage','matters.view_all','matters.manage','proceedings.manage',
          'agenda.manage','tasks.manage','tasks.view_team','documents.view','documents.manage','finance.view','finance.manage',
          'reports.view','records.delete','terms.configure'], true),
  (v_org,'socio','Socio / Director','Dirección jurídica con acceso completo a la operación',
    ARRAY['audit.view','clients.view','clients.manage','matters.view_all','matters.manage','proceedings.manage',
          'agenda.manage','tasks.manage','tasks.view_team','documents.view','documents.manage','finance.view','finance.manage',
          'reports.view','records.delete','terms.configure'], true),
  (v_org,'abogado','Abogado','Gestiona los expedientes que tiene asignados',
    ARRAY['clients.view','clients.manage','matters.manage','proceedings.manage','agenda.manage','tasks.manage',
          'tasks.view_team','documents.view','documents.manage','finance.view','reports.view'], true),
  (v_org,'abogado_auxiliar','Abogado auxiliar','Apoya los expedientes asignados',
    ARRAY['clients.view','proceedings.manage','agenda.manage','tasks.manage','documents.view','documents.manage'], true),
  (v_org,'asistente','Asistente jurídico','Documentos, agenda y tareas según autorización',
    ARRAY['clients.view','matters.view_all','agenda.manage','tasks.manage','tasks.view_team','documents.view','documents.manage'], true),
  (v_org,'administrativo','Auxiliar administrativo','Registro de información financiera',
    ARRAY['clients.view','matters.view_all','finance.view','finance.manage','reports.view'], true);

  SELECT id INTO v_admin FROM roles WHERE organization_id = v_org AND key = 'admin';
  INSERT INTO memberships(organization_id, user_id, role_id) VALUES (v_org, p_user, v_admin);

  FOR s IN SELECT * FROM (VALUES
     ('Por iniciar','slate',false),('En preparación','sky',false),('Presentado','blue',false),
     ('Admitido','indigo',false),('En trámite','cyan',false),('En audiencia','violet',false),
     ('Pendiente de decisión','amber',false),('Segunda instancia','orange',false),('En ejecución','teal',false),
     ('Suspendido','rose',false),('Terminado','emerald',true),('Archivado','zinc',true)) AS t(n,c,term)
  LOOP
    i := i + 1;
    INSERT INTO matter_statuses(organization_id, name, color, sort_order, is_terminal) VALUES (v_org, s.n, s.c, i, s.term);
  END LOOP;
  RETURN v_org;
END $$;

-- Busca un usuario por correo (para vincular miembros). Solo devuelve el id.
CREATE OR REPLACE FUNCTION find_user_by_email(p_email text) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id FROM users WHERE email = p_email::citext
$$;

-- ---------- Privilegios mínimos para el rol de aplicación ----------
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO lexcontrol_app;
GRANT SELECT, INSERT, UPDATE ON users, sessions TO lexcontrol_app;
GRANT SELECT, INSERT ON login_attempts TO lexcontrol_app;
GRANT SELECT, UPDATE ON organizations TO lexcontrol_app;
GRANT SELECT, INSERT, UPDATE ON roles, memberships, counters, clients, cases, matter_statuses, matters,
  proceedings, term_rules, deadlines, tasks, events, documents, fee_agreements, fee_installments,
  invoices, incomes, expenses, notifications, non_working_days TO lexcontrol_app;
GRANT SELECT, INSERT ON matter_status_history, document_versions TO lexcontrol_app;
-- DELETE físico solo en tablas de vínculo / configuración. Los registros
-- jurídicos y financieros solo admiten borrado lógico (deleted_at).
GRANT SELECT, INSERT, DELETE ON matter_assignees TO lexcontrol_app;
GRANT DELETE ON notifications, non_working_days TO lexcontrol_app;
GRANT SELECT ON audit_logs TO lexcontrol_app;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO lexcontrol_app;
GRANT EXECUTE ON FUNCTION user_organizations(uuid), create_organization(uuid,text,text,text,boolean),
  find_user_by_email(text) TO lexcontrol_app;
