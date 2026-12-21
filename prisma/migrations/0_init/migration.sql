-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "admins" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT 'Administrator',
    "failed_attempts" INTEGER NOT NULL DEFAULT 0,
    "lockout_until" BIGINT,
    "created_at" BIGINT NOT NULL,
    "updated_at" BIGINT NOT NULL,

    CONSTRAINT "admins_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "templates" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "orientation" TEXT NOT NULL DEFAULT 'landscape',
    "background" TEXT NOT NULL,
    "elements" TEXT NOT NULL,
    "created_at" BIGINT NOT NULL,
    "updated_at" BIGINT NOT NULL,

    CONSTRAINT "templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "batches" (
    "id" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "template_id" TEXT,
    "created_by" TEXT,
    "created_at" BIGINT NOT NULL,

    CONSTRAINT "batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "certificates" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "recipient_name" TEXT NOT NULL,
    "recipient_email" TEXT,
    "course" TEXT,
    "template_id" TEXT NOT NULL,
    "issued_at" BIGINT NOT NULL,
    "expires_at" BIGINT,
    "status" TEXT NOT NULL DEFAULT 'active',
    "revoked_at" BIGINT,
    "revoked_reason" TEXT,
    "revoked_by" TEXT,
    "batch_id" TEXT,
    "meta" TEXT,
    "created_by" TEXT,

    CONSTRAINT "certificates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settings" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,

    CONSTRAINT "settings_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "audit_log" (
    "id" BIGSERIAL NOT NULL,
    "ts" BIGINT NOT NULL,
    "actor" TEXT,
    "action" TEXT NOT NULL,
    "detail" TEXT,

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_templates_updated" ON "templates"("updated_at" DESC);

-- CreateIndex
CREATE INDEX "idx_batches_created" ON "batches"("created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "uq_certificates_code" ON "certificates"("code");

-- CreateIndex
CREATE INDEX "idx_cert_issued_at" ON "certificates"("issued_at" DESC);

-- CreateIndex
CREATE INDEX "idx_cert_template" ON "certificates"("template_id");

-- CreateIndex
CREATE INDEX "idx_cert_status" ON "certificates"("status");

-- CreateIndex
CREATE INDEX "idx_cert_batch" ON "certificates"("batch_id");

-- CreateIndex
CREATE INDEX "idx_audit_ts" ON "audit_log"("ts" DESC);

-- CreateIndex
CREATE INDEX "idx_audit_action" ON "audit_log"("action");

-- AddForeignKey
ALTER TABLE "batches" ADD CONSTRAINT "batches_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "templates"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "templates"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("id") ON DELETE SET NULL ON UPDATE NO ACTION;


-- ------------------------------------------------------------------
-- Extras not expressible in the Prisma DSL (mirror src/lib/schema.sql)
-- ------------------------------------------------------------------

-- admins: case-insensitive unique email
CREATE UNIQUE INDEX "uq_admins_email_lower" ON "admins" (lower("email"));

-- CHECK constraints (names match the auto-generated names of schema.sql)
ALTER TABLE "admins" ADD CONSTRAINT "admins_failed_attempts_check" CHECK (failed_attempts >= 0);
ALTER TABLE "templates" ADD CONSTRAINT "templates_orientation_check" CHECK (orientation IN ('portrait', 'landscape'));
ALTER TABLE "batches" ADD CONSTRAINT "batches_mode_check" CHECK (mode IN ('single', 'bulk'));
ALTER TABLE "batches" ADD CONSTRAINT "batches_count_check" CHECK (count >= 0);
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_status_check" CHECK (status IN ('active', 'revoked'));

-- partial index: only index expiring certificates
CREATE INDEX "idx_cert_expires" ON "certificates" ("expires_at") WHERE expires_at IS NOT NULL;
