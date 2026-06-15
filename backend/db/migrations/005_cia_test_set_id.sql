-- TestSetId del portal DIAN (set de pruebas en habilitación)
ALTER TABLE cia ADD COLUMN IF NOT EXISTS test_set_id VARCHAR(100);
