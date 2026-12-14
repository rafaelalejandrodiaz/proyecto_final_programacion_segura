'use strict';
// Portal del analista (procesos 1.5 y 1.6 del DFD). Todas las rutas exigen el rol "analista".
const express = require('express');
const panel = require('../controllers/panelController');
const { requiereRol } = require('../middleware/auth');

const router = express.Router();
router.use(requiereRol('analista'));

router.get('/', panel.inicioAnalista);
// Rama feature/portal-analista: catálogo de incidentes y envío de soluciones.

module.exports = router;
