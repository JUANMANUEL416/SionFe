-- API de integración externa: clave por empresa
ALTER TABLE cia ADD COLUMN IF NOT EXISTS api_key_hash VARCHAR(64);
ALTER TABLE cia ADD COLUMN IF NOT EXISTS api_integracion_activa BOOLEAN DEFAULT false;
