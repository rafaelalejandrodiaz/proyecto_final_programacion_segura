'use strict';
// Servidor de pruebas (4.0 del DFD): cada paso de una auditoría corre en un contenedor Docker efímero.
// - El motor llama al cliente de Docker con spawn/execFile y una LISTA de argumentos: nunca arma una
//   línea de shell, así que ningún texto del analista puede inyectar comandos (E de STRIDE).
// - El código del analista viaja por stdin y solo existe dentro del contenedor; no se monta ningún
//   volumen ni se pasa ninguna variable de entorno de la aplicación (I de STRIDE).
// - Contenedor sin red, sin root, sin capabilities, de solo lectura, con límites de CPU, memoria,
//   procesos y tiempo (RS-03, RS-04). Al terminar se destruye (--rm).
const { spawn, execFile } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const config = require('../config/env');

const ARNES = fs.readFileSync(path.join(__dirname, 'arnes.py'), 'utf8');
const MAX_RESPUESTA = 4 * 1024 * 1024;
const MAX_TEXTO = 17 * 1024;
const ETIQUETA = 'stride.sandbox=1';

// Problema de la plataforma (Docker caído, imagen ausente): el envío vuelve a la cola, no se califica
class ErrorInfraestructura extends Error {}

function argumentosRun(nombre) {
  return [
    'run', '--rm', '-i',
    '--name', nombre,
    '--label', ETIQUETA,
    '--pull', 'never',
    '--network', 'none',
    '--read-only',
    '--tmpfs', '/tmp:rw,nosuid,nodev,noexec,size=32m,mode=1777',
    '--user', '65534:65534',
    '--cap-drop', 'ALL',
    '--security-opt', 'no-new-privileges',
    '--pids-limit', '64',
    '--memory', '128m',
    '--memory-swap', '128m',
    '--cpus', '0.5',
    '--ulimit', 'nofile=64:64',
    '--ipc', 'none',
    '--log-driver', 'none',
    '--workdir', '/tmp',
    config.motor.imagenSandbox,
    'python3', '-I', '-S', '-c', ARNES,
  ];
}

function docker(argumentos, tiempoMs = 15000) {
  return new Promise((resolve) => {
    execFile(config.motor.dockerBin, argumentos, { timeout: tiempoMs, maxBuffer: 1024 * 1024 }, (error, stdout, stderr) => {
      resolve({ error, stdout: String(stdout || ''), stderr: String(stderr || '') });
    });
  });
}

function destruir(nombre) {
  return docker(['rm', '-f', nombre]);
}

const texto = (valor) => (typeof valor === 'string' ? valor.slice(0, MAX_TEXTO) : '');

// La respuesta del contenedor es dato NO confiable: se valida campo por campo
function normalizar(respuesta) {
  if (!respuesta || typeof respuesta !== 'object' || Array.isArray(respuesta)) return null;
  const ejecuciones = Array.isArray(respuesta.ejecuciones) ? respuesta.ejecuciones.slice(0, 50) : [];
  return {
    error: typeof respuesta.error === 'string' ? respuesta.error.slice(0, 50) : null,
    estado: typeof respuesta.estado === 'string' && respuesta.estado.length <= 1.5 * 1024 * 1024
      && /^[A-Za-z0-9+/]*={0,2}$/.test(respuesta.estado) ? respuesta.estado : null,
    ejecuciones: ejecuciones.map((e, indice) => ({
      numero: indice + 1,
      codigoSalida: Number.isInteger(e && e.codigo_salida) ? e.codigo_salida : null,
      vencido: Boolean(e && e.vencido),
      salida: texto(e && e.salida),
      salidaRecortada: Boolean(e && e.salida_recortada),
      errores: texto(e && e.errores),
      ms: Number.isInteger(e && e.ms) ? e.ms : null,
    })),
  };
}

// Ejecuta `codigo` una vez por entrada, partiendo del `estado` (tar.gz en base64) del paso anterior.
// Resuelve con { tipo: 'ok' | 'tiempo' | 'salida_excesiva' | 'contenedor' | 'respuesta_invalida', ... }
function ejecutar({ codigo, estado = null, entradas = [''], segundos = config.motor.segundosPorEjecucion }) {
  const nombre = `stride-sandbox-${crypto.randomUUID()}`;
  const limiteMs = (segundos * entradas.length + 20) * 1000;

  return new Promise((resolve, reject) => {
    const inicio = Date.now();
    const hijo = spawn(config.motor.dockerBin, argumentosRun(nombre), { stdio: ['pipe', 'pipe', 'pipe'] });
    const partes = [];
    let tamano = 0;
    let erroresDocker = '';
    let corte = null;

    const cortar = (motivo) => {
      if (corte) return;
      corte = motivo;
      destruir(nombre);
      hijo.kill('SIGKILL');
    };
    const temporizador = setTimeout(() => cortar('tiempo'), limiteMs);

    hijo.stdout.on('data', (datos) => {
      tamano += datos.length;
      if (tamano > MAX_RESPUESTA) return cortar('salida_excesiva');
      return partes.push(datos);
    });
    hijo.stderr.on('data', (datos) => {
      if (erroresDocker.length < 2000) erroresDocker += datos.toString('utf8');
    });
    hijo.on('error', (error) => {
      clearTimeout(temporizador);
      reject(new ErrorInfraestructura(`No se pudo ejecutar el cliente de Docker (${error.code || error.message})`));
    });
    hijo.on('close', (codigoSalida) => {
      clearTimeout(temporizador);
      const ms = Date.now() - inicio;
      if (corte) return resolve({ tipo: corte, ms });
      // 125: error del daemon (imagen ausente, opción inválida); 126/127: no se pudo invocar python3
      if ([125, 126, 127].includes(codigoSalida)) {
        return reject(new ErrorInfraestructura(`docker run terminó con ${codigoSalida}: ${erroresDocker.trim().slice(0, 300)}`));
      }
      // Docker Desktop apagado o reiniciándose: el cliente sale con 1 sin que el contenedor exista.
      // Es falla de la plataforma, no del analista.
      if (partes.length === 0 && /Cannot connect to the Docker daemon|failed to connect to the docker API|error during connect|daemon is (not )?running/i.test(erroresDocker)) {
        return reject(new ErrorInfraestructura(`Docker no responde: ${erroresDocker.trim().slice(0, 300)}`));
      }
      // 137 = el kernel lo mató (memoria) u otro cierre anormal del contenedor
      if (codigoSalida !== 0) return resolve({ tipo: 'contenedor', codigoContenedor: codigoSalida, ms });
      let respuesta;
      try {
        respuesta = normalizar(JSON.parse(Buffer.concat(partes).toString('utf8')));
      } catch {
        respuesta = null;
      }
      if (!respuesta) return resolve({ tipo: 'respuesta_invalida', ms });
      return resolve({ tipo: 'ok', respuesta, ms });
    });

    hijo.stdin.on('error', () => {}); // si el contenedor se cierra antes de leer todo (EPIPE)
    hijo.stdin.end(JSON.stringify({ codigo, estado, entradas, segundos }));
  });
}

// Al arrancar: borra contenedores de prueba que hayan quedado de un reinicio
async function limpiarHuerfanos() {
  const { stdout } = await docker(['ps', '-aq', '--filter', `label=${ETIQUETA}`]);
  const ids = stdout.split(/\s+/).filter((id) => /^[0-9a-f]{12,64}$/.test(id));
  for (const id of ids) await destruir(id);
  return ids.length;
}

async function verificarDocker() {
  const version = await docker(['version', '--format', '{{.Server.Version}}']);
  if (version.error) throw new ErrorInfraestructura(`Docker no responde: ${version.stderr.trim().slice(0, 200)}`);
  const imagen = await docker(['image', 'inspect', '--format', '{{.Id}}', config.motor.imagenSandbox]);
  return { version: version.stdout.trim(), imagenDisponible: !imagen.error };
}

module.exports = { ejecutar, limpiarHuerfanos, verificarDocker, ErrorInfraestructura };
