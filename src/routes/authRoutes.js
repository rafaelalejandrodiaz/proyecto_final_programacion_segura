'use strict';
const express = require('express');
const { rateLimit } = require('express-rate-limit');
const auth = require('../controllers/authController');
const { requiereSesion } = require('../middleware/auth');

const router = express.Router();

// Límite por IP contra fuerza bruta (además del bloqueo por cuenta en authController)
const limiteLogin = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (req, res) => res.status(429).render('auth/login', {
    titulo: 'Iniciar sesión',
    error: 'Demasiados intentos desde esta conexión. Espera unos minutos.',
    correo: '',
  }),
});

router.get('/login', auth.mostrarLogin);
router.post('/login', limiteLogin, auth.iniciarSesion);
router.post('/logout', requiereSesion, auth.cerrarSesion);

module.exports = router;
