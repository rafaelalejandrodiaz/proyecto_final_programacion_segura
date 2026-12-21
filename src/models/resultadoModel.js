'use strict';
// Resultados de auditoría (almacén 1.8): un veredicto por envío, con el hash del archivo evaluado.
const pool = require('../config/db');

const MAX_TEXTO = 64 * 1024;

function recortar(texto) {
  if (texto === null || texto === undefined) return null;
  const cadena = String(texto);
  return cadena.length > MAX_TEXTO ? `${cadena.slice(0, MAX_TEXTO)}\n[recortado]` : cadena;
}

async function guardar(envioId, { veredicto, motivo, reporte, errores, codigoSalida, duracionMs, hashEvaluado }) {
  if (veredicto !== 'aprobada' && veredicto !== 'fallida') throw new Error('Veredicto no válido');
  await pool.execute(
    `INSERT INTO resultados (envio_id, veredicto, motivo, salida, errores, codigo_salida, duracion_ms, hash_evaluado)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE veredicto = VALUES(veredicto), motivo = VALUES(motivo), salida = VALUES(salida),
       errores = VALUES(errores), codigo_salida = VALUES(codigo_salida), duracion_ms = VALUES(duracion_ms),
       hash_evaluado = VALUES(hash_evaluado)`,
    [
      envioId,
      veredicto,
      String(motivo).slice(0, 255),
      JSON.stringify(reporte),
      recortar(errores),
      Number.isInteger(codigoSalida) ? codigoSalida : null,
      Number.isInteger(duracionMs) ? duracionMs : null,
      hashEvaluado,
    ],
  );
}

module.exports = { guardar };
