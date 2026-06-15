-- Migración 009: maestros de TERCEROS (clientes/proveedores) y SERVICIOS a vender
-- Multi-tenant: cada registro pertenece a una CIA.

-- ============================================================
-- TERCEROS (clientes / proveedores)
-- ============================================================
CREATE TABLE IF NOT EXISTS terceros (
  id                     SERIAL PRIMARY KEY,
  cia_id                 INTEGER NOT NULL REFERENCES cia(id),
  tipo                   VARCHAR(15) DEFAULT 'cliente',   -- cliente | proveedor | ambos
  tipo_documento         VARCHAR(5) DEFAULT '31',         -- DIAN: 13=CC, 31=NIT, 22=CE...
  numero_documento       VARCHAR(20) NOT NULL,
  dv                     VARCHAR(1),
  razon_social           VARCHAR(250) NOT NULL,
  nombre_comercial       VARCHAR(250),
  tipo_persona           VARCHAR(1) DEFAULT '1',          -- 1=jurídica, 2=natural
  regimen                VARCHAR(50),                     -- 48=responsable IVA, 49=no responsable
  responsabilidad_fiscal VARCHAR(50) DEFAULT 'R-99-PN',
  direccion              VARCHAR(300),
  ciudad                 VARCHAR(100),
  ciudad_codigo          VARCHAR(10),
  departamento           VARCHAR(100),
  departamento_codigo    VARCHAR(10),
  pais                   VARCHAR(5) DEFAULT 'CO',
  telefono               VARCHAR(50),
  email                  VARCHAR(150),
  activo                 BOOLEAN DEFAULT true,
  created_at             TIMESTAMP DEFAULT NOW(),
  updated_at             TIMESTAMP DEFAULT NOW(),
  UNIQUE(cia_id, tipo_documento, numero_documento)
);

-- ============================================================
-- SERVICIOS (catálogo de servicios/productos a vender)
-- ============================================================
CREATE TABLE IF NOT EXISTS servicios (
  id                     SERIAL PRIMARY KEY,
  cia_id                 INTEGER NOT NULL REFERENCES cia(id),
  codigo                 VARCHAR(50) NOT NULL,
  descripcion            VARCHAR(500) NOT NULL,
  tipo                   VARCHAR(15) DEFAULT 'servicio',  -- servicio | producto
  unidad_medida          VARCHAR(10) DEFAULT 'EA',
  precio_unitario        DECIMAL(18,4) NOT NULL DEFAULT 0,
  iva_porcentaje         DECIMAL(5,2) DEFAULT 0,
  ico_porcentaje         DECIMAL(5,2) DEFAULT 0,
  codigo_estandar        VARCHAR(50),                     -- p.ej. UNSPSC
  tipo_codigo_estandar   VARCHAR(5) DEFAULT '999',        -- 999=estándar adoptado por vendedor
  activo                 BOOLEAN DEFAULT true,
  created_at             TIMESTAMP DEFAULT NOW(),
  updated_at             TIMESTAMP DEFAULT NOW(),
  UNIQUE(cia_id, codigo)
);

-- ============================================================
-- Índices
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_terceros_cia ON terceros(cia_id);
CREATE INDEX IF NOT EXISTS idx_terceros_doc ON terceros(cia_id, numero_documento);
CREATE INDEX IF NOT EXISTS idx_servicios_cia ON servicios(cia_id);
CREATE INDEX IF NOT EXISTS idx_servicios_codigo ON servicios(cia_id, codigo);
