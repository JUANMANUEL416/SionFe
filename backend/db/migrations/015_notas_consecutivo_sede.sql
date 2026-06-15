-- Consecutivos independientes por sede y tipo de nota (C=crédito, D=débito)
CREATE TABLE IF NOT EXISTS notas_consecutivo (
  id              SERIAL PRIMARY KEY,
  cia_id          INTEGER NOT NULL REFERENCES cia(id) ON DELETE CASCADE,
  sede_id         INTEGER NOT NULL REFERENCES sedes(id) ON DELETE CASCADE,
  tipo_nota       CHAR(1) NOT NULL CHECK (tipo_nota IN ('C', 'D')),
  ultimo_numero   BIGINT NOT NULL DEFAULT 0,
  updated_at      TIMESTAMP DEFAULT NOW(),
  UNIQUE (cia_id, sede_id, tipo_nota)
);

CREATE INDEX IF NOT EXISTS idx_notas_consecutivo_sede ON notas_consecutivo(sede_id);

-- Inicializar desde notas existentes (prefijo termina en C o D + 6 dígitos)
INSERT INTO notas_consecutivo (cia_id, sede_id, tipo_nota, ultimo_numero)
SELECT n.cia_id, n.sede_id,
       CASE WHEN n.tipo = '91' THEN 'C' ELSE 'D' END AS tipo_nota,
       MAX(n.numero::bigint) AS ultimo_numero
FROM notas_dbcr n
WHERE n.sede_id IS NOT NULL
  AND n.numero IS NOT NULL
GROUP BY n.cia_id, n.sede_id, CASE WHEN n.tipo = '91' THEN 'C' ELSE 'D' END
ON CONFLICT (cia_id, sede_id, tipo_nota) DO UPDATE
SET ultimo_numero = GREATEST(notas_consecutivo.ultimo_numero, EXCLUDED.ultimo_numero),
    updated_at = NOW();
