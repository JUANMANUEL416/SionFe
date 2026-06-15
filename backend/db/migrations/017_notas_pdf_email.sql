-- Migración 017: PDF y seguimiento de correo en notas crédito/débito
ALTER TABLE notas_dbcr ADD COLUMN IF NOT EXISTS pdf_path VARCHAR(500);
ALTER TABLE notas_dbcr ADD COLUMN IF NOT EXISTS email_enviado_at TIMESTAMP;
ALTER TABLE notas_dbcr ADD COLUMN IF NOT EXISTS email_error TEXT;
