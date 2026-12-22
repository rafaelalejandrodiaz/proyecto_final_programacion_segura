'use strict';
// Página de inicio del Auditor Líder con un resumen rápido.
const Incidente = require('../models/incidenteModel');
const Envio = require('../models/envioModel');

async function inicioAuditor(req, res) {
  const [incidentes, resumen] = await Promise.all([Incidente.listarTodos(), Envio.resumenPorAnalista()]);
  const totales = resumen.reduce((acc, fila) => ({
    intentos: acc.intentos + Number(fila.intentos),
    aprobadas: acc.aprobadas + Number(fila.aprobadas),
    fallidas: acc.fallidas + Number(fila.fallidas),
    enCola: acc.enCola + Number(fila.en_cola),
  }), { intentos: 0, aprobadas: 0, fallidas: 0, enCola: 0 });
  res.render('auditor/inicio', {
    titulo: 'Panel del Auditor Líder',
    totalIncidentes: incidentes.length,
    publicados: incidentes.filter((i) => i.publicado).length,
    totales,
  });
}

module.exports = { inicioAuditor };
