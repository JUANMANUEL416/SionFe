-- Respuesta DIAN en notas (igual que factura_encabezado)
ALTER TABLE notas_dbcr
  ADD COLUMN IF NOT EXISTS dian_is_valid BOOLEAN,
  ADD COLUMN IF NOT EXISTS dian_errores TEXT;
