-- Migración 010: Catálogo geográfico DIVIPOLA (DANE) para facturación DIAN
-- Referencia: Anexo técnico DIAN §13.4.2 Departamentos, §13.4.3 Municipios
-- Fuente oficial: DANE DIVIPOLA (datos.gov.co dataset gdxc-w37w)

-- ============================================================
-- DEPARTAMENTOS (ISO 3166-2:CO / cbc:CountrySubentityCode)
-- ============================================================
CREATE TABLE IF NOT EXISTS departamentos (
  codigo       VARCHAR(2) PRIMARY KEY,
  nombre       VARCHAR(100) NOT NULL,
  activo       BOOLEAN DEFAULT true,
  created_at   TIMESTAMP DEFAULT NOW(),
  updated_at   TIMESTAMP DEFAULT NOW()
);

-- ============================================================
-- MUNICIPIOS (DIVIPOLA / cbc:ID en dirección, cbc:CityName)
-- ============================================================
CREATE TABLE IF NOT EXISTS municipios (
  codigo              VARCHAR(5) PRIMARY KEY,
  departamento_codigo VARCHAR(2) NOT NULL REFERENCES departamentos(codigo),
  nombre              VARCHAR(100) NOT NULL,
  tipo                VARCHAR(50) DEFAULT 'Municipio',
  activo              BOOLEAN DEFAULT true,
  created_at          TIMESTAMP DEFAULT NOW(),
  updated_at          TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_municipios_depto ON municipios(departamento_codigo);
CREATE INDEX IF NOT EXISTS idx_municipios_nombre ON municipios(nombre);

-- Códigos geográficos en sedes (para XML emisor)
ALTER TABLE sedes ADD COLUMN IF NOT EXISTS ciudad_codigo VARCHAR(5);
ALTER TABLE sedes ADD COLUMN IF NOT EXISTS departamento_codigo VARCHAR(2);

-- Códigos geográficos en facturas (para XML adquiriente)
ALTER TABLE factura_encabezado ADD COLUMN IF NOT EXISTS cliente_ciudad_codigo VARCHAR(5);
ALTER TABLE factura_encabezado ADD COLUMN IF NOT EXISTS cliente_departamento_codigo VARCHAR(2);
