'use strict';
// Convierte el reporte guardado por el motor (JSON en resultados.salida) en lo que puede ver cada rol.
// El analista NO ve las entradas de validación, la salida esperada ni la salida de los scripts del
// Auditor (las trazas de Python mostrarían su código): solo su propia salida y si coincidió.

function leer(reporteJson) {
  if (!reporteJson) return null;
  try {
    const reporte = JSON.parse(reporteJson);
    return {
      pasos: Array.isArray(reporte.pasos) ? reporte.pasos : [],
      ejecuciones: Array.isArray(reporte.ejecuciones) ? reporte.ejecuciones : [],
    };
  } catch {
    return null;
  }
}

function vistaParaAuditor(reporteJson) {
  return leer(reporteJson);
}

function vistaParaAnalista(reporteJson) {
  const reporte = leer(reporteJson);
  if (!reporte) return null;
  return {
    pasos: reporte.pasos.map((paso) => ({ nombre: paso.nombre, ok: paso.ok, detalle: paso.detalle })),
    ejecuciones: reporte.ejecuciones.map((ejecucion) => ({
      numero: ejecucion.numero,
      salida: ejecucion.salida,
      coincide: ejecucion.coincide,
      codigoSalida: ejecucion.codigoSalida,
      vencido: ejecucion.vencido,
      errores: ejecucion.errores,
    })),
  };
}

// Neutraliza inyección de fórmulas al abrir el CSV en Excel (=, +, -, @, tab, retorno)
function celdaCsv(valor) {
  let texto = valor === null || valor === undefined ? '' : String(valor);
  if (/^[=+\-@\t\r]/.test(texto)) texto = `'${texto}`;
  return `"${texto.replace(/"/g, '""')}"`;
}

module.exports = { vistaParaAuditor, vistaParaAnalista, celdaCsv };
