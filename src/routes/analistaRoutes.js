'use strict';
// Portal del analista (procesos 1.5 y 1.6 del DFD). Todas las rutas exigen el rol "analista".
// La ruta que recibe el archivo de la solución está en subidasRoutes.js.
const express = require('express');
const analista = require('../controllers/analistaController');
const { requiereRol } = require('../middleware/auth');

const router = express.Router();
router.use(requiereRol('analista'));

router.get('/', analista.inicio);
router.get('/incidentes', analista.catalogo);
router.get('/incidentes/:id', analista.verIncidente);
router.get('/envios', analista.misEnvios);
router.get('/envios/:uuid', analista.verEnvio);

module.exports = router;
