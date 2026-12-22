'use strict';
// Sesiones guardadas en MySQL, con cookie HttpOnly, SameSite=Strict y Secure cuando hay HTTPS.
const session = require('express-session');
const MySQLStore = require('express-mysql-session')(session);
const pool = require('./db');
const config = require('./env');

const duracionMs = config.sesion.minutos * 60 * 1000;

const store = new MySQLStore(
  {
    createDatabaseTable: false, // la tabla la crea db/init/01-esquema.sql
    endConnectionOnClose: false,
    clearExpired: true,
    checkExpirationInterval: 15 * 60 * 1000,
    expiration: duracionMs,
    schema: {
      tableName: 'sesiones',
      columnNames: { session_id: 'session_id', expires: 'expires', data: 'data' },
    },
  },
  pool,
);

const middlewareSesion = session({
  name: 'sid', // no revela el framework (el nombre por defecto es connect.sid)
  secret: config.sesion.secreto,
  store,
  resave: false,
  saveUninitialized: false,
  rolling: true, // la sesión vence tras N minutos sin actividad
  cookie: {
    httpOnly: true,
    sameSite: 'strict',
    secure: config.https,
    maxAge: duracionMs,
  },
});

module.exports = { middlewareSesion, store };
