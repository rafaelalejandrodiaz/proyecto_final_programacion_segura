'use strict';
const config = require('./config/env');
const app = require('./app');
const pool = require('./config/db');
const { store } = require('./config/sesion');

async function arrancar() {
  // Falla pronto si la base de datos no responde
  await pool.query('SELECT 1');

  const servidor = app.listen(config.puerto, '0.0.0.0', () => {
    console.log(`Plataforma de Auditoría STRIDE escuchando en el puerto ${config.puerto}`);
  });

  const cerrar = (senal) => {
    console.log(`${senal} recibido, cerrando...`);
    servidor.close(async () => {
      await store.close().catch(() => {});
      await pool.end().catch(() => {});
      process.exit(0);
    });
  };
  process.on('SIGTERM', () => cerrar('SIGTERM'));
  process.on('SIGINT', () => cerrar('SIGINT'));
}

arrancar().catch((error) => {
  console.error('No se pudo arrancar la aplicación:', error.code || error.message);
  process.exit(1);
});
