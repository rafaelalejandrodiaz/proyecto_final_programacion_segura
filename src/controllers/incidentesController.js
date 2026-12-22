'use strict';
// Proceso 1.3 del DFD: el Auditor Líder registra, edita, publica y retira incidentes STRIDE.
// Todas las rutas pasan antes por requiereRol('auditor').
const Incidente = require('../models/incidenteModel');
const bitacora = require('../models/bitacoraModel');
const archivos = require('../lib/archivos');
const { archivoDe } = require('../middleware/subidas');
const { idValido } = require('../lib/validacion');

const CATEGORIAS = ['S', 'T', 'R', 'I', 'D', 'E'];
const MAX_LINEAS = 20;
const MAX_LARGO_LINEA = 500;

const SCRIPTS = [
  { campo: 'script_inicializacion', clave: 'inicializacion', nombre: 'inicialización' },
  { campo: 'script_sanitizacion', clave: 'sanitizacion', nombre: 'verificación de sanitización' },
  { campo: 'script_estado_final', clave: 'estadoFinal', nombre: 'verificación de estado final' },
];
const COLUMNA_RUTA = {
  inicializacion: 'ruta_script_inicializacion',
  sanitizacion: 'ruta_script_sanitizacion',
  estadoFinal: 'ruta_script_estado_final',
};

function lineas(texto) {
  return String(texto || '').replace(/\r\n/g, '\n').replace(/\n+$/, '').split('\n');
}

// Valida los campos de texto del formulario; devuelve { datos, errores }
function validarCampos(body) {
  const errores = [];
  const titulo = String(body.titulo || '').trim();
  const descripcion = String(body.descripcion || '').trim();
  const categoria = String(body.categoria_stride || '');
  const textoEntradas = String(body.entradas || '');
  const textoSalidas = String(body.salidas || '');

  if (titulo.length < 3 || titulo.length > 150) errores.push('El título debe tener entre 3 y 150 caracteres.');
  if (descripcion.length < 10 || descripcion.length > 5000) errores.push('La descripción debe tener entre 10 y 5000 caracteres.');
  if (!CATEGORIAS.includes(categoria)) errores.push('Elige una categoría STRIDE válida.');

  const entradas = lineas(textoEntradas);
  const salidas = lineas(textoSalidas);
  if (textoEntradas.trim() === '') {
    errores.push('Escribe al menos una entrada de validación.');
  } else if (entradas.length > MAX_LINEAS) {
    errores.push(`Máximo ${MAX_LINEAS} entradas de validación.`);
  } else if (entradas.some((linea) => linea.length > MAX_LARGO_LINEA) || salidas.some((linea) => linea.length > MAX_LARGO_LINEA)) {
    errores.push(`Cada línea de entrada o salida puede tener máximo ${MAX_LARGO_LINEA} caracteres.`);
  } else if (salidas.length !== entradas.length || textoSalidas.trim() === '') {
    errores.push('Debe haber una salida esperada por cada entrada (una por línea, en el mismo orden).');
  }

  return {
    errores,
    datos: { titulo, descripcion, categoria, entradas, salidas },
    formulario: { titulo, descripcion, categoria_stride: categoria, entradas: textoEntradas, salidas: textoSalidas },
  };
}

function renderFormulario(res, { incidente = null, formulario, errores = [], estado = 200 }) {
  return res.status(estado).render('auditor/incidentes/formulario', {
    titulo: incidente ? 'Editar incidente' : 'Nuevo incidente',
    incidente,
    formulario,
    errores,
    categorias: CATEGORIAS,
  });
}

async function listar(req, res) {
  const incidentes = await Incidente.listarTodos();
  res.render('auditor/incidentes/lista', { titulo: 'Incidentes STRIDE', incidentes, aviso: req.query.aviso || null });
}

function formularioNuevo(req, res) {
  renderFormulario(res, {
    formulario: { titulo: '', descripcion: '', categoria_stride: '', entradas: '', salidas: '' },
  });
}

async function crear(req, res) {
  const { datos, errores, formulario } = validarCampos(req.body || {});
  if (req.errorSubida) errores.push(req.errorSubida);

  const buffers = {};
  for (const script of SCRIPTS) {
    const archivo = archivoDe(req, script.campo);
    const error = archivos.validarScript(archivo);
    if (error) errores.push(`Script de ${script.nombre}: ${error}`);
    else buffers[script.clave] = archivo.buffer;
  }
  if (errores.length) return renderFormulario(res, { formulario, errores, estado: 400 });

  const rutas = {};
  for (const script of SCRIPTS) {
    rutas[script.clave] = (await archivos.guardarScript(buffers[script.clave], 'incidentes')).ruta;
  }
  const hashScripts = archivos.hashScripts(SCRIPTS.map((script) => buffers[script.clave]));
  const id = await Incidente.crear({ ...datos, rutas, hashScripts, creadoPor: req.session.usuario.id });

  await bitacora.registrar({
    usuarioId: req.session.usuario.id,
    accion: 'incidente_creado',
    detalle: `incidente ${id} (${datos.categoria}): ${datos.titulo}`,
    ip: req.ip,
  });
  return res.redirect(`/auditor/incidentes/${id}?aviso=creado`);
}

async function cargar(req) {
  const id = idValido(req.params.id);
  return id ? Incidente.buscarPorId(id) : null;
}

async function ver(req, res, next) {
  const incidente = await cargar(req);
  if (!incidente) return next();
  // El Auditor puede revisar el código de sus scripts (se muestra escapado)
  const codigo = {};
  for (const script of SCRIPTS) {
    try {
      codigo[script.clave] = (await archivos.leerScript(incidente[COLUMNA_RUTA[script.clave]])).toString('utf8');
    } catch {
      codigo[script.clave] = null;
    }
  }
  return res.render('auditor/incidentes/detalle', {
    titulo: incidente.titulo,
    incidente,
    codigo,
    scripts: SCRIPTS,
    aviso: req.query.aviso || null,
  });
}

async function formularioEditar(req, res, next) {
  const incidente = await cargar(req);
  if (!incidente) return next();
  return renderFormulario(res, {
    incidente,
    formulario: {
      titulo: incidente.titulo,
      descripcion: incidente.descripcion,
      categoria_stride: incidente.categoria_stride,
      entradas: incidente.entradas.join('\n'),
      salidas: incidente.salidas.join('\n'),
    },
  });
}

async function actualizar(req, res, next) {
  const incidente = await cargar(req);
  if (!incidente) return next();

  const { datos, errores, formulario } = validarCampos(req.body || {});
  if (req.errorSubida) errores.push(req.errorSubida);

  // Los scripts son opcionales al editar: si no se sube uno, se conserva el actual
  const nuevos = {};
  for (const script of SCRIPTS) {
    const archivo = archivoDe(req, script.campo);
    if (!archivo) continue;
    const error = archivos.validarScript(archivo);
    if (error) errores.push(`Script de ${script.nombre}: ${error}`);
    else nuevos[script.clave] = archivo.buffer;
  }
  if (errores.length) return renderFormulario(res, { incidente, formulario, errores, estado: 400 });

  const buffers = [];
  const rutas = {};
  for (const script of SCRIPTS) {
    if (nuevos[script.clave]) {
      rutas[script.clave] = (await archivos.guardarScript(nuevos[script.clave], 'incidentes')).ruta;
      buffers.push(nuevos[script.clave]);
    } else {
      buffers.push(await archivos.leerScript(incidente[COLUMNA_RUTA[script.clave]]));
    }
  }
  await Incidente.actualizar(incidente.id, { ...datos, rutas, hashScripts: archivos.hashScripts(buffers) });

  const cambiados = SCRIPTS.filter((script) => nuevos[script.clave]).map((script) => script.clave);
  await bitacora.registrar({
    usuarioId: req.session.usuario.id,
    accion: 'incidente_editado',
    detalle: `incidente ${incidente.id}${cambiados.length ? `; scripts nuevos: ${cambiados.join(', ')}` : ''}`,
    ip: req.ip,
  });
  return res.redirect(`/auditor/incidentes/${incidente.id}?aviso=editado`);
}

function cambiarPublicacion(publicar) {
  return async (req, res, next) => {
    const id = idValido(req.params.id);
    if (!id || !(await Incidente.cambiarPublicacion(id, publicar))) return next();
    await bitacora.registrar({
      usuarioId: req.session.usuario.id,
      accion: publicar ? 'incidente_publicado' : 'incidente_retirado',
      detalle: `incidente ${id}`,
      ip: req.ip,
    });
    return res.redirect(`/auditor/incidentes/${id}?aviso=${publicar ? 'publicado' : 'retirado'}`);
  };
}

module.exports = {
  listar,
  formularioNuevo,
  crear,
  ver,
  formularioEditar,
  actualizar,
  publicar: cambiarPublicacion(true),
  retirar: cambiarPublicacion(false),
};
