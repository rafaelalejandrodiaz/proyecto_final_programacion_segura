'use strict';
// Lee y valida la configuración. Si falta algo importante, la app no arranca.
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env'), quiet: true });

function requerida(nombre) {
  const valor = process.env[nombre];
  if (!valor) {
    throw new Error(`Falta la variable de entorno ${nombre} (revisa tu archivo .env)`);
  }
  return valor;
}

function entero(nombre, porDefecto) {
  const valor = Number.parseInt(process.env[nombre] ?? '', 10);
  return Number.isInteger(valor) && valor > 0 ? valor : porDefecto;
}

const sessionSecret = requerida('SESSION_SECRET');
if (sessionSecret.length < 32) {
  throw new Error('SESSION_SECRET debe tener al menos 32 caracteres');
}

const config = Object.freeze({
  produccion: process.env.NODE_ENV === 'production',
  puerto: entero('PORT', 3000),
  https: process.env.HTTPS === 'true',
  trustProxy: process.env.TRUST_PROXY === 'true',
  db: Object.freeze({
    host: process.env.DB_HOST || '127.0.0.1',
    port: entero('DB_PORT', 3306),
    user: requerida('DB_USER'),
    password: requerida('DB_PASSWORD'),
    database: requerida('DB_NAME'),
    // TLS hacia MySQL: activado salvo que DB_SSL=false. Con DB_SSL_CA se verifica el certificado.
    ssl: process.env.DB_SSL !== 'false',
    sslCa: process.env.DB_SSL_CA || null,
  }),
  sesion: Object.freeze({
    secreto: sessionSecret,
    minutos: entero('SESSION_MINUTOS', 30),
  }),
  login: Object.freeze({
    bcryptCost: Math.max(entero('BCRYPT_COST', 12), 10),
    maxIntentos: entero('MAX_INTENTOS', 5),
    minutosBloqueo: entero('MINUTOS_BLOQUEO', 15),
  }),
  uploadDir: path.resolve(process.env.UPLOAD_DIR || './envios'),
  // Motor de auditoría y Servidor de pruebas (4.0): contenedores efímeros
  motor: Object.freeze({
    dockerBin: process.env.DOCKER_BIN || 'docker',
    imagenSandbox: process.env.SANDBOX_IMAGEN || 'python:3.13-slim',
    segundosPorEjecucion: entero('SANDBOX_SEGUNDOS_EJECUCION', 5),
    intervaloMs: entero('MOTOR_INTERVALO_MS', 2000),
    concurrencia: Math.min(entero('MOTOR_CONCURRENCIA', 1), 4),
  }),
});

module.exports = config;
