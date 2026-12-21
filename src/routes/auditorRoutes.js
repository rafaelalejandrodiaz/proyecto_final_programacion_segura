'use strict';
// Panel del Auditor Líder (procesos 1.3 y 1.9 del DFD). Todas las rutas exigen el rol "auditor".
// Las rutas que reciben archivos (crear y editar incidentes) están en subidasRoutes.js.
const express = require('express');
const panel = require('../controllers/panelController');
const incidentes = require('../controllers/incidentesController');
const consola = require('../controllers/consolaController');
const { requiereRol } = require('../middleware/auth');

const router = express.Router();
router.use(requiereRol('auditor'));

router.get('/', panel.inicioAuditor);

// 1.3 Gestionar incidentes STRIDE
router.get('/incidentes', incidentes.listar);
router.get('/incidentes/nuevo', incidentes.formularioNuevo);
router.get('/incidentes/:id', incidentes.ver);
router.get('/incidentes/:id/editar', incidentes.formularioEditar);
router.post('/incidentes/:id/publicar', incidentes.publicar);
router.post('/incidentes/:id/retirar', incidentes.retirar);

// 1.9 Supervisar y generar reportes
router.get('/consola', consola.consola);
router.get('/consola/reporte.csv', consola.exportarCsv);
router.get('/consola/envios/:uuid', consola.verEnvio);
router.get('/bitacora', consola.verBitacora);

module.exports = router;
