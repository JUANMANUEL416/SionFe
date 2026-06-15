-- Evitar consecutivos duplicados por resolución
CREATE UNIQUE INDEX IF NOT EXISTS idx_factura_resolucion_numero
  ON factura_encabezado (resolucion_id, numero);

-- Sincronizar contador de resolución con el máximo número ya usado
UPDATE resoluciones r
SET nro_actual = GREATEST(
  r.nro_actual::bigint,
  COALESCE(sub.max_num, r.nro_inicial::bigint - 1) + 1
),
updated_at = NOW()
FROM (
  SELECT resolucion_id, MAX(numero::bigint) AS max_num
  FROM factura_encabezado
  WHERE resolucion_id IS NOT NULL
  GROUP BY resolucion_id
) sub
WHERE r.id = sub.resolucion_id;
