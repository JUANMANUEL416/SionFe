const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../db/pool');
const { authMiddleware, requireCiaAccess, ROLES, ensureCiaIdParam, getCiaId } = require('../middleware/auth');
const { assertCanManageUsers } = require('../utils/userPermissions');

const router = express.Router({ mergeParams: true });
router.use(authMiddleware);
router.use(ensureCiaIdParam);
router.use(requireCiaAccess);

router.get('/', async (req, res) => {
  const ciaId = getCiaId(req);
  if (!ciaId) return res.status(400).json({ error: 'Contexto de empresa no definido' });

  if (!(await assertCanManageUsers(req, res))) return;

  try {
    let sql;
    let params;
    if (req.user.rol === ROLES.SUPERADMIN) {
      sql = `SELECT id, email, nombre, rol, activo, created_by, created_at, updated_at
             FROM usuarios
             WHERE cia_id = $1
             ORDER BY nombre`;
      params = [ciaId];
    } else {
      sql = `SELECT id, email, nombre, rol, activo, created_by, created_at, updated_at
             FROM usuarios
             WHERE cia_id = $1 AND created_by = $2
             ORDER BY nombre`;
      params = [ciaId, req.user.id];
    }
    const result = await pool.query(sql, params);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req, res) => {
  const ciaId = getCiaId(req);
  if (!ciaId) return res.status(400).json({ error: 'Contexto de empresa no definido' });
  const { email, password, nombre, rol } = req.body;

  if (!email || !password || !nombre) {
    return res.status(400).json({ error: 'Email, contraseña y nombre son requeridos' });
  }

  if (!(await assertCanManageUsers(req, res))) return;

  let assignedRole;
  if (req.user.rol === ROLES.SUPERADMIN) {
    if (rol === ROLES.SUPERADMIN) {
      return res.status(403).json({ error: 'No puede crear un superadmin' });
    }
    assignedRole = rol || ROLES.ADMIN;
  } else {
    // Admin de empresa (solo si fue creado por superadmin): únicamente usuarios operativos
    if (rol && rol !== ROLES.USUARIO) {
      return res.status(403).json({ error: 'Solo puede crear usuarios con rol usuario' });
    }
    assignedRole = ROLES.USUARIO;
  }

  try {
    const exists = await pool.query('SELECT id FROM usuarios WHERE email = $1', [email]);
    if (exists.rows.length > 0) {
      return res.status(409).json({ error: 'El email ya está registrado' });
    }

    const password_hash = await bcrypt.hash(password, 10);
    const result = await pool.query(
      `INSERT INTO usuarios (email, password_hash, nombre, rol, cia_id, created_by)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, email, nombre, rol, cia_id, activo, created_by, created_at`,
      [email, password_hash, nombre, assignedRole, ciaId, req.user.id]
    );

    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('[USUARIOS] Error creando:', err.message);
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', async (req, res) => {
  const ciaId = getCiaId(req);
  if (!ciaId) return res.status(400).json({ error: 'Contexto de empresa no definido' });
  const userId = req.params.id;
  const { nombre, email, activo, rol, password } = req.body;

  if (!(await assertCanManageUsers(req, res))) return;

  try {
    const target = await pool.query(
      `SELECT u.*, creator.rol AS creator_rol
       FROM usuarios u
       LEFT JOIN usuarios creator ON creator.id = u.created_by
       WHERE u.id = $1 AND u.cia_id = $2`,
      [userId, ciaId]
    );
    if (target.rows.length === 0) {
      return res.status(404).json({ error: 'Usuario no encontrado' });
    }

    const row = target.rows[0];

    if (req.user.rol !== ROLES.SUPERADMIN && row.creator_rol === ROLES.SUPERADMIN) {
      return res.status(403).json({ error: 'No tiene permisos para editar este usuario' });
    }

    if (req.user.rol === ROLES.ADMIN && row.created_by !== req.user.id) {
      return res.status(403).json({ error: 'Solo puede editar usuarios que usted creó' });
    }

    let nextRol = rol || row.rol;
    if (req.user.rol === ROLES.ADMIN) {
      if (rol && rol !== ROLES.USUARIO) {
        return res.status(403).json({ error: 'Solo puede asignar rol usuario' });
      }
      nextRol = ROLES.USUARIO;
    } else if (req.user.rol === ROLES.SUPERADMIN && nextRol === ROLES.SUPERADMIN) {
      return res.status(403).json({ error: 'No puede asignar rol superadmin' });
    }

    const result = await pool.query(
      `UPDATE usuarios SET nombre=$1, email=$2, activo=$3, rol=$4, updated_at=NOW()
       WHERE id=$5 AND cia_id=$6
       RETURNING id, email, nombre, rol, activo, cia_id, created_by`,
      [nombre, email, activo, nextRol, userId, ciaId]
    );

    if (password) {
      const hash = await bcrypt.hash(password, 10);
      await pool.query('UPDATE usuarios SET password_hash = $1 WHERE id = $2', [hash, userId]);
    }

    res.json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'El email ya está en uso' });
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async (req, res) => {
  const ciaId = getCiaId(req);
  if (!ciaId) return res.status(400).json({ error: 'Contexto de empresa no definido' });
  const userId = req.params.id;

  if (!(await assertCanManageUsers(req, res))) return;

  try {
    const target = await pool.query(
      `SELECT u.*, creator.rol AS creator_rol
       FROM usuarios u
       LEFT JOIN usuarios creator ON creator.id = u.created_by
       WHERE u.id = $1 AND u.cia_id = $2`,
      [userId, ciaId]
    );
    if (target.rows.length === 0) {
      return res.status(404).json({ error: 'Usuario no encontrado' });
    }

    const row = target.rows[0];

    if (req.user.rol !== ROLES.SUPERADMIN && row.creator_rol === ROLES.SUPERADMIN) {
      return res.status(403).json({ error: 'No tiene permisos para eliminar este usuario' });
    }

    if (req.user.rol === ROLES.ADMIN && row.created_by !== req.user.id) {
      return res.status(403).json({ error: 'Solo puede eliminar usuarios que usted creó' });
    }

    if (Number(userId) === Number(req.user.id)) {
      return res.status(403).json({ error: 'No puede eliminar su propia cuenta' });
    }

    await pool.query('DELETE FROM usuarios WHERE id = $1 AND cia_id = $2', [userId, ciaId]);
    res.json({ message: 'Usuario eliminado' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
