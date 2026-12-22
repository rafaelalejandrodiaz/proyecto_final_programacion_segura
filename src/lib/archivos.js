'use strict';
// Manejo seguro de los scripts subidos (procesos 1.6.1 y 1.6.2 del DFD; RS-08 y RS-09).
// - Solo .py, con tamaño máximo y contenido verificado como texto UTF-8 (no se confía en la extensión).
// - Se guardan con un nombre UUID, fuera de la carpeta pública y sin permiso de ejecución.
// - Se calcula su SHA-256 al guardar; el motor lo vuelve a verificar antes de ejecutar.
// - Las rutas que vienen de la base de datos se validan con un patrón fijo antes de abrirlas.
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const config = require('../config/env');

const MAX_BYTES_SCRIPT = 64 * 1024;
const EXTENSIONES_PERMITIDAS = new Set(['.py']);
const CARPETAS = new Set(['incidentes', 'soluciones']);
const PATRON_RUTA = /^(incidentes|soluciones)\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.py$/;

// Firmas de archivos binarios que nunca deben pasar como "script" aunque se renombren a .py
const FIRMAS_BINARIAS = [
  Buffer.from([0x7f, 0x45, 0x4c, 0x46]), // ELF (ejecutable Linux)
  Buffer.from([0x4d, 0x5a]), // MZ (ejecutable Windows)
  Buffer.from([0x50, 0x4b, 0x03, 0x04]), // ZIP
  Buffer.from('%PDF'),
];

function sha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

// Hash único de los tres scripts de un caso (inicialización, sanitización y estado final)
function hashScripts(buffers) {
  return sha256(buffers.map(sha256).join(':'));
}

// Devuelve un mensaje de error para el usuario, o null si el archivo es aceptable
function validarScript(archivo) {
  if (!archivo || !archivo.buffer) return 'Falta el archivo.';
  const extension = path.extname(String(archivo.originalname || '')).toLowerCase();
  if (!EXTENSIONES_PERMITIDAS.has(extension)) return 'Solo se aceptan scripts de Python (.py).';
  if (archivo.size === 0) return 'El archivo está vacío.';
  if (archivo.size > MAX_BYTES_SCRIPT) return `El archivo pasa del máximo de ${MAX_BYTES_SCRIPT / 1024} KB.`;

  const datos = archivo.buffer;
  if (FIRMAS_BINARIAS.some((firma) => datos.subarray(0, firma.length).equals(firma)) || datos.includes(0)) {
    return 'El archivo no es un script de texto.';
  }
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(datos);
  } catch {
    return 'El archivo debe estar en texto UTF-8.';
  }
  return null;
}

// Nombre original solo para mostrarlo; nunca se usa para guardar ni para abrir archivos
function nombreMostrable(original) {
  const base = path.posix.basename(String(original || '').replace(/\\/g, '/'));
  return base.replace(/[^\p{L}\p{N}._\- ()]/gu, '_').slice(0, 100) || 'script.py';
}

async function guardarScript(buffer, carpeta) {
  if (!CARPETAS.has(carpeta)) throw new Error('Carpeta de destino no permitida');
  const directorio = path.join(config.uploadDir, carpeta);
  await fs.mkdir(directorio, { recursive: true, mode: 0o755 });
  const nombre = `${crypto.randomUUID()}.py`;
  // flag "wx": falla si el archivo ya existiera; modo 0644: sin permiso de ejecución
  await fs.writeFile(path.join(directorio, nombre), buffer, { flag: 'wx', mode: 0o644 });
  return { ruta: `${carpeta}/${nombre}`, hash: sha256(buffer) };
}

function rutaAbsoluta(rutaRelativa) {
  if (typeof rutaRelativa !== 'string' || !PATRON_RUTA.test(rutaRelativa)) {
    throw new Error('Ruta de archivo no válida');
  }
  return path.join(config.uploadDir, rutaRelativa);
}

async function leerScript(rutaRelativa) {
  const datos = await fs.readFile(rutaAbsoluta(rutaRelativa));
  if (datos.length > MAX_BYTES_SCRIPT) throw new Error('El archivo guardado excede el tamaño permitido');
  return datos;
}

module.exports = {
  MAX_BYTES_SCRIPT,
  sha256,
  hashScripts,
  validarScript,
  nombreMostrable,
  guardarScript,
  leerScript,
};
