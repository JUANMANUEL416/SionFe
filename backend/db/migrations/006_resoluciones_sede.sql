-- Resolución DIAN por sede (cada sede puede tener su propia numeración)
ALTER TABLE resoluciones ADD COLUMN IF NOT EXISTS sede_id INTEGER REFERENCES sedes(id);

CREATE INDEX IF NOT EXISTS idx_resoluciones_sede ON resoluciones(sede_id);

-- Una resolución activa por sede y tipo de documento
CREATE UNIQUE INDEX IF NOT EXISTS idx_resoluciones_sede_tipo_activa
  ON resoluciones (sede_id, tipo_documento)
  WHERE activo = true AND vencida = false AND sede_id IS NOT NULL;

-- Vincular resoluciones existentes a la primera sede de la empresa
UPDATE resoluciones r
SET sede_id = (
  SELECT s.id FROM sedes s WHERE s.cia_id = r.cia_id ORDER BY s.id LIMIT 1
)
WHERE r.sede_id IS NULL;

-- Reiniciar consecutivo SETP agotado para habilitación DIAN
UPDATE resoluciones
SET nro_actual = nro_inicial, updated_at = NOW()
WHERE prefijo = 'SETP' AND nro_actual > nro_final;
