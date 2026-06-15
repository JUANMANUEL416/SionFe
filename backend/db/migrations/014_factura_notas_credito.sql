-- Acumulado de notas crédito por factura y vínculo resolución en notas
ALTER TABLE factura_encabezado
  ADD COLUMN IF NOT EXISTS total_notas_credito DECIMAL(18,2) NOT NULL DEFAULT 0;

ALTER TABLE notas_dbcr
  ADD COLUMN IF NOT EXISTS resolucion_id INTEGER REFERENCES resoluciones(id);

-- Recalcular histórico (notas activas, excluye rechazadas)
UPDATE factura_encabezado f
SET total_notas_credito = COALESCE((
  SELECT SUM(n.total_nota)
  FROM notas_dbcr n
  WHERE n.factura_ref_id = f.id
    AND n.tipo = '91'
    AND n.estado NOT IN ('rechazada')
), 0);
