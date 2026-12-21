'use strict';
// Proceso 1.9 del DFD: consola de supervisión y reportes del Auditor Líder (RF-12 y RF-13).
const Envio = require('../models/envioModel');
const Incidente = require('../models/incidenteModel');
const Usuario = require('../models/usuarioModel');
const bitacora = require('../models/bitacoraModel');
const archivos = require('../lib/archivos');
const { idValido, uuidValido } = require('../lib/validacion');
const { vistaParaAuditor, celdaCsv } = require('../lib/reportes');

const VEREDICTOS = ['aprobada', 'fallida', 'en_cola'];

function leerFiltros(query) {
  const veredicto = typeof query.veredicto === 'string' && VEREDICTOS.includes(query.veredicto) ? query.veredicto : '';
  return {
    analistaId: idValido(typeof query.analista === 'string' ? query.analista : '') || null,
    incidenteId: idValido(typeof query.incidente === 'string' ? query.incidente : '') || null,
    veredicto,
  };
}

async function consola(req, res) {
  const filtros = leerFiltros(req.query);
  const [envios, resumen, analistas, incidentes] = await Promise.all([
    Envio.listarConFiltros(filtros),
    Envio.resumenPorAnalista(),
    Usuario.listarPorRol('analista'),
    Incidente.listarParaFiltro(),
  ]);
  const consulta = new URLSearchParams();
  if (filtros.analistaId) consulta.set('analista', filtros.analistaId);
  if (filtros.incidenteId) consulta.set('incidente', filtros.incidenteId);
  if (filtros.veredicto) consulta.set('veredicto', filtros.veredicto);
  res.render('auditor/consola', {
    titulo: 'Consola de supervisión',
    envios,
    resumen,
    analistas,
    incidentes,
    filtros,
    consultaCsv: consulta.toString(),
  });
}

async function verEnvio(req, res, next) {
  const uuid = uuidValido(req.params.uuid);
  const envio = uuid ? await Envio.buscarPorUuid(uuid) : null;
  if (!envio) return next();
  let codigo = null;
  let integridad = null;
  try {
    const datos = await archivos.leerScript(envio.ruta_archivo);
    codigo = datos.toString('utf8');
    integridad = archivos.sha256(datos) === envio.hash_sha256;
  } catch {
    // codigo e integridad se quedan en null: la vista avisa que no se pudo leer
  }
  await bitacora.registrar({
    usuarioId: req.session.usuario.id,
    accion: 'codigo_consultado',
    detalle: `envío ${envio.uuid}`,
    ip: req.ip,
  });
  return res.render('auditor/envio', {
    titulo: 'Detalle del envío',
    envio,
    codigo,
    integridad,
    reporte: vistaParaAuditor(envio.reporte),
  });
}

async function verBitacora(req, res) {
  const acciones = await bitacora.listarAcciones();
  const accion = typeof req.query.accion === 'string' && acciones.includes(req.query.accion) ? req.query.accion : null;
  const eventos = await bitacora.listarRecientes({ accion });
  res.render('auditor/bitacora', { titulo: 'Bitácora', eventos, acciones, accion });
}

// Reporte descargable con los mismos filtros de la consola
async function exportarCsv(req, res) {
  const filtros = leerFiltros(req.query);
  const envios = await Envio.listarConFiltros(filtros, 5000);
  const encabezado = ['envio', 'fecha', 'analista', 'correo', 'incidente', 'categoria', 'estado', 'veredicto', 'motivo', 'duracion_ms', 'sha256'];
  const filas = envios.map((e) => [
    e.uuid,
    e.creado_en ? new Date(e.creado_en).toISOString() : '',
    e.analista,
    e.correo_analista,
    e.incidente,
    e.categoria_stride,
    e.estado,
    e.veredicto || '',
    e.motivo || '',
    e.duracion_ms ?? '',
    e.hash_sha256,
  ].map(celdaCsv).join(','));
  await bitacora.registrar({
    usuarioId: req.session.usuario.id,
    accion: 'reporte_exportado',
    detalle: `${envios.length} envíos`,
    ip: req.ip,
  });
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', 'attachment; filename="reporte_auditorias.csv"');
  res.set('Cache-Control', 'no-store');
  res.send(`\uFEFF${[encabezado.map(celdaCsv).join(','), ...filas].join('\r\n')}\r\n`);
}

module.exports = { consola, verEnvio, verBitacora, exportarCsv };
