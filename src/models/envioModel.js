'use strict';
// Envíos de los analistas (almacén 1.7) y cola de trabajos (1.6.3: estado = 'pendiente').
// La cola solo guarda el ID del envío; el motor lee el archivo y verifica su hash al tomarlo.
const pool = require('../config/db');

async function crear({ uuid, incidenteId, analistaId, nombreOriginal, ruta, hash }) {
  const [resultado] = await pool.execute(
    `INSERT INTO envios (uuid, incidente_id, analista_id, nombre_original, ruta_archivo, hash_sha256)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [uuid, incidenteId, analistaId, nombreOriginal, ruta, hash],
  );
  return resultado.insertId;
}

async function contarEnCola(analistaId) {
  const [filas] = await pool.execute(
    "SELECT COUNT(*) AS total FROM envios WHERE analista_id = ? AND estado IN ('pendiente', 'ejecutando')",
    [analistaId],
  );
  return Number(filas[0].total);
}

const SELECT_CON_RESULTADO = `
  SELECT e.id, e.uuid, e.incidente_id, e.analista_id, e.nombre_original, e.ruta_archivo, e.hash_sha256,
         e.estado, e.creado_en,
         i.titulo AS incidente, i.categoria_stride,
         u.nombre AS analista, u.correo AS correo_analista,
         r.veredicto, r.motivo, r.salida AS reporte, r.errores, r.codigo_salida, r.duracion_ms,
         r.hash_evaluado, r.creado_en AS evaluado_en
    FROM envios e
    JOIN incidentes i ON i.id = e.incidente_id
    JOIN usuarios u ON u.id = e.analista_id
    LEFT JOIN resultados r ON r.envio_id = e.id`;

// Siempre filtrado por el analista de la sesión (control contra IDOR, RS-07)
async function listarPorAnalista(analistaId, incidenteId = null) {
  const condiciones = ['e.analista_id = ?'];
  const valores = [analistaId];
  if (incidenteId) {
    condiciones.push('e.incidente_id = ?');
    valores.push(incidenteId);
  }
  const [filas] = await pool.execute(
    `${SELECT_CON_RESULTADO} WHERE ${condiciones.join(' AND ')} ORDER BY e.id DESC LIMIT 100`,
    valores,
  );
  return filas;
}

async function buscarDeAnalista(uuid, analistaId) {
  const [filas] = await pool.execute(`${SELECT_CON_RESULTADO} WHERE e.uuid = ? AND e.analista_id = ?`, [uuid, analistaId]);
  return filas[0] || null;
}

// Solo para el Auditor (la ruta ya exige el rol)
async function buscarPorUuid(uuid) {
  const [filas] = await pool.execute(`${SELECT_CON_RESULTADO} WHERE e.uuid = ?`, [uuid]);
  return filas[0] || null;
}

// Consola de supervisión: filtros opcionales por analista, incidente y veredicto (RF-13)
async function listarConFiltros({ analistaId, incidenteId, veredicto }, limite = 200) {
  const condiciones = [];
  const valores = [];
  if (analistaId) {
    condiciones.push('e.analista_id = ?');
    valores.push(analistaId);
  }
  if (incidenteId) {
    condiciones.push('e.incidente_id = ?');
    valores.push(incidenteId);
  }
  if (veredicto === 'aprobada' || veredicto === 'fallida') {
    condiciones.push('r.veredicto = ?');
    valores.push(veredicto);
  } else if (veredicto === 'en_cola') {
    condiciones.push("e.estado IN ('pendiente', 'ejecutando')");
  }
  const donde = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
  const [filas] = await pool.execute(
    `${SELECT_CON_RESULTADO} ${donde} ORDER BY e.id DESC LIMIT ${Number(limite)}`,
    valores,
  );
  return filas;
}

async function resumenPorAnalista() {
  const [filas] = await pool.query(
    `SELECT u.id, u.nombre, u.correo,
            COUNT(e.id) AS intentos,
            COALESCE(SUM(r.veredicto = 'aprobada'), 0) AS aprobadas,
            COALESCE(SUM(r.veredicto = 'fallida'), 0) AS fallidas,
            COALESCE(SUM(e.estado IN ('pendiente', 'ejecutando')), 0) AS en_cola,
            MAX(e.creado_en) AS ultimo_envio
       FROM usuarios u
       LEFT JOIN envios e ON e.analista_id = u.id
       LEFT JOIN resultados r ON r.envio_id = e.id
      WHERE u.rol = 'analista'
      GROUP BY u.id
      ORDER BY u.nombre`,
  );
  return filas;
}

// ---- Funciones del motor (cola 1.6.3) ----

// Toma el envío pendiente más antiguo y lo marca como "ejecutando" en una sola transacción.
// SKIP LOCKED evita que dos trabajadores tomen el mismo envío.
async function tomarSiguiente() {
  const conexion = await pool.getConnection();
  try {
    await conexion.beginTransaction();
    const [filas] = await conexion.query(
      `SELECT id, uuid, incidente_id, analista_id, ruta_archivo, hash_sha256
         FROM envios
        WHERE estado = 'pendiente'
        ORDER BY id
        LIMIT 1
        FOR UPDATE SKIP LOCKED`,
    );
    if (filas.length === 0) {
      await conexion.commit();
      return null;
    }
    await conexion.execute("UPDATE envios SET estado = 'ejecutando' WHERE id = ?", [filas[0].id]);
    await conexion.commit();
    return filas[0];
  } catch (error) {
    await conexion.rollback().catch(() => {});
    throw error;
  } finally {
    conexion.release();
  }
}

async function marcarTerminado(id) {
  await pool.execute("UPDATE envios SET estado = 'terminado' WHERE id = ?", [id]);
}

async function devolverACola(id) {
  await pool.execute("UPDATE envios SET estado = 'pendiente' WHERE id = ? AND estado = 'ejecutando'", [id]);
}

// Al arrancar el motor: lo que quedó "ejecutando" por un reinicio vuelve a la cola
async function reiniciarInterrumpidos() {
  const [resultado] = await pool.execute("UPDATE envios SET estado = 'pendiente' WHERE estado = 'ejecutando'");
  return resultado.affectedRows;
}

module.exports = {
  crear,
  contarEnCola,
  listarPorAnalista,
  buscarDeAnalista,
  buscarPorUuid,
  listarConFiltros,
  resumenPorAnalista,
  tomarSiguiente,
  marcarTerminado,
  devolverACola,
  reiniciarInterrumpidos,
};
