const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { authenticate, JWT_SECRET } = require('../middleware/auth');

const router = express.Router();

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body || {};
    if (!username || !password) {
      return res.status(400).json({ message: 'Ingrese usuario y contraseña.' });
    }

    const user = await User.findOne({ username: String(username).trim().toLowerCase() }).populate(
      'dependencia'
    );

    if (!user || !user.active) {
      return res.status(401).json({ message: 'Credenciales inválidas o usuario inactivo.' });
    }

    const valid = await bcrypt.compare(String(password), user.passwordHash);
    if (!valid) {
      return res.status(401).json({ message: 'Credenciales inválidas.' });
    }

    user.lastLoginAt = new Date();
    await user.save();

    const token = jwt.sign(
      {
        sub: user._id.toString(),
        role: user.role,
        username: user.username,
      },
      JWT_SECRET,
      { expiresIn: '16h' }
    );

    return res.json({
      token,
      user: {
        id: user._id,
        username: user.username,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        globalReader: user.globalReader,
        dependencia: user.dependencia
          ? {
              id: user.dependencia._id,
              nombre: user.dependencia.nombre,
              codigo: user.dependencia.codigo,
              piso: user.dependencia.piso,
              correo: user.dependencia.correo,
            }
          : null,
      },
    });
  } catch (err) {
    console.error('Error en login:', err);
    return res.status(500).json({ message: 'Error interno al iniciar sesión.' });
  }
});

// GET /api/auth/me
router.get('/me', authenticate, async (req, res) => {
  const user = req.user;
  return res.json({
    user: {
      id: user._id,
      username: user.username,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      globalReader: user.globalReader,
      dependencia: user.dependencia
        ? {
            id: user.dependencia._id,
            nombre: user.dependencia.nombre,
            codigo: user.dependencia.codigo,
            piso: user.dependencia.piso,
            correo: user.dependencia.correo,
          }
        : null,
    },
  });
});

// PUT /api/auth/password
router.put('/password', authenticate, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword || String(newPassword).length < 6) {
      return res
        .status(400)
        .json({ message: 'La nueva contraseña debe tener al menos 6 caracteres.' });
    }

    const valid = await bcrypt.compare(String(currentPassword), req.user.passwordHash);
    if (!valid) {
      return res.status(400).json({ message: 'La contraseña actual no es correcta.' });
    }

    req.user.passwordHash = await bcrypt.hash(String(newPassword), 10);
    await req.user.save();
    return res.json({ message: 'Contraseña actualizada correctamente.' });
  } catch (err) {
    return res.status(500).json({ message: 'Error actualizando contraseña.' });
  }
});

module.exports = router;
