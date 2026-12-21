-- =====================================================================
-- LEXCONTROL · Migración 001 · Núcleo
-- Organizaciones, usuarios, sesiones, roles, membresías y consecutivos.
-- =====================================================================

-- ---------- Funciones utilitarias de contexto ----------
-- La aplicación fija estas variables al inicio de cada transacción
-- (SET LOCAL vía set_config(..., true)). Nunca provienen del cliente.
CREATE OR REPLACE FUNCTION app_org_id() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('app.org_id', true), '')::uuid
$$;

CREATE OR REPLACE FUNCTION app_user_id() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('app.user_id', true), '')::uuid
$$;

CREATE OR REPLACE FUNCTION touch_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

-- ---------- Identidad global (no pertenece a un tenant) ----------
CREATE TABLE users (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email          citext NOT NULL UNIQUE,
  full_name      text   NOT NULL CHECK (length(trim(full_name)) BETWEEN 2 AND 160),
  password_hash  text   NOT NULL,
  is_active      boolean NOT NULL DEFAULT true,
  must_change_password boolean NOT NULL DEFAULT false,
  last_login_at  timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_users_updated BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE organizations (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 200),
  nit         text,
  city        text,
  -- Configuración: umbrales de semáforo y alertas de términos, etc.
  settings    jsonb NOT NULL DEFAULT jsonb_build_object(
                'term_warning_days', 5,
                'term_critical_days', 2,
                'term_alert_offsets', jsonb_build_array(10,5,3,1,0,-1)
              ),
  is_demo     boolean NOT NULL DEFAULT false,
  created_by  uuid REFERENCES users(id),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_org_updated BEFORE UPDATE ON organizations FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE roles (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  key             text NOT NULL,
  name            text NOT NULL,
  description     text,
  permissions     text[] NOT NULL DEFAULT '{}',
  is_system       boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, key),
  UNIQUE (organization_id, id)
);

CREATE TABLE memberships (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id      uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id              uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_id              uuid NOT NULL,
  -- Ajustes por usuario sobre los permisos del rol (p.ej. restringir finanzas)
  extra_permissions    text[] NOT NULL DEFAULT '{}',
  revoked_permissions  text[] NOT NULL DEFAULT '{}',
  is_active            boolean NOT NULL DEFAULT true,
  created_at           timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, user_id),
  FOREIGN KEY (organization_id, role_id) REFERENCES roles(organization_id, id)
);
CREATE INDEX ON memberships(user_id);

CREATE TABLE sessions (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash      text NOT NULL UNIQUE,          -- SHA-256 del token; el token nunca se guarda
  organization_id uuid REFERENCES organizations(id) ON DELETE SET NULL,
  ip              text,
  user_agent      text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  last_seen_at    timestamptz NOT NULL DEFAULT now(),
  expires_at      timestamptz NOT NULL,
  revoked_at      timestamptz
);
CREATE INDEX ON sessions(user_id);

CREATE TABLE login_attempts (
  id         bigserial PRIMARY KEY,
  email      citext NOT NULL,
  ip         text,
  success    boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON login_attempts(email, created_at);

-- ---------- Consecutivos transaccionales ----------
-- Un registro por (organización, ámbito, año). El INSERT ... ON CONFLICT
-- DO UPDATE toma un bloqueo de fila, por lo que dos transacciones
-- concurrentes se serializan y nunca obtienen el mismo número.
CREATE TABLE counters (
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  scope           text NOT NULL,
  year            int  NOT NULL,
  last_value      int  NOT NULL,
  PRIMARY KEY (organization_id, scope, year)
);

CREATE OR REPLACE FUNCTION next_counter(p_org uuid, p_scope text, p_year int) RETURNS int
LANGUAGE plpgsql AS $$
DECLARE v int;
BEGIN
  INSERT INTO counters(organization_id, scope, year, last_value)
  VALUES (p_org, p_scope, p_year, 1)
  ON CONFLICT (organization_id, scope, year)
  DO UPDATE SET last_value = counters.last_value + 1
  RETURNING last_value INTO v;
  RETURN v;
END $$;

-- Año de creación en hora de Colombia.
CREATE OR REPLACE FUNCTION bogota_year() RETURNS int
LANGUAGE sql STABLE AS $$
  SELECT extract(year FROM (now() AT TIME ZONE 'America/Bogota'))::int
$$;

-- Asigna código con prefijo/año. El valor enviado por el cliente se ignora.
-- TG_ARGV[0] = prefijo, TG_ARGV[1] = ancho mínimo, TG_ARGV[2] = 'year' | 'none'
CREATE OR REPLACE FUNCTION assign_code() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_prefix text := TG_ARGV[0];
  v_width  int  := TG_ARGV[1]::int;
  v_yearly boolean := TG_ARGV[2] = 'year';
  v_year   int := CASE WHEN v_yearly THEN bogota_year() ELSE 0 END;
  v_seq    int;
BEGIN
  v_seq := next_counter(NEW.organization_id, v_prefix, v_year);
  IF v_yearly THEN
    NEW.code := v_prefix || '-' || v_year || '-' || lpad(v_seq::text, v_width, '0');
  ELSE
    NEW.code := v_prefix || '-' || lpad(v_seq::text, v_width, '0');
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION forbid_code_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.code IS DISTINCT FROM OLD.code THEN
    RAISE EXCEPTION 'El código % es inmutable', OLD.code USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.organization_id IS DISTINCT FROM OLD.organization_id THEN
    RAISE EXCEPTION 'No se puede cambiar la organización de un registro' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION forbid_org_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.organization_id IS DISTINCT FROM OLD.organization_id THEN
    RAISE EXCEPTION 'No se puede cambiar la organización de un registro' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
