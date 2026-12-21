-- Atom Certs database schema — PostgreSQL (Neon).
-- Executed idempotently on boot by src/lib/db.ts (ensureSchema).
--
-- Types & design notes (PG-specific optimizations vs. the old SQLite schema):
-- - Epoch timestamps stay BIGINT (ms) to match the application's Date.now() logic.
-- - admins: case-insensitive uniqueness via a functional unique index on lower(email).
-- - certificates: UNIQUE (code) constraint, partial index on expires_at (NULLs excluded),
--   real FKs: template_id -> templates (RESTRICT), batch_id -> batches (SET NULL).
-- - batches: template_id is now a real FK (SET NULL).
-- - audit_log: BIGINT identity PK replaces SQLite AUTOINCREMENT; ts DESC index.
-- - CHECK constraints preserved (orientation, status, mode, counts).

CREATE TABLE IF NOT EXISTS admins (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT 'Administrator',
  failed_attempts INTEGER NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0),
  lockout_until BIGINT,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_admins_email_lower ON admins (lower(email));

CREATE TABLE IF NOT EXISTS templates (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  orientation TEXT NOT NULL DEFAULT 'landscape' CHECK (orientation IN ('portrait', 'landscape')),
  background TEXT NOT NULL,
  elements TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_templates_updated ON templates (updated_at DESC);

CREATE TABLE IF NOT EXISTS batches (
  id TEXT PRIMARY KEY,
  mode TEXT NOT NULL CHECK (mode IN ('single', 'bulk')),
  count INTEGER NOT NULL CHECK (count >= 0),
  template_id TEXT REFERENCES templates (id) ON DELETE SET NULL,
  created_by TEXT,
  created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_batches_created ON batches (created_at DESC);

CREATE TABLE IF NOT EXISTS certificates (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  recipient_name TEXT NOT NULL,
  recipient_email TEXT,
  course TEXT,
  template_id TEXT NOT NULL REFERENCES templates (id) ON DELETE RESTRICT,
  issued_at BIGINT NOT NULL,
  expires_at BIGINT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  revoked_at BIGINT,
  revoked_reason TEXT,
  revoked_by TEXT,
  batch_id TEXT REFERENCES batches (id) ON DELETE SET NULL,
  meta TEXT,
  created_by TEXT,
  CONSTRAINT uq_certificates_code UNIQUE (code)
);
CREATE INDEX IF NOT EXISTS idx_cert_issued_at ON certificates (issued_at DESC);
CREATE INDEX IF NOT EXISTS idx_cert_template ON certificates (template_id);
CREATE INDEX IF NOT EXISTS idx_cert_status ON certificates (status);
CREATE INDEX IF NOT EXISTS idx_cert_batch ON certificates (batch_id);
CREATE INDEX IF NOT EXISTS idx_cert_expires ON certificates (expires_at) WHERE expires_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_log (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ts BIGINT NOT NULL,
  actor TEXT,
  action TEXT NOT NULL,
  detail TEXT
);
CREATE INDEX IF NOT EXISTS idx_audit_ts ON audit_log (ts DESC);
CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_log (action);
