'use strict';
// Control de acceso del lado del servidor (RBAC). Ocultar botones en la vista NO basta:
// cada ruta protegida pasa por estos middleware.
const bitacora = require('../models/bitacoraModel');

function requiereSesion(req, res, next) {
  if (req.session.usuario) return next();
  return res.redirect('/login');
}

function requiereRol(...roles) {
  return async (req, res, next) => {
    const usuario = req.session.usuario;
    if (!usuario) return res.redirect('/login');
    if (roles.includes(usuario.rol)) return next();

    await bitacora.registrar({
      usuarioId: usuario.id,
      accion: 'acceso_denegado',
      detalle: `${req.method} ${req.originalUrl}`,
      ip: req.ip,
    });
    return res.status(403).render('errores/error', {
      titulo: 'Acceso denegado',
      estado: 403,
      mensaje: 'Tu rol no tiene permiso para entrar a esta sección.',
    });
  };
}

module.exports = { requiereSesion, requiereRol };
