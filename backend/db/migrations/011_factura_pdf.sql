-- Migración 011: ruta PDF representación gráfica
ALTER TABLE factura_encabezado ADD COLUMN IF NOT EXISTS pdf_path VARCHAR(500);
