'use strict';
// Manejo de errores: al usuario solo le llega un mensaje genérico; el detalle va al log del servidor.

function noEncontrado(req, res) {
  res.status(404).render('errores/error', {
    titulo: 'Página no encontrada',
    estado: 404,
    mensaje: 'La página que buscas no existe.',
  });
}

function manejadorErrores(err, req, res, next) {
  if (res.headersSent) return next(err);

  if (err.code === 'EBADCSRFTOKEN') {
    return res.status(403).render('errores/error', {
      titulo: 'Formulario vencido',
      estado: 403,
      mensaje: 'El formulario venció o no es válido. Recarga la página y vuelve a intentarlo.',
    });
  }

  const estado = Number.isInteger(err.status) && err.status >= 400 && err.status < 500 ? err.status : 500;
  if (estado === 500) {
    console.error(`[error] ${req.method} ${req.originalUrl}`, err);
  }
  return res.status(estado).render('errores/error', {
    titulo: estado === 500 ? 'Error interno' : 'Solicitud no válida',
    estado,
    mensaje: estado === 500
      ? 'Ocurrió un error. Intenta de nuevo más tarde.'
      : 'No se pudo procesar la solicitud.',
  });
}

module.exports = { noEncontrado, manejadorErrores };
