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

// Solo lectura: la app nunca edita ni borra la bitácora
async function listarRecientes({ accion = null, usuarioId = null } = {}, limite = 300) {
  const condiciones = [];
  const valores = [];
  if (accion) {
    condiciones.push('b.accion = ?');
    valores.push(accion);
  }
  if (usuarioId) {
    condiciones.push('b.usuario_id = ?');
    valores.push(usuarioId);
  }
  const donde = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
  const [filas] = await pool.execute(
    `SELECT b.id, b.accion, b.detalle, b.ip, b.creado_en, u.nombre AS usuario, u.rol
       FROM bitacora b LEFT JOIN usuarios u ON u.id = b.usuario_id
       ${donde}
      ORDER BY b.id DESC
      LIMIT ${Number(limite)}`,
    valores,
  );
  return filas;
}

async function listarAcciones() {
  const [filas] = await pool.query('SELECT DISTINCT accion FROM bitacora ORDER BY accion');
  return filas.map((fila) => fila.accion);
}

module.exports = { registrar, listarRecientes, listarAcciones };
