'use strict';
// Modelo de usuarios (almacén 1.2 del DFD). Solo consultas preparadas.
const pool = require('../config/db');

async function buscarPorCorreo(correo) {
  const [filas] = await pool.execute(
    `SELECT id, nombre, correo, hash_contrasena, rol, activo,
            (bloqueado_hasta IS NOT NULL AND bloqueado_hasta > NOW()) AS bloqueado,
            intentos_fallidos
       FROM usuarios
      WHERE correo = ?
      LIMIT 1`,
    [correo],
  );
  return filas[0] || null;
}

// Suma un intento fallido; al llegar al máximo bloquea la cuenta y reinicia el contador.
async function registrarIntentoFallido(usuario, maxIntentos, minutosBloqueo) {
  const intentos = usuario.intentos_fallidos + 1;
  if (intentos >= maxIntentos) {
    await pool.execute(
      `UPDATE usuarios
          SET intentos_fallidos = 0,
              bloqueado_hasta = DATE_ADD(NOW(), INTERVAL ? MINUTE)
        WHERE id = ?`,
      [minutosBloqueo, usuario.id],
    );
    return { bloqueada: true };
  }
  await pool.execute('UPDATE usuarios SET intentos_fallidos = ? WHERE id = ?', [intentos, usuario.id]);
  return { bloqueada: false };
}

async function limpiarIntentos(id) {
  await pool.execute(
    'UPDATE usuarios SET intentos_fallidos = 0, bloqueado_hasta = NULL WHERE id = ?',
    [id],
  );
}

async function crear({ nombre, correo, hashContrasena, rol }) {
  const [resultado] = await pool.execute(
    'INSERT INTO usuarios (nombre, correo, hash_contrasena, rol) VALUES (?, ?, ?, ?)',
    [nombre, correo, hashContrasena, rol],
  );
  return resultado.insertId;
}

async function listarPorRol(rol) {
  const [filas] = await pool.execute('SELECT id, nombre, correo FROM usuarios WHERE rol = ? ORDER BY nombre', [rol]);
  return filas;
}

module.exports = { buscarPorCorreo, registrarIntentoFallido, limpiarIntentos, crear, listarPorRol };
