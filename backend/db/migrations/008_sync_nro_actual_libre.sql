-- Ajustar contador al primer consecutivo libre dentro del rango
UPDATE resoluciones r
SET nro_actual = sub.next_free,
    updated_at = NOW()
FROM (
  SELECT r2.id,
    (
      SELECT MIN(s.n)
      FROM generate_series(r2.nro_inicial::bigint, r2.nro_final::bigint) AS s(n)
      WHERE NOT EXISTS (
        SELECT 1 FROM factura_encabezado f
        WHERE f.resolucion_id = r2.id AND f.numero::bigint = s.n
      )
    ) AS next_free
  FROM resoluciones r2
) sub
WHERE r.id = sub.id AND sub.next_free IS NOT NULL;
