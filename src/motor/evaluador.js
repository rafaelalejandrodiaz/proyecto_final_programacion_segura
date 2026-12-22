'use strict';
// Procesos 1.6.4 (preparar prueba) y 1.6.5 (ejecutar y evaluar) del DFD.
// Regla obligatoria (RS-02): cualquier error, excepción no controlada o tiempo vencido = Auditoría Fallida.
//
// Pasos, cada uno en un contenedor efímero distinto:
//   1. Integridad: SHA-256 del envío y de los scripts del caso (contra lo guardado al subirlos).
//   2. Inicialización: el script del Auditor prepara el escenario en /tmp/trabajo.
//   3. Solución: el script del analista corre una vez por entrada; su salida se compara con la esperada.
//   4. Sanitización: el script del Auditor recibe {entradas, salidas, codigo_solucion} por stdin; 0 = pasa.
//   5. Estado final: el script del Auditor revisa /tmp/trabajo tras la solución; 0 = pasa.
// Los scripts del Auditor nunca comparten contenedor con el código del analista, así que este no
// puede leerlos ni modificarlos.
const archivos = require('../lib/archivos');
const sandbox = require('./sandbox');

const PASOS = {
  integridad: 'Integridad (SHA-256) del envío y del caso',
  inicializacion: 'Preparación del escenario (script de inicialización)',
  solucion: 'Ejecución de la solución con las entradas de validación',
  sanitizacion: 'Verificación de sanitización',
  estadoFinal: 'Verificación del estado final',
};

const normalizar = (texto) => String(texto).replace(/\r\n/g, '\n').replace(/\s+$/u, '');

// Fallo a nivel de contenedor o de arnés (antes de mirar cada ejecución)
function falloContenedor(resultado) {
  switch (resultado.tipo) {
    case 'ok':
      break;
    case 'tiempo':
      return 'se agotó el tiempo límite del contenedor';
    case 'salida_excesiva':
      return 'el contenedor produjo demasiada salida';
    case 'contenedor':
      return resultado.codigoContenedor === 137
        ? 'el contenedor fue detenido por exceder la memoria o los procesos permitidos'
        : `el contenedor terminó de forma anormal (código ${resultado.codigoContenedor})`;
    default:
      return 'el entorno de pruebas devolvió una respuesta inválida';
  }
  const { error } = resultado.respuesta;
  if (error === 'estado_muy_grande') return 'los archivos de trabajo pasaron de 1 MB';
  if (error) return 'error del entorno de pruebas';
  if (resultado.respuesta.ejecuciones.length === 0) return 'no hubo ejecución';
  return null;
}

function falloEjecucion(ejecucion) {
  if (ejecucion.vencido) return `tiempo límite excedido en la ejecución ${ejecucion.numero}`;
  if (ejecucion.codigoSalida !== 0) {
    return `excepción no controlada o error en la ejecución ${ejecucion.numero} (código de salida ${ejecucion.codigoSalida})`;
  }
  return null;
}

// Para los scripts del Auditor: una sola ejecución; devuelve { error, detalle } con su salida (solo la ve el Auditor)
function revisarScriptDelCaso(resultado) {
  const general = falloContenedor(resultado);
  if (general) return { error: general, detalle: { ms: resultado.ms } };
  const [ejecucion] = resultado.respuesta.ejecuciones;
  const detalle = {
    ms: resultado.ms,
    codigoSalida: ejecucion.codigoSalida,
    salida: ejecucion.salida,
    errores: ejecucion.errores,
  };
  return { error: falloEjecucion(ejecucion), detalle };
}

async function evaluar(envio, incidente) {
  const inicio = Date.now();
  const reporte = { pasos: [], ejecuciones: [] };
  let erroresSolucion = '';
  let codigoSalidaSolucion = null;

  const terminar = (veredicto, motivo) => ({
    veredicto,
    motivo,
    reporte,
    errores: erroresSolucion || null,
    codigoSalida: codigoSalidaSolucion,
    duracionMs: Date.now() - inicio,
    hashEvaluado: envio.hash_sha256,
  });
  const aprobarPaso = (clave, detalle, extra = {}) => {
    reporte.pasos.push({ clave, nombre: PASOS[clave], ok: true, detalle, ...extra });
  };
  const fallar = (clave, detalle, extra = {}) => {
    reporte.pasos.push({ clave, nombre: PASOS[clave], ok: false, detalle, ...extra });
    return terminar('fallida', `${PASOS[clave]}: ${detalle}`);
  };

  // ---- 1.6.4 Preparar prueba: verificar hash antes de ejecutar (RS-09) ----
  if (!incidente) return fallar('integridad', 'el incidente ya no existe');
  let solucion;
  let scriptsCaso;
  try {
    solucion = await archivos.leerScript(envio.ruta_archivo);
    scriptsCaso = await Promise.all([
      incidente.ruta_script_inicializacion,
      incidente.ruta_script_sanitizacion,
      incidente.ruta_script_estado_final,
    ].map((ruta) => archivos.leerScript(ruta)));
  } catch {
    return fallar('integridad', 'no se pudo leer un archivo guardado');
  }
  if (archivos.sha256(solucion) !== envio.hash_sha256) {
    return fallar('integridad', 'el archivo del envío cambió después de subirse (el hash no coincide)');
  }
  if (archivos.hashScripts(scriptsCaso) !== incidente.hash_scripts) {
    return fallar('integridad', 'los scripts del caso cambiaron (el hash no coincide)');
  }
  const { entradas, salidas: esperadas } = incidente;
  if (entradas.length === 0 || entradas.length !== esperadas.length) {
    return fallar('integridad', 'el caso no tiene entradas y salidas válidas');
  }
  aprobarPaso('integridad', 'SHA-256 verificado');

  const [codigoInicializacion, codigoSanitizacion, codigoEstadoFinal] = scriptsCaso.map((b) => b.toString('utf8'));
  const codigoSolucion = solucion.toString('utf8');

  // ---- 1.6.5 Ejecutar y evaluar ----
  // Paso: inicialización del escenario
  const inicializacion = await sandbox.ejecutar({ codigo: codigoInicializacion });
  const revisionInicio = revisarScriptDelCaso(inicializacion);
  if (revisionInicio.error) return fallar('inicializacion', revisionInicio.error, revisionInicio.detalle);
  aprobarPaso('inicializacion', 'escenario preparado', revisionInicio.detalle);

  // Paso: la solución del analista, una ejecución por entrada
  const ejecucion = await sandbox.ejecutar({
    codigo: codigoSolucion,
    estado: inicializacion.respuesta.estado,
    entradas,
  });
  const falloGeneral = falloContenedor(ejecucion);
  const corridas = ejecucion.tipo === 'ok' ? ejecucion.respuesta.ejecuciones : [];
  reporte.ejecuciones = corridas.map((corrida, i) => ({
    numero: corrida.numero,
    entrada: entradas[i],
    esperada: esperadas[i],
    salida: corrida.salida,
    coincide: !corrida.vencido && corrida.codigoSalida === 0 && normalizar(corrida.salida) === normalizar(esperadas[i]),
    codigoSalida: corrida.codigoSalida,
    vencido: corrida.vencido,
    errores: corrida.errores,
    ms: corrida.ms,
  }));
  erroresSolucion = corridas.map((c) => c.errores).filter(Boolean).join('\n');
  codigoSalidaSolucion = corridas.length ? corridas[corridas.length - 1].codigoSalida : null;
  if (falloGeneral) return fallar('solucion', falloGeneral, { ms: ejecucion.ms });
  // Se revisan en orden: el primer problema (error, tiempo o salida distinta) decide el motivo
  for (const [i, corrida] of corridas.entries()) {
    const error = falloEjecucion(corrida);
    if (error) return fallar('solucion', error, { ms: ejecucion.ms });
    if (!reporte.ejecuciones[i].coincide) {
      return fallar('solucion', `la salida no coincide con la esperada en la ejecución ${corrida.numero}`, { ms: ejecucion.ms });
    }
  }
  if (corridas.length !== entradas.length) return fallar('solucion', 'no se ejecutaron todas las entradas');
  aprobarPaso('solucion', `${corridas.length} de ${entradas.length} salidas coinciden`, { ms: ejecucion.ms });

  // Datos que reciben los scripts de verificación del Auditor por stdin
  const datosVerificacion = JSON.stringify({
    entradas,
    salidas: corridas.map((c) => c.salida),
    codigo_solucion: codigoSolucion,
  });

  // Paso: verificación de sanitización (contenedor limpio, sin el código del analista corriendo)
  const sanitizacion = await sandbox.ejecutar({ codigo: codigoSanitizacion, entradas: [datosVerificacion] });
  const revisionSanitizacion = revisarScriptDelCaso(sanitizacion);
  if (revisionSanitizacion.error) {
    return fallar('sanitizacion', 'el script de verificación del caso rechazó la solución', revisionSanitizacion.detalle);
  }
  aprobarPaso('sanitizacion', 'la verificación de sanitización pasó', revisionSanitizacion.detalle);

  // Paso: verificación del estado final, sobre los archivos que dejó la solución
  const estadoFinal = await sandbox.ejecutar({
    codigo: codigoEstadoFinal,
    estado: ejecucion.respuesta.estado,
    entradas: [datosVerificacion],
  });
  const revisionEstado = revisarScriptDelCaso(estadoFinal);
  if (revisionEstado.error) {
    return fallar('estadoFinal', 'el script de verificación del caso rechazó el estado final', revisionEstado.detalle);
  }
  aprobarPaso('estadoFinal', 'el estado final es el esperado', revisionEstado.detalle);

  return terminar('aprobada', 'Auditoría Aprobada: la solución pasó todas las verificaciones');
}

module.exports = { evaluar };
