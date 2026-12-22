'use strict';
// Panel del Auditor Líder (procesos 1.3 y 1.9 del DFD). Todas las rutas exigen el rol "auditor".
const express = require('express');
const panel = require('../controllers/panelController');
const { requiereRol } = require('../middleware/auth');

const router = express.Router();
router.use(requiereRol('auditor'));

router.get('/', panel.inicioAuditor);
// Rama feature/gestion-incidentes: registrar y publicar casos STRIDE.
// Rama feature/consola-supervision: intentos, código fuente y reportes.

module.exports = router;
