'use strict';
// Recepción de archivos (multipart/form-data) con multer.
// - Se guardan primero en memoria con límites estrictos; el controlador los valida y los escribe en disco.
// - Las rutas que usan esto se montan ANTES del verificarCsrf global y llaman a verificarCsrf
//   justo después de multer (ver routes/subidasRoutes.js).
const multer = require('multer');
const { MAX_BYTES_SCRIPT } = require('../lib/archivos');

const receptor = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_BYTES_SCRIPT,
    files: 3,
    fields: 20,
    fieldSize: 20 * 1024,
    parts: 25,
    headerPairs: 100,
  },
});

const MENSAJES = {
  LIMIT_FILE_SIZE: `Un archivo pasa del máximo de ${MAX_BYTES_SCRIPT / 1024} KB.`,
  LIMIT_FILE_COUNT: 'Se enviaron demasiados archivos.',
  LIMIT_UNEXPECTED_FILE: 'Se recibió un archivo en un campo no permitido.',
  LIMIT_FIELD_VALUE: 'Uno de los campos de texto es demasiado largo.',
  LIMIT_FIELD_COUNT: 'El formulario tiene demasiados campos.',
  LIMIT_PART_COUNT: 'El formulario tiene demasiadas partes.',
};

// campos: [{ name: 'archivo', maxCount: 1 }, ...]. Un error de multer no corta la petición:
// queda en req.errorSubida para que el controlador muestre el formulario con el mensaje.
function recibirArchivos(campos) {
  const middleware = receptor.fields(campos);
  return (req, res, next) => middleware(req, res, (error) => {
    if (error instanceof multer.MulterError) {
      req.errorSubida = MENSAJES[error.code] || 'No se pudo recibir el archivo.';
      req.body = req.body || {};
      return next();
    }
    return next(error);
  });
}

// Primer archivo de un campo, o null
function archivoDe(req, campo) {
  const lista = req.files && req.files[campo];
  return Array.isArray(lista) && lista.length > 0 ? lista[0] : null;
}

module.exports = { recibirArchivos, archivoDe };
