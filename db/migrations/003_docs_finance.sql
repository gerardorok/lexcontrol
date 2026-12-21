-- =====================================================================
-- LEXCONTROL · Migración 003 · Documentos y finanzas
-- =====================================================================

CREATE TABLE documents (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  title            text NOT NULL CHECK (length(trim(title)) BETWEEN 2 AND 250),
  description      text,
  category         text NOT NULL DEFAULT 'otro',
  tags             text[] NOT NULL DEFAULT '{}',
  client_id        uuid,
  case_id          uuid,
  matter_id        uuid,
  proceeding_id    uuid,
  task_id          uuid,
  current_version  int NOT NULL DEFAULT 1,
  -- Preparación para OCR / IA: texto extraído y su procedencia.
  extracted_text   text,
  extraction_meta  jsonb,
  is_demo          boolean NOT NULL DEFAULT false,
  created_by       uuid REFERENCES users(id),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  deleted_at       timestamptz,
  deleted_by       uuid REFERENCES users(id),
  UNIQUE (organization_id, id),
  FOREIGN KEY (organization_id, client_id) REFERENCES clients(organization_id, id),
  FOREIGN KEY (organization_id, case_id) REFERENCES cases(organization_id, id),
  FOREIGN KEY (organization_id, matter_id) REFERENCES matters(organization_id, id),
  FOREIGN KEY (organization_id, proceeding_id) REFERENCES proceedings(organization_id, id),
  FOREIGN KEY (organization_id, task_id) REFERENCES tasks(organization_id, id)
);
CREATE INDEX ON documents(organization_id, matter_id);
CREATE INDEX ON documents(organization_id, client_id);
CREATE INDEX documents_title_trgm ON documents USING gin (title gin_trgm_ops);
CREATE INDEX documents_tags ON documents USING gin (tags);
CREATE TRIGGER trg_docs_org BEFORE UPDATE ON documents FOR EACH ROW EXECUTE FUNCTION forbid_org_change();
CREATE TRIGGER trg_docs_updated BEFORE UPDATE ON documents FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

-- Versiones: inmutables (sin UPDATE/DELETE para la aplicación).
CREATE TABLE document_versions (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  document_id      uuid NOT NULL,
  version          int  NOT NULL CHECK (version > 0),
  storage_key      text NOT NULL,
  original_name    text NOT NULL,
  mime_type        text NOT NULL,
  size_bytes       bigint NOT NULL CHECK (size_bytes > 0),
  sha256           text NOT NULL,
  note             text,
  uploaded_by      uuid REFERENCES users(id),
  uploaded_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, document_id, version),
  FOREIGN KEY (organization_id, document_id) REFERENCES documents(organization_id, id)
);

-- ---------- Honorarios pactados ----------
CREATE TABLE fee_agreements (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  client_id        uuid NOT NULL,
  case_id          uuid,
  matter_id        uuid,
  description      text NOT NULL,
  fee_type         text NOT NULL CHECK (fee_type IN ('fijo','cuota_litis','mixto','por_hora','iguala')),
  agreed_amount    numeric(18,2) NOT NULL CHECK (agreed_amount >= 0),
  success_percent  numeric(5,2) CHECK (success_percent IS NULL OR (success_percent >= 0 AND success_percent <= 100)),
  agreed_on        date NOT NULL,
  status           text NOT NULL DEFAULT 'vigente' CHECK (status IN ('vigente','terminado','anulado')),
  notes            text,
  is_demo          boolean NOT NULL DEFAULT false,
  created_by       uuid REFERENCES users(id),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  deleted_at       timestamptz,
  deleted_by       uuid REFERENCES users(id),
  UNIQUE (organization_id, id),
  FOREIGN KEY (organization_id, client_id) REFERENCES clients(organization_id, id),
  FOREIGN KEY (organization_id, case_id) REFERENCES cases(organization_id, id),
  FOREIGN KEY (organization_id, matter_id) REFERENCES matters(organization_id, id)
);
CREATE TRIGGER trg_fees_org BEFORE UPDATE ON fee_agreements FOR EACH ROW EXECUTE FUNCTION forbid_org_change();
CREATE TRIGGER trg_fees_updated BEFORE UPDATE ON fee_agreements FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

-- Plan de pagos (cuotas)
CREATE TABLE fee_installments (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  agreement_id     uuid NOT NULL,
  number           int  NOT NULL CHECK (number > 0),
  due_date         date NOT NULL,
  amount           numeric(18,2) NOT NULL CHECK (amount > 0),
  notes            text,
  created_at       timestamptz NOT NULL DEFAULT now(),
  deleted_at       timestamptz,
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, agreement_id, number),
  FOREIGN KEY (organization_id, agreement_id) REFERENCES fee_agreements(organization_id, id)
);

-- Cuentas de cobro / facturas (honorarios facturados)
CREATE TABLE invoices (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  code             text NOT NULL,
  agreement_id     uuid,
  client_id        uuid NOT NULL,
  matter_id        uuid,
  concept          text NOT NULL,
  amount           numeric(18,2) NOT NULL CHECK (amount > 0),
  issued_on        date NOT NULL,
  due_on           date,
  external_number  text,           -- número de factura electrónica DIAN, si aplica
  status           text NOT NULL DEFAULT 'emitida' CHECK (status IN ('emitida','anulada')),
  notes            text,
  is_demo          boolean NOT NULL DEFAULT false,
  created_by       uuid REFERENCES users(id),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, code),
  CHECK (due_on IS NULL OR due_on >= issued_on),
  FOREIGN KEY (organization_id, agreement_id) REFERENCES fee_agreements(organization_id, id),
  FOREIGN KEY (organization_id, client_id) REFERENCES clients(organization_id, id),
  FOREIGN KEY (organization_id, matter_id) REFERENCES matters(organization_id, id)
);
CREATE TRIGGER trg_inv_code BEFORE INSERT ON invoices FOR EACH ROW EXECUTE FUNCTION assign_code('CC','3','year');
CREATE TRIGGER trg_inv_immut BEFORE UPDATE ON invoices FOR EACH ROW EXECUTE FUNCTION forbid_code_change();
CREATE TRIGGER trg_inv_updated BEFORE UPDATE ON invoices FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

-- ---------- Ingresos (dinero efectivamente recibido) ----------
CREATE TABLE incomes (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  kind             text NOT NULL CHECK (kind IN ('anticipo','pago_parcial','pago_total','honorario_resultado','reembolso_gasto','otro')),
  concept          text NOT NULL,
  amount           numeric(18,2) NOT NULL CHECK (amount > 0),
  received_on      date NOT NULL,
  client_id        uuid NOT NULL,
  case_id          uuid,
  matter_id        uuid,
  agreement_id     uuid,
  installment_id   uuid,
  invoice_id       uuid,
  payment_method   text NOT NULL CHECK (payment_method IN ('efectivo','transferencia','consignacion','tarjeta','cheque','otro')),
  status           text NOT NULL DEFAULT 'recibido' CHECK (status IN ('recibido','anulado')),
  receipt_document_id uuid,
  notes            text,
  is_demo          boolean NOT NULL DEFAULT false,
  created_by       uuid REFERENCES users(id),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  deleted_at       timestamptz,
  deleted_by       uuid REFERENCES users(id),
  UNIQUE (organization_id, id),
  FOREIGN KEY (organization_id, client_id) REFERENCES clients(organization_id, id),
  FOREIGN KEY (organization_id, case_id) REFERENCES cases(organization_id, id),
  FOREIGN KEY (organization_id, matter_id) REFERENCES matters(organization_id, id),
  FOREIGN KEY (organization_id, agreement_id) REFERENCES fee_agreements(organization_id, id),
  FOREIGN KEY (organization_id, installment_id) REFERENCES fee_installments(organization_id, id),
  FOREIGN KEY (organization_id, invoice_id) REFERENCES invoices(organization_id, id),
  FOREIGN KEY (organization_id, receipt_document_id) REFERENCES documents(organization_id, id)
);
CREATE INDEX ON incomes(organization_id, received_on);
CREATE INDEX ON incomes(organization_id, matter_id);
CREATE TRIGGER trg_inc_org BEFORE UPDATE ON incomes FOR EACH ROW EXECUTE FUNCTION forbid_org_change();
CREATE TRIGGER trg_inc_updated BEFORE UPDATE ON incomes FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

-- ---------- Gastos ----------
CREATE TABLE expenses (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  category         text NOT NULL CHECK (category IN ('notificaciones','transporte','peritajes','gastos_judiciales','copias','certificaciones','honorarios_terceros','administrativos','otros')),
  concept          text NOT NULL,
  amount           numeric(18,2) NOT NULL CHECK (amount > 0),
  spent_on         date NOT NULL,
  client_id        uuid,
  case_id          uuid,
  matter_id        uuid,
  responsible_id   uuid,
  status           text NOT NULL DEFAULT 'pagado' CHECK (status IN ('pagado','pendiente','anulado')),
  reimbursable     boolean NOT NULL DEFAULT false,
  receipt_document_id uuid,
  notes            text,
  is_demo          boolean NOT NULL DEFAULT false,
  created_by       uuid REFERENCES users(id),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  deleted_at       timestamptz,
  deleted_by       uuid REFERENCES users(id),
  UNIQUE (organization_id, id),
  FOREIGN KEY (organization_id, client_id) REFERENCES clients(organization_id, id),
  FOREIGN KEY (organization_id, case_id) REFERENCES cases(organization_id, id),
  FOREIGN KEY (organization_id, matter_id) REFERENCES matters(organization_id, id),
  FOREIGN KEY (organization_id, responsible_id) REFERENCES memberships(organization_id, user_id),
  FOREIGN KEY (organization_id, receipt_document_id) REFERENCES documents(organization_id, id)
);
CREATE INDEX ON expenses(organization_id, spent_on);
CREATE INDEX ON expenses(organization_id, matter_id);
CREATE TRIGGER trg_exp_org BEFORE UPDATE ON expenses FOR EACH ROW EXECUTE FUNCTION forbid_org_change();
CREATE TRIGGER trg_exp_updated BEFORE UPDATE ON expenses FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

-- ---------- Notificaciones internas ----------
CREATE TABLE notifications (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id          uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title            text NOT NULL,
  body             text,
  link             text,
  read_at          timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON notifications(organization_id, user_id, read_at);
