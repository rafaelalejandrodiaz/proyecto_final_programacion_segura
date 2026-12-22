'use strict';
// Incidentes STRIDE (almacén 1.4 del DFD). Solo consultas preparadas.
// El catálogo del analista usa columnas públicas: nunca entradas, salida esperada ni rutas de scripts.
const pool = require('../config/db');

const COLUMNAS_PUBLICAS = 'i.id, i.titulo, i.descripcion, i.categoria_stride, i.lenguaje, i.creado_en';

// Columnas de scripts que se pueden actualizar (lista blanca; nunca vienen del usuario)
const COLUMNAS_SCRIPT = {
  inicializacion: 'ruta_script_inicializacion',
  sanitizacion: 'ruta_script_sanitizacion',
  estadoFinal: 'ruta_script_estado_final',
};

async function crear(datos) {
  const [resultado] = await pool.execute(
    `INSERT INTO incidentes
       (titulo, descripcion, categoria_stride, lenguaje, entradas_validacion, salida_esperada,
        ruta_script_inicializacion, ruta_script_sanitizacion, ruta_script_estado_final,
        hash_scripts, publicado, creado_por)
     VALUES (?, ?, ?, 'python', ?, ?, ?, ?, ?, ?, 0, ?)`,
    [
      datos.titulo, datos.descripcion, datos.categoria,
      JSON.stringify(datos.entradas), JSON.stringify(datos.salidas),
      datos.rutas.inicializacion, datos.rutas.sanitizacion, datos.rutas.estadoFinal,
      datos.hashScripts, datos.creadoPor,
    ],
  );
  return resultado.insertId;
}

async function actualizar(id, datos) {
  const asignaciones = [
    'titulo = ?', 'descripcion = ?', 'categoria_stride = ?', 'entradas_validacion = ?', 'salida_esperada = ?',
  ];
  const valores = [
    datos.titulo, datos.descripcion, datos.categoria,
    JSON.stringify(datos.entradas), JSON.stringify(datos.salidas),
  ];
  for (const [clave, columna] of Object.entries(COLUMNAS_SCRIPT)) {
    if (datos.rutas[clave]) {
      asignaciones.push(`${columna} = ?`);
      valores.push(datos.rutas[clave]);
    }
  }
  asignaciones.push('hash_scripts = ?');
  valores.push(datos.hashScripts, id);
  await pool.execute(`UPDATE incidentes SET ${asignaciones.join(', ')} WHERE id = ?`, valores);
}

async function cambiarPublicacion(id, publicado) {
  const [resultado] = await pool.execute('UPDATE incidentes SET publicado = ? WHERE id = ?', [publicado ? 1 : 0, id]);
  return resultado.affectedRows === 1;
}

function deserializar(fila) {
  if (!fila) return null;
  const leer = (texto) => {
    try {
      const valor = JSON.parse(texto || '[]');
      return Array.isArray(valor) ? valor.map(String) : [];
    } catch {
      return [];
    }
  };
  return { ...fila, entradas: leer(fila.entradas_validacion), salidas: leer(fila.salida_esperada) };
}

// Vista completa: solo para el Auditor y para el motor
async function buscarPorId(id) {
  const [filas] = await pool.execute(
    `SELECT i.*, u.nombre AS autor
       FROM incidentes i JOIN usuarios u ON u.id = i.creado_por
      WHERE i.id = ?`,
    [id],
  );
  return deserializar(filas[0]);
}

async function listarTodos() {
  const [filas] = await pool.query(
    `SELECT i.id, i.titulo, i.categoria_stride, i.publicado, i.creado_en,
            COUNT(e.id) AS envios,
            SUM(r.veredicto = 'aprobada') AS aprobadas
       FROM incidentes i
       LEFT JOIN envios e ON e.incidente_id = i.id
       LEFT JOIN resultados r ON r.envio_id = e.id
      GROUP BY i.id
      ORDER BY i.id DESC`,
  );
  return filas;
}

async function listarPublicados() {
  const [filas] = await pool.query(
    `SELECT ${COLUMNAS_PUBLICAS} FROM incidentes i WHERE i.publicado = 1 ORDER BY i.id DESC`,
  );
  return filas;
}

async function buscarPublicado(id) {
  const [filas] = await pool.execute(
    `SELECT ${COLUMNAS_PUBLICAS} FROM incidentes i WHERE i.id = ? AND i.publicado = 1`,
    [id],
  );
  return filas[0] || null;
}

async function listarParaFiltro() {
  const [filas] = await pool.query('SELECT id, titulo FROM incidentes ORDER BY titulo');
  return filas;
}

module.exports = {
  crear,
  actualizar,
  cambiarPublicacion,
  buscarPorId,
  listarTodos,
  listarPublicados,
  buscarPublicado,
  listarParaFiltro,
};
