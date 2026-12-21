'use strict';
// Portal del analista: procesos 1.5 (consultar incidentes y resultados) y 1.6.1-1.6.3 (enviar solución).
// Todas las rutas pasan antes por requiereRol('analista') y cada consulta filtra por el usuario de la sesión.
const crypto = require('node:crypto');
const Incidente = require('../models/incidenteModel');
const Envio = require('../models/envioModel');
const bitacora = require('../models/bitacoraModel');
const archivos = require('../lib/archivos');
const { archivoDe } = require('../middleware/subidas');
const { idValido, uuidValido } = require('../lib/validacion');
const { vistaParaAnalista } = require('../lib/reportes');

const MAX_EN_COLA = 3;

async function inicio(req, res) {
  const [incidentes, envios] = await Promise.all([
    Incidente.listarPublicados(),
    Envio.listarPorAnalista(req.session.usuario.id),
  ]);
  res.render('analista/inicio', {
    titulo: 'Portal del analista',
    totalIncidentes: incidentes.length,
    recientes: envios.slice(0, 5),
  });
}

async function catalogo(req, res) {
  const incidentes = await Incidente.listarPublicados();
  res.render('analista/catalogo', { titulo: 'Catálogo de incidentes', incidentes });
}

async function renderIncidente(req, res, incidente, { error = null, estado = 200 } = {}) {
  const envios = await Envio.listarPorAnalista(req.session.usuario.id, incidente.id);
  return res.status(estado).render('analista/incidente', {
    titulo: incidente.titulo,
    incidente,
    envios,
    error,
    maxKb: archivos.MAX_BYTES_SCRIPT / 1024,
  });
}

async function verIncidente(req, res, next) {
  const id = idValido(req.params.id);
  const incidente = id ? await Incidente.buscarPublicado(id) : null;
  if (!incidente) return next();
  return renderIncidente(req, res, incidente);
}

// 1.6.1 Validar archivo → 1.6.2 Guardar envío (UUID + SHA-256) → 1.6.3 Cola de trabajos
async function enviar(req, res, next) {
  const id = idValido(req.params.id);
  const incidente = id ? await Incidente.buscarPublicado(id) : null;
  if (!incidente) return next();

  const usuario = req.session.usuario;
  const archivo = archivoDe(req, 'archivo');
  const error = req.errorSubida || archivos.validarScript(archivo);
  if (error) {
    await bitacora.registrar({
      usuarioId: usuario.id,
      accion: 'envio_rechazado',
      detalle: `incidente ${incidente.id}: ${error}`,
      ip: req.ip,
    });
    return renderIncidente(req, res, incidente, { error, estado: 400 });
  }
  if ((await Envio.contarEnCola(usuario.id)) >= MAX_EN_COLA) {
    return renderIncidente(req, res, incidente, {
      error: `Ya tienes ${MAX_EN_COLA} envíos en cola. Espera a que terminen para enviar otro.`,
      estado: 429,
    });
  }

  const { ruta, hash } = await archivos.guardarScript(archivo.buffer, 'soluciones');
  const uuid = crypto.randomUUID();
  await Envio.crear({
    uuid,
    incidenteId: incidente.id,
    analistaId: usuario.id,
    nombreOriginal: archivos.nombreMostrable(archivo.originalname),
    ruta,
    hash,
  });
  await bitacora.registrar({
    usuarioId: usuario.id,
    accion: 'envio_creado',
    detalle: `envío ${uuid} al incidente ${incidente.id}; sha256 ${hash}`,
    ip: req.ip,
  });
  return res.redirect(`/analista/envios/${uuid}?aviso=recibido`);
}

async function misEnvios(req, res) {
  const envios = await Envio.listarPorAnalista(req.session.usuario.id);
  res.render('analista/envios', { titulo: 'Mis envíos', envios });
}

async function verEnvio(req, res, next) {
  const uuid = uuidValido(req.params.uuid);
  const envio = uuid ? await Envio.buscarDeAnalista(uuid, req.session.usuario.id) : null;
  if (!envio) {
    // Mismo 404 exista o no el envío: no se revela si es de otro analista (IDOR)
    if (uuid) {
      await bitacora.registrar({
        usuarioId: req.session.usuario.id,
        accion: 'envio_no_autorizado',
        detalle: `GET ${req.originalUrl}`,
        ip: req.ip,
      });
    }
    return next();
  }
  return res.render('analista/envio', {
    titulo: 'Resultado del envío',
    envio,
    reporte: vistaParaAnalista(envio.reporte),
    aviso: req.query.aviso === 'recibido',
  });
}

module.exports = { inicio, catalogo, verIncidente, enviar, misEnvios, verEnvio };
