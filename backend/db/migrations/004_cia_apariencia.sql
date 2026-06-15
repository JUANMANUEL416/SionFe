-- Migración 004: Logo y formatos de impresión por cliente
ALTER TABLE cia ADD COLUMN IF NOT EXISTS logo_path VARCHAR(500);
ALTER TABLE cia ADD COLUMN IF NOT EXISTS formato_factura VARCHAR(200) DEFAULT 'estandar';
ALTER TABLE cia ADD COLUMN IF NOT EXISTS formato_factura_path VARCHAR(500);
ALTER TABLE cia ADD COLUMN IF NOT EXISTS formato_nota_credito VARCHAR(200) DEFAULT 'estandar';
ALTER TABLE cia ADD COLUMN IF NOT EXISTS formato_nota_credito_path VARCHAR(500);
