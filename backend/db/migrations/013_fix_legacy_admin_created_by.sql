-- Admins sin creador: asignar al superadmin para habilitar gestión de usuarios
UPDATE usuarios u
SET created_by = sa.id
FROM (
  SELECT id FROM usuarios WHERE rol = 'superadmin' ORDER BY id LIMIT 1
) sa
WHERE u.rol = 'admin'
  AND u.created_by IS NULL
  AND sa.id IS NOT NULL;
