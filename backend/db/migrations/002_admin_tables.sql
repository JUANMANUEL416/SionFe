-- Migración 002: Tablas de administración del servidor
-- Licencias, Log DIAN, Configuración de correo, Log de correos

-- ============================================================
-- 1. LICENCIAS (control de suscripción por empresa)
-- ============================================================
CREATE TABLE IF NOT EXISTS licencias (
  id                SERIAL PRIMARY KEY,
  cia_id            INTEGER NOT NULL REFERENCES cia(id) ON DELETE CASCADE,
  tipo_plan         VARCHAR(30) NOT NULL DEFAULT 'basico',
  fecha_inicio      DATE NOT NULL DEFAULT CURRENT_DATE,
  fecha_fin         DATE NOT NULL,
  max_facturas_mes  INTEGER DEFAULT 100,
  estado            VARCHAR(20) DEFAULT 'activa',
  notas             TEXT,
  created_at        TIMESTAMP DEFAULT NOW(),
  updated_at        TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_licencias_cia ON licencias(cia_id);
CREATE INDEX IF NOT EXISTS idx_licencias_estado ON licencias(estado);

-- ============================================================
-- 2. DIAN_LOG (histórico detallado de envíos)
-- ============================================================
CREATE TABLE IF NOT EXISTS dian_log (
  id                  SERIAL PRIMARY KEY,
  cia_id              INTEGER NOT NULL REFERENCES cia(id),
  factura_id          INTEGER REFERENCES factura_encabezado(id),
  nota_id             INTEGER REFERENCES notas_dbcr(id),
  tipo_documento      VARCHAR(5) NOT NULL,
  numero_completo     VARCHAR(50),
  fecha_envio         TIMESTAMP DEFAULT NOW(),
  estado              VARCHAR(20) NOT NULL,
  status_code         VARCHAR(10),
  status_message      TEXT,
  cufe_cude           VARCHAR(200),
  zip_key             VARCHAR(100),
  is_valid            BOOLEAN,
  errores             TEXT,
  xml_input_path      VARCHAR(500),
  xml_signed_path     VARCHAR(500),
  xml_response_path   VARCHAR(500),
  intento             INTEGER DEFAULT 1,
  duracion_ms         INTEGER,
  created_at          TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dian_log_cia ON dian_log(cia_id);
CREATE INDEX IF NOT EXISTS idx_dian_log_factura ON dian_log(factura_id);
CREATE INDEX IF NOT EXISTS idx_dian_log_nota ON dian_log(nota_id);
CREATE INDEX IF NOT EXISTS idx_dian_log_fecha ON dian_log(fecha_envio);
CREATE INDEX IF NOT EXISTS idx_dian_log_estado ON dian_log(estado);

-- ============================================================
-- 3. EMAIL_CONFIG (configuración SMTP por empresa)
-- ============================================================
CREATE TABLE IF NOT EXISTS email_config (
  id              SERIAL PRIMARY KEY,
  cia_id          INTEGER NOT NULL UNIQUE REFERENCES cia(id) ON DELETE CASCADE,
  smtp_host       VARCHAR(200) NOT NULL,
  smtp_port       INTEGER DEFAULT 587,
  smtp_secure     BOOLEAN DEFAULT false,
  smtp_user       VARCHAR(200) NOT NULL,
  smtp_password   VARCHAR(200) NOT NULL,
  from_email      VARCHAR(200) NOT NULL,
  from_name       VARCHAR(200),
  activo          BOOLEAN DEFAULT true,
  created_at      TIMESTAMP DEFAULT NOW(),
  updated_at      TIMESTAMP DEFAULT NOW()
);

-- ============================================================
-- 4. EMAIL_LOG (registro de correos enviados)
-- ============================================================
CREATE TABLE IF NOT EXISTS email_log (
  id              SERIAL PRIMARY KEY,
  cia_id          INTEGER NOT NULL REFERENCES cia(id),
  factura_id      INTEGER REFERENCES factura_encabezado(id),
  nota_id         INTEGER REFERENCES notas_dbcr(id),
  destinatario    VARCHAR(200) NOT NULL,
  asunto          VARCHAR(300),
  estado          VARCHAR(20) DEFAULT 'enviado',
  error           TEXT,
  created_at      TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_email_log_cia ON email_log(cia_id);
CREATE INDEX IF NOT EXISTS idx_email_log_factura ON email_log(factura_id);

-- ============================================================
-- 5. Agregar campos a CIA para rutas de directorio base
-- ============================================================
ALTER TABLE cia ADD COLUMN IF NOT EXISTS directorio_base VARCHAR(500);
ALTER TABLE cia ADD COLUMN IF NOT EXISTS licencia_activa BOOLEAN DEFAULT false;
