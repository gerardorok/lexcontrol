-- =====================================================================
-- LEXCONTROL · Migración 002 · Dominio jurídico
-- Clientes → Casos → Expedientes, actuaciones, términos, agenda, tareas.
-- Todas las FK incluyen organization_id: es imposible enlazar registros
-- de organizaciones distintas, incluso por error de la aplicación.
-- =====================================================================

CREATE TABLE clients (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  code             text NOT NULL,
  person_type      text NOT NULL CHECK (person_type IN ('natural','juridica')),
  full_name        text NOT NULL CHECK (length(trim(full_name)) BETWEEN 2 AND 250),
  id_type          text NOT NULL CHECK (id_type IN ('CC','CE','NIT','PA','TI','PEP','PPT','OTRO')),
  id_number        text NOT NULL CHECK (length(trim(id_number)) BETWEEN 3 AND 30),
  address          text,
  city             text,
  department       text,
  phone            text,
  email            citext,
  legal_rep_name   text,
  legal_rep_id     text,
  notes            text,
  status           text NOT NULL DEFAULT 'activo' CHECK (status IN ('activo','inactivo','potencial')),
  is_demo          boolean NOT NULL DEFAULT false,
  created_by       uuid REFERENCES users(id),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  deleted_at       timestamptz,
  deleted_by       uuid REFERENCES users(id),
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, code)
);
CREATE UNIQUE INDEX clients_identity_uq ON clients(organization_id, id_type, id_number) WHERE deleted_at IS NULL;
CREATE INDEX clients_name_trgm ON clients USING gin (full_name gin_trgm_ops);
CREATE TRIGGER trg_clients_code BEFORE INSERT ON clients FOR EACH ROW EXECUTE FUNCTION assign_code('CLI','4','none');
CREATE TRIGGER trg_clients_immut BEFORE UPDATE ON clients FOR EACH ROW EXECUTE FUNCTION forbid_code_change();
CREATE TRIGGER trg_clients_updated BEFORE UPDATE ON clients FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE cases (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  code             text NOT NULL,
  client_id        uuid NOT NULL,
  title            text NOT NULL CHECK (length(trim(title)) BETWEEN 2 AND 250),
  description      text,
  specialty        text NOT NULL,
  action_type      text,
  responsible_id   uuid,
  opened_at        date NOT NULL DEFAULT (now() AT TIME ZONE 'America/Bogota')::date,
  status           text NOT NULL DEFAULT 'abierto' CHECK (status IN ('abierto','en_curso','suspendido','cerrado')),
  notes            text,
  is_demo          boolean NOT NULL DEFAULT false,
  created_by       uuid REFERENCES users(id),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  deleted_at       timestamptz,
  deleted_by       uuid REFERENCES users(id),
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, code),
  FOREIGN KEY (organization_id, client_id) REFERENCES clients(organization_id, id),
  FOREIGN KEY (organization_id, responsible_id) REFERENCES memberships(organization_id, user_id)
);
CREATE INDEX ON cases(organization_id, client_id);
CREATE TRIGGER trg_cases_code BEFORE INSERT ON cases FOR EACH ROW EXECUTE FUNCTION assign_code('CAS','3','year');
CREATE TRIGGER trg_cases_immut BEFORE UPDATE ON cases FOR EACH ROW EXECUTE FUNCTION forbid_code_change();
CREATE TRIGGER trg_cases_updated BEFORE UPDATE ON cases FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

-- Estados procesales configurables. Nunca se borran: se desactivan.
CREATE TABLE matter_statuses (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name             text NOT NULL,
  color            text NOT NULL DEFAULT 'slate',
  sort_order       int  NOT NULL DEFAULT 0,
  is_terminal      boolean NOT NULL DEFAULT false,   -- cuenta como "terminado"
  is_active        boolean NOT NULL DEFAULT true,
  created_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, name)
);

CREATE TABLE matters (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  code             text NOT NULL,
  case_id          uuid NOT NULL,
  matter_type      text NOT NULL CHECK (matter_type IN ('judicial','administrativo','extrajudicial','otro')),
  jurisdiction     text,
  specialty        text NOT NULL,
  process_type     text,
  authority        text,                 -- despacho judicial o autoridad administrativa
  filing_number    text,                 -- número de radicación oficial
  plaintiff        text,
  defendant        text,
  attorneys        text,
  filed_at         date,
  admitted_at      date,
  amount           numeric(18,2) CHECK (amount IS NULL OR amount >= 0),
  status_id        uuid NOT NULL,
  responsible_id   uuid,
  notes            text,
  closed_at        date,
  is_demo          boolean NOT NULL DEFAULT false,
  created_by       uuid REFERENCES users(id),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  deleted_at       timestamptz,
  deleted_by       uuid REFERENCES users(id),
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, code),
  CHECK (admitted_at IS NULL OR filed_at IS NULL OR admitted_at >= filed_at),
  FOREIGN KEY (organization_id, case_id) REFERENCES cases(organization_id, id),
  FOREIGN KEY (organization_id, status_id) REFERENCES matter_statuses(organization_id, id),
  FOREIGN KEY (organization_id, responsible_id) REFERENCES memberships(organization_id, user_id)
);
CREATE INDEX ON matters(organization_id, case_id);
CREATE INDEX ON matters(organization_id, responsible_id);
CREATE INDEX ON matters(organization_id, filing_number);
CREATE TRIGGER trg_matters_code BEFORE INSERT ON matters FOR EACH ROW EXECUTE FUNCTION assign_code('EXP','3','year');
CREATE TRIGGER trg_matters_immut BEFORE UPDATE ON matters FOR EACH ROW EXECUTE FUNCTION forbid_code_change();
CREATE TRIGGER trg_matters_updated BEFORE UPDATE ON matters FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

-- Equipo adicional asignado a un expediente (además del responsable).
CREATE TABLE matter_assignees (
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  matter_id       uuid NOT NULL,
  user_id         uuid NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, matter_id, user_id),
  FOREIGN KEY (organization_id, matter_id) REFERENCES matters(organization_id, id),
  FOREIGN KEY (organization_id, user_id) REFERENCES memberships(organization_id, user_id)
);

-- Historial de estados: guarda el NOMBRE vigente en el momento del cambio,
-- de modo que renombrar o desactivar un estado no altera la historia.
CREATE TABLE matter_status_history (
  id               bigserial PRIMARY KEY,
  organization_id  uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  matter_id        uuid NOT NULL,
  from_status_name text,
  to_status_name   text NOT NULL,
  note             text,
  changed_by       uuid REFERENCES users(id),
  changed_at       timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (organization_id, matter_id) REFERENCES matters(organization_id, id)
);
CREATE INDEX ON matter_status_history(organization_id, matter_id, changed_at);

CREATE OR REPLACE FUNCTION log_matter_status() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE v_from text; v_to text;
BEGIN
  IF TG_OP = 'INSERT' OR NEW.status_id IS DISTINCT FROM OLD.status_id THEN
    SELECT name INTO v_to FROM matter_statuses WHERE id = NEW.status_id;
    IF TG_OP = 'UPDATE' THEN
      SELECT name INTO v_from FROM matter_statuses WHERE id = OLD.status_id;
    END IF;
    INSERT INTO matter_status_history(organization_id, matter_id, from_status_name, to_status_name, note, changed_by)
    VALUES (NEW.organization_id, NEW.id, v_from, v_to,
            NULLIF(current_setting('app.status_note', true), ''), app_user_id());
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_matters_status AFTER INSERT OR UPDATE OF status_id ON matters
  FOR EACH ROW EXECUTE FUNCTION log_matter_status();

-- ---------- Actuaciones procesales ----------
CREATE TABLE proceedings (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  matter_id        uuid NOT NULL,
  occurred_on      date NOT NULL,
  action_type      text NOT NULL,
  description      text NOT NULL,
  authority        text,
  notified_on      date,
  notes            text,
  is_demo          boolean NOT NULL DEFAULT false,
  created_by       uuid REFERENCES users(id),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  deleted_at       timestamptz,
  deleted_by       uuid REFERENCES users(id),
  UNIQUE (organization_id, id),
  FOREIGN KEY (organization_id, matter_id) REFERENCES matters(organization_id, id)
);
CREATE INDEX ON proceedings(organization_id, matter_id, occurred_on);
CREATE TRIGGER trg_proc_org BEFORE UPDATE ON proceedings FOR EACH ROW EXECUTE FUNCTION forbid_org_change();
CREATE TRIGGER trg_proc_updated BEFORE UPDATE ON proceedings FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

-- ---------- Calendario de días no hábiles / suspensiones ----------
CREATE TABLE non_working_days (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  date_from        date NOT NULL,
  date_to          date NOT NULL,
  kind             text NOT NULL CHECK (kind IN ('festivo','vacancia_judicial','suspension_terminos','cierre_despacho','otro')),
  -- 'todos': afecta días hábiles y judiciales. 'judicial': solo días judiciales.
  applies_to       text NOT NULL DEFAULT 'todos' CHECK (applies_to IN ('todos','judicial')),
  jurisdiction     text,            -- NULL = todas las jurisdicciones
  description      text NOT NULL,
  source           text,            -- norma/acto que lo fundamenta
  created_by       uuid REFERENCES users(id),
  created_at       timestamptz NOT NULL DEFAULT now(),
  CHECK (date_to >= date_from)
);
CREATE INDEX ON non_working_days(organization_id, date_from, date_to);
CREATE UNIQUE INDEX non_working_days_uq ON non_working_days(organization_id, date_from, date_to, kind, coalesce(jurisdiction,''));

-- ---------- Reglas de términos (configurables) ----------
CREATE TABLE term_rules (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name             text NOT NULL,
  jurisdiction     text,
  procedure        text,
  duration         int  NOT NULL CHECK (duration > 0 AND duration <= 3650),
  unit             text NOT NULL CHECK (unit IN ('dias','meses','anios')),
  count_type       text NOT NULL CHECK (count_type IN ('habiles','calendario','judiciales')),
  start_rule       text NOT NULL DEFAULT 'dia_siguiente' CHECK (start_rule IN ('dia_siguiente','mismo_dia')),
  extend_if_non_working boolean NOT NULL DEFAULT true,  -- correr al siguiente día hábil si vence en inhábil
  legal_basis      text,
  notes            text,
  requires_review  boolean NOT NULL DEFAULT true,   -- plantilla aún no verificada por el despacho
  is_active        boolean NOT NULL DEFAULT true,
  created_by       uuid REFERENCES users(id),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, name)
);
CREATE TRIGGER trg_rules_updated BEFORE UPDATE ON term_rules FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

-- ---------- Términos procesales ----------
-- computed_due_date: sugerencia del motor de cálculo.
-- due_date: fecha confirmada por una persona. Sin confirmación no hay
-- fecha definitiva (status = 'por_confirmar').
CREATE TABLE deadlines (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  matter_id        uuid NOT NULL,
  proceeding_id    uuid,
  rule_id          uuid,
  title            text NOT NULL,
  action_type      text,
  notified_on      date,
  start_date       date NOT NULL,
  duration         int  NOT NULL CHECK (duration > 0 AND duration <= 3650),
  unit             text NOT NULL CHECK (unit IN ('dias','meses','anios')),
  count_type       text NOT NULL CHECK (count_type IN ('habiles','calendario','judiciales')),
  computed_due_date date,
  calc_trace       jsonb,
  due_date         date,
  legal_basis      text,
  notes            text,
  responsible_id   uuid,
  status           text NOT NULL DEFAULT 'por_confirmar' CHECK (status IN ('por_confirmar','confirmado','cumplido','cancelado')),
  confirmed_by     uuid REFERENCES users(id),
  confirmed_at     timestamptz,
  completed_at     timestamptz,
  is_demo          boolean NOT NULL DEFAULT false,
  created_by       uuid REFERENCES users(id),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  deleted_at       timestamptz,
  deleted_by       uuid REFERENCES users(id),
  UNIQUE (organization_id, id),
  CHECK (status <> 'confirmado' OR (due_date IS NOT NULL AND confirmed_by IS NOT NULL)),
  FOREIGN KEY (organization_id, matter_id) REFERENCES matters(organization_id, id),
  FOREIGN KEY (organization_id, proceeding_id) REFERENCES proceedings(organization_id, id),
  FOREIGN KEY (organization_id, rule_id) REFERENCES term_rules(organization_id, id),
  FOREIGN KEY (organization_id, responsible_id) REFERENCES memberships(organization_id, user_id)
);
CREATE INDEX ON deadlines(organization_id, due_date);
CREATE INDEX ON deadlines(organization_id, matter_id);
CREATE TRIGGER trg_deadlines_org BEFORE UPDATE ON deadlines FOR EACH ROW EXECUTE FUNCTION forbid_org_change();
CREATE TRIGGER trg_deadlines_updated BEFORE UPDATE ON deadlines FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

-- ---------- Tareas ----------
CREATE TABLE tasks (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  code             text NOT NULL,
  title            text NOT NULL CHECK (length(trim(title)) BETWEEN 2 AND 250),
  description      text,
  responsible_id   uuid,
  due_date         date,
  priority         text NOT NULL DEFAULT 'media' CHECK (priority IN ('baja','media','alta','critica')),
  status           text NOT NULL DEFAULT 'pendiente' CHECK (status IN ('pendiente','en_proceso','en_revision','completada','cancelada')),
  case_id          uuid,
  matter_id        uuid,
  proceeding_id    uuid,
  notes            text,
  completed_at     timestamptz,
  is_demo          boolean NOT NULL DEFAULT false,
  created_by       uuid REFERENCES users(id),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  deleted_at       timestamptz,
  deleted_by       uuid REFERENCES users(id),
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, code),
  FOREIGN KEY (organization_id, case_id) REFERENCES cases(organization_id, id),
  FOREIGN KEY (organization_id, matter_id) REFERENCES matters(organization_id, id),
  FOREIGN KEY (organization_id, proceeding_id) REFERENCES proceedings(organization_id, id),
  FOREIGN KEY (organization_id, responsible_id) REFERENCES memberships(organization_id, user_id)
);
CREATE INDEX ON tasks(organization_id, responsible_id, status);
CREATE INDEX ON tasks(organization_id, matter_id);
CREATE TRIGGER trg_tasks_code BEFORE INSERT ON tasks FOR EACH ROW EXECUTE FUNCTION assign_code('TAR','4','year');
CREATE TRIGGER trg_tasks_immut BEFORE UPDATE ON tasks FOR EACH ROW EXECUTE FUNCTION forbid_code_change();
CREATE TRIGGER trg_tasks_updated BEFORE UPDATE ON tasks FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

-- ---------- Agenda ----------
CREATE TABLE events (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  title            text NOT NULL CHECK (length(trim(title)) BETWEEN 2 AND 250),
  description      text,
  category         text NOT NULL CHECK (category IN ('audiencia','vencimiento','compromiso','recordatorio')),
  starts_at        timestamptz NOT NULL,
  ends_at          timestamptz,
  all_day          boolean NOT NULL DEFAULT false,
  matter_id        uuid,
  deadline_id      uuid,
  task_id          uuid,
  proceeding_id    uuid,
  responsible_id   uuid,
  location         text,
  virtual_link     text,
  priority         text NOT NULL DEFAULT 'media' CHECK (priority IN ('baja','media','alta','critica')),
  status           text NOT NULL DEFAULT 'programado' CHECK (status IN ('programado','realizado','aplazado','cancelado')),
  notes            text,
  is_demo          boolean NOT NULL DEFAULT false,
  created_by       uuid REFERENCES users(id),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  deleted_at       timestamptz,
  deleted_by       uuid REFERENCES users(id),
  UNIQUE (organization_id, id),
  CHECK (ends_at IS NULL OR ends_at >= starts_at),
  FOREIGN KEY (organization_id, matter_id) REFERENCES matters(organization_id, id),
  FOREIGN KEY (organization_id, deadline_id) REFERENCES deadlines(organization_id, id),
  FOREIGN KEY (organization_id, task_id) REFERENCES tasks(organization_id, id),
  FOREIGN KEY (organization_id, proceeding_id) REFERENCES proceedings(organization_id, id),
  FOREIGN KEY (organization_id, responsible_id) REFERENCES memberships(organization_id, user_id)
);
CREATE INDEX ON events(organization_id, starts_at);
CREATE TRIGGER trg_events_org BEFORE UPDATE ON events FOR EACH ROW EXECUTE FUNCTION forbid_org_change();
CREATE TRIGGER trg_events_updated BEFORE UPDATE ON events FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
