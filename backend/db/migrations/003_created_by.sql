-- Migración 003: campo created_by en usuarios para rastrear quién lo creó
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS created_by INTEGER REFERENCES usuarios(id);
