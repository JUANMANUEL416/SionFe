const jwt = require('jsonwebtoken');
const crypto = require('crypto');

const JWT_SECRET = process.env.JWT_SECRET || 'default_secret_change_me';

const ROLES = {
  SUPERADMIN: 'superadmin',
  ADMIN: 'admin',
  USUARIO: 'usuario',
};

function authMiddleware(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Token no proporcionado' });
  }

  const token = header.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Token inválido o expirado' });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.rol)) {
      return res.status(403).json({ error: 'No tiene permisos para esta acción' });
    }
    next();
  };
}

function requireCiaAccess(req, res, next) {
  const ciaId = getCiaId(req);
  if (!ciaId) return next();

  if (req.user.rol === ROLES.SUPERADMIN) return next();

  if (req.user.cia_id && String(req.user.cia_id) !== String(ciaId)) {
    return res.status(403).json({ error: 'No tiene acceso a esta empresa' });
  }
  next();
}

function getCiaId(req) {
  if (req.ciaId) return String(req.ciaId);
  if (req.params?.ciaId) return String(req.params.ciaId);
  if (req.user?.rol === ROLES.SUPERADMIN && req.headers['x-cia-context']) {
    return String(req.headers['x-cia-context']);
  }
  if (req.user?.cia_id) return String(req.user.cia_id);
  return null;
}

function ensureCiaIdParam(req, res, next) {
  const ciaId = getCiaId(req);
  if (ciaId) {
    req.ciaId = ciaId;
    req.params = { ...req.params, ciaId };
  }
  next();
}

function empresaContext(req, res, next) {
  let ciaId;

  if (req.user.rol === ROLES.SUPERADMIN) {
    ciaId = req.headers['x-cia-context'];
    if (!ciaId) {
      return res.status(400).json({ error: 'Debe seleccionar una empresa para esta operación' });
    }
  } else {
    ciaId = req.user.cia_id;
    if (!ciaId) {
      return res.status(403).json({ error: 'Usuario sin empresa asignada' });
    }
    const headerCia = req.headers['x-cia-context'];
    if (headerCia && String(headerCia) !== String(ciaId)) {
      return res.status(403).json({ error: 'No puede operar sobre otra empresa' });
    }
  }

  req.ciaId = String(ciaId);
  req.params = { ...req.params, ciaId: String(ciaId) };
  return requireCiaAccess(req, res, next);
}

function generateToken(user) {
  const jti = crypto.randomUUID();
  const payload = {
    sub: user.id,
    usuario_id: user.id,
    id: user.id,
    email: user.email,
    nombre: user.nombre,
    grupo: user.rol,
    rol: user.rol,
    cia_id: user.cia_id,
  };
  const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '12h', jwtid: jti });
  return { token, jti, payload };
}

module.exports = {
  authMiddleware,
  requireRole,
  requireCiaAccess,
  empresaContext,
  getCiaId,
  ensureCiaIdParam,
  generateToken,
  ROLES,
};
