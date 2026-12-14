'use strict';
// Proceso 1.1 del DFD: iniciar sesión y validar sesión.
const bcrypt = require('bcrypt');
const config = require('../config/env');
const Usuario = require('../models/usuarioModel');
const bitacora = require('../models/bitacoraModel');
const { nuevoToken } = require('../middleware/csrf');

// Mensaje único para cualquier fallo: no revela si el correo existe ni si la cuenta está bloqueada
const MENSAJE_FALLO = 'No fue posible iniciar sesión. Revisa tu correo y contraseña o intenta más tarde.';
const CORREO_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_BYTES_CONTRASENA = 72; // bcrypt solo usa los primeros 72 bytes

// Hash de relleno: si el correo no existe se compara igual, para que el tiempo de respuesta no lo delate
const HASH_RELLENO = bcrypt.hashSync('relleno-para-tiempo-constante', config.login.bcryptCost);

function rutaInicio(rol) {
  return rol === 'auditor' ? '/auditor' : '/analista';
}

function mostrarLogin(req, res) {
  if (req.session.usuario) return res.redirect(rutaInicio(req.session.usuario.rol));
  return res.render('auth/login', { titulo: 'Iniciar sesión', error: null, correo: '' });
}

async function iniciarSesion(req, res) {
  const correo = String(req.body.correo || '').trim().toLowerCase();
  const contrasena = String(req.body.contrasena || '');

  const rechazar = async (usuarioId, detalle) => {
    await bitacora.registrar({ usuarioId, accion: 'inicio_sesion_fallido', detalle, ip: req.ip });
    return res.status(401).render('auth/login', { titulo: 'Iniciar sesión', error: MENSAJE_FALLO, correo });
  };

  const formatoValido = correo.length <= 255
    && CORREO_VALIDO.test(correo)
    && contrasena.length > 0
    && Buffer.byteLength(contrasena, 'utf8') <= MAX_BYTES_CONTRASENA;
  if (!formatoValido) return rechazar(null, 'datos con formato inválido');

  const usuario = await Usuario.buscarPorCorreo(correo);
  const coincide = await bcrypt.compare(contrasena, usuario ? usuario.hash_contrasena : HASH_RELLENO);

  if (!usuario || !usuario.activo) return rechazar(null, 'correo no registrado o cuenta inactiva');
  if (usuario.bloqueado) return rechazar(usuario.id, 'intento sobre cuenta bloqueada');
  if (!coincide) {
    const { bloqueada } = await Usuario.registrarIntentoFallido(
      usuario,
      config.login.maxIntentos,
      config.login.minutosBloqueo,
    );
    return rechazar(usuario.id, bloqueada ? 'contraseña incorrecta; cuenta bloqueada' : 'contraseña incorrecta');
  }

  await Usuario.limpiarIntentos(usuario.id);

  // Nueva sesión al iniciar sesión: evita la fijación de sesión
  await new Promise((resolve, reject) => req.session.regenerate((e) => (e ? reject(e) : resolve())));
  req.session.usuario = { id: usuario.id, nombre: usuario.nombre, rol: usuario.rol };
  req.session.csrfToken = nuevoToken();
  await new Promise((resolve, reject) => req.session.save((e) => (e ? reject(e) : resolve())));

  await bitacora.registrar({ usuarioId: usuario.id, accion: 'inicio_sesion', ip: req.ip });
  return res.redirect(rutaInicio(usuario.rol));
}

async function cerrarSesion(req, res) {
  const usuarioId = req.session.usuario && req.session.usuario.id;
  await bitacora.registrar({ usuarioId, accion: 'cierre_sesion', ip: req.ip });
  await new Promise((resolve, reject) => req.session.destroy((e) => (e ? reject(e) : resolve())));
  res.clearCookie('sid', { httpOnly: true, sameSite: 'strict', secure: config.https });
  return res.redirect('/login');
}

module.exports = { mostrarLogin, iniciarSesion, cerrarSesion, rutaInicio };
