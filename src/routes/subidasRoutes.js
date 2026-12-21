'use strict';
// Rutas con subida de archivos (multipart/form-data). Se montan en app.js ANTES del verificarCsrf global
// porque el token llega dentro del cuerpo multipart. Orden en cada ruta:
//   1) requiereRol (no se lee ningún archivo de quien no tiene permiso)
//   2) límite de peticiones por usuario
//   3) multer con límites (archivos en memoria)
//   4) verificarCsrf (ya con el cuerpo leído)
//   5) controlador, que valida el contenido y lo guarda con nombre UUID
const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { requiereRol } = require('../middleware/auth');
const { verificarCsrf } = require('../middleware/csrf');
const { recibirArchivos } = require('../middleware/subidas');
const incidentes = require('../controllers/incidentesController');
const analista = require('../controllers/analistaController');

const router = express.Router();

function limitePorUsuario(limite, minutos) {
  return rateLimit({
    windowMs: minutos * 60 * 1000,
    limit: limite,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (req) => `usuario-${req.session.usuario.id}`,
    handler: (req, res) => res.status(429).render('errores/error', {
      titulo: 'Demasiados envíos',
      estado: 429,
      mensaje: 'Hiciste demasiados envíos en poco tiempo. Espera unos minutos e intenta de nuevo.',
    }),
  });
}

const camposIncidente = recibirArchivos([
  { name: 'script_inicializacion', maxCount: 1 },
  { name: 'script_sanitizacion', maxCount: 1 },
  { name: 'script_estado_final', maxCount: 1 },
]);

// Auditor: crear y editar incidentes (proceso 1.3)
router.post('/auditor/incidentes', requiereRol('auditor'), limitePorUsuario(30, 10), camposIncidente, verificarCsrf, incidentes.crear);
router.post('/auditor/incidentes/:id', requiereRol('auditor'), limitePorUsuario(30, 10), camposIncidente, verificarCsrf, incidentes.actualizar);

// Analista: enviar solución (procesos 1.6.1 a 1.6.3)
router.post(
  '/analista/incidentes/:id/envios',
  requiereRol('analista'),
  limitePorUsuario(10, 10),
  recibirArchivos([{ name: 'archivo', maxCount: 1 }]),
  verificarCsrf,
  analista.enviar,
);

module.exports = router;
