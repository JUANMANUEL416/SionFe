-- Migración 012: seguimiento de envío de correo en facturas
ALTER TABLE factura_encabezado ADD COLUMN IF NOT EXISTS email_enviado_at TIMESTAMP;
ALTER TABLE factura_encabezado ADD COLUMN IF NOT EXISTS email_error TEXT;
