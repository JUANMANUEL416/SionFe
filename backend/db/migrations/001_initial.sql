-- Migración inicial: tablas del sistema de facturación electrónica DIAN
-- Base de datos: SION

-- ============================================================
-- 1. CIA (empresas/clientes)
-- ============================================================
CREATE TABLE IF NOT EXISTS cia (
  id                  SERIAL PRIMARY KEY,
  codigo              VARCHAR(20) UNIQUE NOT NULL,
  nit                 VARCHAR(20) NOT NULL,
  digito_verificacion VARCHAR(1),
  razon_social        VARCHAR(250) NOT NULL,
  estado              VARCHAR(10) DEFAULT 'activo',

  software_id         VARCHAR(100),
  clave_tecnica       VARCHAR(200),
  cert_password       VARCHAR(200),
  cert_carpeta        VARCHAR(500),
  cert_archivo        VARCHAR(200),
  ruta_xml_recibidos  VARCHAR(500),
  ruta_xml_firmados   VARCHAR(500),
  ambiente_dian       VARCHAR(20) DEFAULT 'habilitacion',
  test_mode           BOOLEAN DEFAULT false,
  send_to_dian        BOOLEAN DEFAULT false,

  created_at          TIMESTAMP DEFAULT NOW(),
  updated_at          TIMESTAMP DEFAULT NOW()
);

-- ============================================================
-- 2. USUARIOS (autenticación JWT)
-- ============================================================
CREATE TABLE IF NOT EXISTS usuarios (
  id            SERIAL PRIMARY KEY,
  email         VARCHAR(150) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  nombre        VARCHAR(150) NOT NULL,
  rol           VARCHAR(20) DEFAULT 'admin',
  cia_id        INTEGER REFERENCES cia(id),
  activo        BOOLEAN DEFAULT true,
  created_at    TIMESTAMP DEFAULT NOW(),
  updated_at    TIMESTAMP DEFAULT NOW()
);

-- ============================================================
-- 3. SEDES (sucursales por empresa)
-- ============================================================
CREATE TABLE IF NOT EXISTS sedes (
  id            SERIAL PRIMARY KEY,
  cia_id        INTEGER NOT NULL REFERENCES cia(id),
  codigo        VARCHAR(20) NOT NULL,
  nombre        VARCHAR(200) NOT NULL,
  direccion     VARCHAR(300),
  ciudad        VARCHAR(100),
  departamento  VARCHAR(100),
  pais          VARCHAR(5) DEFAULT 'CO',
  telefono      VARCHAR(50),
  email         VARCHAR(150),
  activo        BOOLEAN DEFAULT true,
  created_at    TIMESTAMP DEFAULT NOW(),
  updated_at    TIMESTAMP DEFAULT NOW(),
  UNIQUE(cia_id, codigo)
);

-- ============================================================
-- 4. RESOLUCIONES (habilitación DIAN)
-- ============================================================
CREATE TABLE IF NOT EXISTS resoluciones (
  id                    SERIAL PRIMARY KEY,
  cia_id                INTEGER NOT NULL REFERENCES cia(id),
  nro_resolucion        VARCHAR(50) NOT NULL,
  prefijo               VARCHAR(10) NOT NULL,
  fecha_expedicion      DATE NOT NULL,
  fecha_vencimiento     DATE NOT NULL,
  nro_inicial           BIGINT NOT NULL,
  nro_final             BIGINT NOT NULL,
  nro_actual            BIGINT NOT NULL,
  clave_tecnica         VARCHAR(200),
  tipo_documento        VARCHAR(5) DEFAULT '01',
  vencida               BOOLEAN DEFAULT false,
  activo                BOOLEAN DEFAULT true,
  created_at            TIMESTAMP DEFAULT NOW(),
  updated_at            TIMESTAMP DEFAULT NOW()
);

-- ============================================================
-- 5. FACTURA_ENCABEZADO
-- ============================================================
CREATE TABLE IF NOT EXISTS factura_encabezado (
  id                    SERIAL PRIMARY KEY,
  cia_id                INTEGER NOT NULL REFERENCES cia(id),
  sede_id               INTEGER REFERENCES sedes(id),
  resolucion_id         INTEGER REFERENCES resoluciones(id),
  prefijo               VARCHAR(10),
  numero                BIGINT NOT NULL,
  numero_completo       VARCHAR(50),

  cliente_nit           VARCHAR(20) NOT NULL,
  cliente_dv            VARCHAR(1),
  cliente_razon_social  VARCHAR(250),
  cliente_direccion     VARCHAR(300),
  cliente_ciudad        VARCHAR(100),
  cliente_departamento  VARCHAR(100),
  cliente_telefono      VARCHAR(50),
  cliente_email         VARCHAR(150),
  cliente_tipo_persona  VARCHAR(1),
  cliente_regimen       VARCHAR(50),
  cliente_tipo_doc      VARCHAR(5),

  tipo_documento        VARCHAR(5) DEFAULT '01',
  fecha_emision         DATE NOT NULL,
  hora_emision          TIME NOT NULL,
  fecha_vencimiento     DATE,
  moneda                VARCHAR(5) DEFAULT 'COP',
  forma_pago            VARCHAR(5),
  medio_pago            VARCHAR(5),
  cufe                  VARCHAR(200),
  qr_code               TEXT,

  subtotal              DECIMAL(18,2) DEFAULT 0,
  total_descuento       DECIMAL(18,2) DEFAULT 0,
  base_gravable         DECIMAL(18,2) DEFAULT 0,
  total_iva             DECIMAL(18,2) DEFAULT 0,
  total_ica             DECIMAL(18,2) DEFAULT 0,
  total_consumo         DECIMAL(18,2) DEFAULT 0,
  total_retencion       DECIMAL(18,2) DEFAULT 0,
  total_factura         DECIMAL(18,2) DEFAULT 0,

  estado                VARCHAR(20) DEFAULT 'borrador',
  dian_status_code      VARCHAR(10),
  dian_status_message   TEXT,
  dian_zip_key          VARCHAR(100),
  dian_is_valid         BOOLEAN,
  dian_errores          TEXT,

  xml_input_path        VARCHAR(500),
  xml_signed_path       VARCHAR(500),
  xml_response_path     VARCHAR(500),

  observaciones         TEXT,
  created_at            TIMESTAMP DEFAULT NOW(),
  updated_at            TIMESTAMP DEFAULT NOW()
);

-- ============================================================
-- 6. FACTURA_DETALLE (líneas/items)
-- ============================================================
CREATE TABLE IF NOT EXISTS factura_detalle (
  id                    SERIAL PRIMARY KEY,
  factura_id            INTEGER NOT NULL REFERENCES factura_encabezado(id) ON DELETE CASCADE,
  linea                 INTEGER NOT NULL,
  codigo                VARCHAR(50),
  descripcion           VARCHAR(500) NOT NULL,
  cantidad              DECIMAL(18,4) NOT NULL,
  unidad_medida         VARCHAR(10) DEFAULT 'EA',
  precio_unitario       DECIMAL(18,4) NOT NULL,
  descuento             DECIMAL(18,2) DEFAULT 0,
  subtotal              DECIMAL(18,2) NOT NULL,

  iva_porcentaje        DECIMAL(5,2) DEFAULT 0,
  iva_valor             DECIMAL(18,2) DEFAULT 0,
  ico_porcentaje        DECIMAL(5,2) DEFAULT 0,
  ico_valor             DECIMAL(18,2) DEFAULT 0,

  total_linea           DECIMAL(18,2) NOT NULL,
  created_at            TIMESTAMP DEFAULT NOW()
);

-- ============================================================
-- 7. NOTAS_DBCR (notas débito y crédito)
-- ============================================================
CREATE TABLE IF NOT EXISTS notas_dbcr (
  id                    SERIAL PRIMARY KEY,
  cia_id                INTEGER NOT NULL REFERENCES cia(id),
  sede_id               INTEGER REFERENCES sedes(id),
  factura_ref_id        INTEGER REFERENCES factura_encabezado(id),
  tipo                  VARCHAR(5) NOT NULL,
  prefijo               VARCHAR(10),
  numero                BIGINT NOT NULL,
  numero_completo       VARCHAR(50),

  cliente_nit           VARCHAR(20),
  cliente_razon_social  VARCHAR(250),

  factura_ref_numero    VARCHAR(50),
  factura_ref_cufe      VARCHAR(200),
  factura_ref_fecha     DATE,

  concepto_correccion   VARCHAR(5),
  descripcion_motivo    TEXT,

  fecha_emision         DATE NOT NULL,
  hora_emision          TIME NOT NULL,
  moneda                VARCHAR(5) DEFAULT 'COP',
  cude                  VARCHAR(200),

  subtotal              DECIMAL(18,2) DEFAULT 0,
  total_iva             DECIMAL(18,2) DEFAULT 0,
  total_nota            DECIMAL(18,2) DEFAULT 0,

  estado                VARCHAR(20) DEFAULT 'borrador',
  dian_status_code      VARCHAR(10),
  dian_status_message   TEXT,
  dian_zip_key          VARCHAR(100),

  xml_input_path        VARCHAR(500),
  xml_signed_path       VARCHAR(500),
  xml_response_path     VARCHAR(500),

  observaciones         TEXT,
  created_at            TIMESTAMP DEFAULT NOW(),
  updated_at            TIMESTAMP DEFAULT NOW()
);

-- ============================================================
-- Índices para consultas frecuentes
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_usuarios_cia ON usuarios(cia_id);
CREATE INDEX IF NOT EXISTS idx_sedes_cia ON sedes(cia_id);
CREATE INDEX IF NOT EXISTS idx_resoluciones_cia ON resoluciones(cia_id);
CREATE INDEX IF NOT EXISTS idx_factura_enc_cia ON factura_encabezado(cia_id);
CREATE INDEX IF NOT EXISTS idx_factura_enc_estado ON factura_encabezado(estado);
CREATE INDEX IF NOT EXISTS idx_factura_det_factura ON factura_detalle(factura_id);
CREATE INDEX IF NOT EXISTS idx_notas_cia ON notas_dbcr(cia_id);
CREATE INDEX IF NOT EXISTS idx_notas_factura_ref ON notas_dbcr(factura_ref_id);
