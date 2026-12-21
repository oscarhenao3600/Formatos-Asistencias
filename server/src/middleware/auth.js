const jwt = require('jsonwebtoken');
const User = require('../models/User');

const JWT_SECRET = process.env.JWT_SECRET || 'asistencia_formats_super_secret_2026';

async function authenticate(req, res, next) {
  try {
    // Soporta Authorization: Bearer <token> o ?token=<token> (útil para abrir PDFs inline en visor/nueva pestaña)
    let token = '';
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7);
    } else if (req.query && req.query.token) {
      token = String(req.query.token);
    }

    if (!token) {
      return res.status(401).json({ message: 'No autenticado. Inicie sesión.' });
    }

    const payload = jwt.verify(token, JWT_SECRET);
    const user = await User.findById(payload.sub).populate('dependencia');
    if (!user || !user.active) {
      return res.status(401).json({ message: 'Usuario inactivo o sesión inválida.' });
    }

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ message: 'Sesión expirada o token inválido.' });
  }
}

function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        message: 'No tiene permisos para realizar esta acción.',
      });
    }
    next();
  };
}

module.exports = {
  authenticate,
  authorizeRoles,
  JWT_SECRET,
};
