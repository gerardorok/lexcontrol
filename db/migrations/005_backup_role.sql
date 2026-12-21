-- Rol de respaldo: lectura total (BYPASSRLS lo da el superusuario al crearlo, ver scripts/setup-local-db.sh).
-- No puede escribir nada. Si el rol no existe (p. ej. en un proveedor administrado) la migración no falla.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lexcontrol_backup') THEN
    GRANT USAGE ON SCHEMA public TO lexcontrol_backup;
    GRANT SELECT ON ALL TABLES IN SCHEMA public TO lexcontrol_backup;
    GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO lexcontrol_backup;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO lexcontrol_backup;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON SEQUENCES TO lexcontrol_backup;
  END IF;
END $$;
