'use strict';
// Protección CSRF con token por sesión (patrón "synchronizer token").
// Cada formulario lleva <input type="hidden" name="_csrf" value="<%= csrfToken %>">.
//
// IMPORTANTE para formularios con archivos (multipart/form-data): el cuerpo todavía no está
// leído cuando corre este middleware global, así que esa petición se RECHAZA (falla segura).
// Las rutas de subida se montan ANTES de este middleware y llaman a verificarCsrf
// justo después de multer, por ejemplo:  router.post('/envios', subir.single('archivo'), verificarCsrf, ...)
const crypto = require('node:crypto');

const METODOS_SEGUROS = new Set(['GET', 'HEAD', 'OPTIONS']);

function nuevoToken() {
  return crypto.randomBytes(32).toString('hex');
}

// Asegura que la sesión tenga un token y lo deja disponible para las vistas
function prepararCsrf(req, res, next) {
  if (!req.session.csrfToken) {
    req.session.csrfToken = nuevoToken();
  }
  res.locals.csrfToken = req.session.csrfToken;
  next();
}

function tokenValido(req) {
  const esperado = req.session && req.session.csrfToken;
  const recibido = (req.body && req.body._csrf) || req.get('x-csrf-token') || '';
  if (!esperado || typeof recibido !== 'string') return false;
  const a = Buffer.from(recibido);
  const b = Buffer.from(esperado);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function verificarCsrf(req, res, next) {
  if (METODOS_SEGUROS.has(req.method) || tokenValido(req)) return next();
  const error = new Error('Token CSRF inválido o ausente');
  error.status = 403;
  error.code = 'EBADCSRFTOKEN';
  return next(error);
}

module.exports = { prepararCsrf, verificarCsrf, nuevoToken };
