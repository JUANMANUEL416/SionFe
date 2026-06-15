const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../db/pool');
const { generateToken, authMiddleware, requireRole, ROLES } = require('../middleware/auth');
const { getUserWithCreator, canManageUsers } = require('../utils/userPermissions');

const router = express.Router();

function publicUserPayload(user, creatorRol, sessionId = null) {
  return {
    id: user.id,
    usuario_id: user.id,
    email: user.email,
    nombre: user.nombre,
    rol: user.rol,
    grupo: user.rol,
    cia_id: user.cia_id,
    can_manage_users: canManageUsers(user, creatorRol),
    session_id: sessionId,
  };
}

router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email y contraseña son requeridos' });
  }

  try {
    const result = await pool.query(
      'SELECT * FROM usuarios WHERE email = $1 AND activo = true',
      [email]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Credenciales inválidas' });
    }

    const user = result.rows[0];
    const validPassword = await bcrypt.compare(password, user.password_hash);
    if (!validPassword) {
      return res.status(401).json({ error: 'Credenciales inválidas' });
    }

    const { token, jti } = generateToken(user);
    const fullUser = await getUserWithCreator(user.id);
    res.json({
      token,
      user: publicUserPayload(user, fullUser?.creator_rol, jti),
    });
  } catch (err) {
    console.error('[AUTH] Error en login:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

router.post('/register', authMiddleware, requireRole(ROLES.SUPERADMIN), async (req, res) => {
  const { email, password, nombre, rol, cia_id } = req.body;
  if (!email || !password || !nombre) {
    return res.status(400).json({ error: 'Email, contraseña y nombre son requeridos' });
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
       RETURNING id, email, nombre, rol, cia_id, created_by`,
      [email, password_hash, nombre, rol || 'admin', cia_id || null, req.user.id]
    );

    const user = result.rows[0];
    const { token, jti } = generateToken(user);
    res.status(201).json({
      token,
      user: publicUserPayload(user, ROLES.SUPERADMIN, jti),
    });
  } catch (err) {
    console.error('[AUTH] Error en registro:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

router.put('/change-password', authMiddleware, async (req, res) => {
  const { current_password, new_password } = req.body;

  if (!current_password || !new_password) {
    return res.status(400).json({ error: 'Contraseña actual y nueva son requeridas' });
  }
  if (new_password.length < 6) {
    return res.status(400).json({ error: 'La nueva contraseña debe tener al menos 6 caracteres' });
  }

  try {
    const result = await pool.query('SELECT password_hash FROM usuarios WHERE id = $1', [req.user.id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Usuario no encontrado' });
    }

    const valid = await bcrypt.compare(current_password, result.rows[0].password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Contraseña actual incorrecta' });
    }

    const newHash = await bcrypt.hash(new_password, 10);
    await pool.query('UPDATE usuarios SET password_hash = $1, updated_at = NOW() WHERE id = $2', [newHash, req.user.id]);

    res.json({ message: 'Contraseña cambiada correctamente' });
  } catch (err) {
    console.error('[AUTH] Error cambiando contraseña:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

router.get('/me', authMiddleware, async (req, res) => {
  try {
    const user = await getUserWithCreator(req.user.id);
    if (!user) {
      return res.status(404).json({ error: 'Usuario no encontrado' });
    }
    res.json({
      id: user.id,
      usuario_id: user.id,
      email: user.email,
      nombre: user.nombre,
      rol: user.rol,
      grupo: user.rol,
      cia_id: user.cia_id,
      activo: user.activo,
      created_at: user.created_at,
      created_by: user.created_by,
      creator_rol: user.creator_rol,
      can_manage_users: canManageUsers(user, user.creator_rol),
    });
  } catch (err) {
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

module.exports = router;
