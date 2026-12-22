'use strict';
// Motor de auditoría (procesos 1.6.3 a 1.6.6 del DFD). Servicio aparte de la aplicación web:
// es el ÚNICO que habla con Docker, no expone puertos y nunca ejecuta código del analista por sí mismo.
//   1.6.3 toma el siguiente envío de la cola (estado 'pendiente') en orden de llegada
//   1.6.4 / 1.6.5 lo evalúa en contenedores efímeros (evaluador.js)
//   1.6.6 registra el veredicto en Resultados y en la bitácora
const config = require('../config/env');
const pool = require('../config/db');
const Envio = require('../models/envioModel');
const Incidente = require('../models/incidenteModel');
const Resultado = require('../models/resultadoModel');
const bitacora = require('../models/bitacoraModel');
const sandbox = require('./sandbox');
const { evaluar } = require('./evaluador');

let detener = false;
const esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function procesar(envio) {
  let veredicto;
  try {
    const incidente = await Incidente.buscarPorId(envio.incidente_id);
    veredicto = await evaluar(envio, incidente);
  } catch (error) {
    if (error instanceof sandbox.ErrorInfraestructura) {
      // Falla de la plataforma, no del analista: el envío vuelve a la cola
      console.error(`[motor] infraestructura: ${error.message}. El envío ${envio.uuid} vuelve a la cola.`);
      await Envio.devolverACola(envio.id);
      await esperar(15000);
      return;
    }
    // RS-02: cualquier excepción no controlada se califica como Auditoría Fallida
    console.error(`[motor] error al evaluar ${envio.uuid}:`, error);
    veredicto = {
      veredicto: 'fallida',
      motivo: 'Auditoría Fallida: error no controlado durante la evaluación',
      reporte: { pasos: [{ clave: 'motor', nombre: 'Motor de auditoría', ok: false, detalle: 'error no controlado' }], ejecuciones: [] },
      errores: null,
      codigoSalida: null,
      duracionMs: null,
      hashEvaluado: envio.hash_sha256,
    };
  }

  // 1.6.6 Registrar veredicto
  await Resultado.guardar(envio.id, veredicto);
  await Envio.marcarTerminado(envio.id);
  await bitacora.registrar({
    usuarioId: null,
    accion: veredicto.veredicto === 'aprobada' ? 'auditoria_aprobada' : 'auditoria_fallida',
    detalle: `envío ${envio.uuid}: ${veredicto.motivo}`,
  });
  console.log(`[motor] envío ${envio.uuid}: ${veredicto.veredicto} (${veredicto.duracionMs ?? '-'} ms)`);
}

async function trabajador(numero) {
  while (!detener) {
    let envio;
    try {
      envio = await Envio.tomarSiguiente();
    } catch (error) {
      console.error(`[motor:${numero}] no se pudo leer la cola:`, error.code || error.message);
      await esperar(5000);
      continue;
    }
    if (!envio) {
      await esperar(config.motor.intervaloMs);
      continue;
    }
    try {
      await procesar(envio);
    } catch (error) {
      console.error(`[motor:${numero}] no se pudo guardar el resultado de ${envio.uuid}:`, error.code || error.message);
      await Envio.devolverACola(envio.id).catch(() => {});
      await esperar(5000);
    }
  }
}

async function arrancar() {
  await pool.query('SELECT 1');
  try {
    const { version, imagenDisponible } = await sandbox.verificarDocker();
    console.log(`[motor] Docker ${version}; imagen ${config.motor.imagenSandbox}: ${imagenDisponible ? 'lista' : 'NO DISPONIBLE (haz docker pull)'}`);
  } catch (error) {
    console.error(`[motor] ${error.message}`);
  }
  const huerfanos = await sandbox.limpiarHuerfanos().catch(() => 0);
  const reiniciados = await Envio.reiniciarInterrumpidos();
  console.log(`[motor] listo; ${config.motor.concurrencia} trabajador(es); ${reiniciados} envío(s) devueltos a la cola; ${huerfanos} contenedor(es) huérfano(s) eliminados`);

  const trabajadores = Array.from({ length: config.motor.concurrencia }, (_, i) => trabajador(i + 1));
  const cerrar = async (senal) => {
    console.log(`[motor] ${senal} recibido, terminando...`);
    detener = true;
    await Promise.race([Promise.all(trabajadores), esperar(60000)]);
    await pool.end().catch(() => {});
    process.exit(0);
  };
  process.on('SIGTERM', () => cerrar('SIGTERM'));
  process.on('SIGINT', () => cerrar('SIGINT'));
}

arrancar().catch((error) => {
  console.error('[motor] no se pudo arrancar:', error.code || error.message);
  process.exit(1);
});
