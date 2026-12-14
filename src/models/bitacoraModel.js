'use strict';
// Bitácora de eventos (control contra repudio, la R de STRIDE).
// El usuario de base de datos de la app solo puede INSERTAR y LEER aquí, nunca editar ni borrar.
const pool = require('../config/db');

const LIMITE_DETALLE = 255;

async function registrar({ usuarioId = null, accion, detalle = null, ip = null }) {
  try {
    await pool.execute(
      'INSERT INTO bitacora (usuario_id, accion, detalle, ip) VALUES (?, ?, ?, ?)',
      [usuarioId, accion, detalle ? String(detalle).slice(0, LIMITE_DETALLE) : null, ip],
    );
  } catch (error) {
    // Un fallo de la bitácora no debe tumbar la petición, pero sí quedar en el log del servidor
    console.error('[bitacora] no se pudo registrar el evento:', accion, error.code || error.message);
  }
}

module.exports = { registrar };
