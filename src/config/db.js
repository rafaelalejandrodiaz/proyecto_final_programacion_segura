'use strict';
// Pool de MySQL con consultas preparadas y conexión cifrada (TLS).
// Sin TLS, MySQL 8.4 obliga a pedir su llave pública y eso expone la contraseña a un intermediario.
const fs = require('node:fs');
const mysql = require('mysql2/promise');
const config = require('./env');

function opcionesTls() {
  if (!config.db.ssl) return undefined;
  if (config.db.sslCa) return { ca: fs.readFileSync(config.db.sslCa), rejectUnauthorized: true };
  return { rejectUnauthorized: false }; // certificado autofirmado de MySQL, red interna de Docker
}

module.exports = mysql.createPool({
  host: config.db.host,
  port: config.db.port,
  user: config.db.user,
  password: config.db.password,
  database: config.db.database,
  waitForConnections: true,
  connectionLimit: 10,
  multipleStatements: false,
  charset: 'utf8mb4',
  timezone: 'Z',
  ssl: opcionesTls(),
});
