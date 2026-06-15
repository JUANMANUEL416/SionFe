const pool = require('../db/pool');
const { ROLES } = require('../middleware/auth');

async function getUserWithCreator(userId) {
  const result = await pool.query(
    `SELECT u.id, u.email, u.nombre, u.rol, u.cia_id, u.activo, u.created_by,
            c.rol AS creator_rol
     FROM usuarios u
     LEFT JOIN usuarios c ON c.id = u.created_by
     WHERE u.id = $1`,
    [userId]
  );
  return result.rows[0] || null;
}

function canManageUsers(user, creatorRol) {
  if (!user) return false;
  if (user.rol === ROLES.SUPERADMIN) return true;
  if (user.rol === ROLES.ADMIN) return creatorRol === ROLES.SUPERADMIN;
  return false;
}

async function assertCanManageUsers(req, res) {
  if (req.user.rol === ROLES.SUPERADMIN) return true;

  if (req.user.rol === ROLES.ADMIN) {
    const actor = await getUserWithCreator(req.user.id);
    if (canManageUsers(actor, actor?.creator_rol)) return true;
    res.status(403).json({
      error: 'Solo el administrador creado por superadmin puede gestionar usuarios',
    });
    return false;
  }

  res.status(403).json({ error: 'No tiene permisos para gestionar usuarios' });
  return false;
}

module.exports = {
  getUserWithCreator,
  canManageUsers,
  assertCanManageUsers,
};
