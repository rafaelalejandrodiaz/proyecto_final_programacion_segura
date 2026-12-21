# Plataforma de Auditoría Empresarial y Validación de Reglas STRIDE

Proyecto final de Programación Segura · Universidad Veracruzana, FEI.

Los analistas envían scripts de mitigación en Python y la plataforma los prueba en contenedores aislados contra casos STRIDE que publica el Auditor Líder. Publicada en **https://auditoria.uv-ciberseguridad.org** (Cloudflare Tunnel + Cloudflare Access).

**Stack:** Node.js 22 y Express (MVC) · vistas EJS con Bootstrap · MySQL 8.4 · bcrypt · multer · Docker Compose.

## Módulos

| Módulo (proceso del DFD) | Qué hace |
| --- | --- |
| Autenticación e identidad (1.1) | Inicio y cierre de sesión, roles, bloqueo por intentos, sesión con vencimiento, bitácora |
| Gestión de incidentes STRIDE (1.3) | El Auditor crea casos con descripción, entradas de validación, salida esperada y tres scripts (inicialización, sanitización y estado final); los edita, publica o retira |
| Portal del analista (1.5, 1.6.1) | Catálogo de casos publicados, subida de la solución `.py`, estado y reporte de sus propios envíos |
| Motor de auditoría (1.6.2 a 1.6.6) | Cola en MySQL, verificación SHA-256, ejecución en contenedores efímeros con tiempo límite, veredicto **Auditoría Aprobada** o **Auditoría Fallida** |
| Consola de supervisión (1.9) | Resumen por analista, envíos con filtros por analista, incidente y veredicto, código fuente enviado, reporte completo, CSV y bitácora |

## Cómo evalúa el motor

Cada envío pasa por cinco pasos, y **cualquier error, excepción no controlada o tiempo vencido es Auditoría Fallida** (regla del proyecto):

1. **Integridad:** el SHA-256 del envío y de los scripts del caso debe coincidir con el guardado al subirlos.
2. **Inicialización:** el script del Auditor prepara el escenario en `/tmp/trabajo`.
3. **Solución:** el script del analista corre una vez por entrada (stdin → stdout, 5 s por entrada). Su salida se compara con la esperada.
4. **Sanitización:** el script del Auditor recibe por stdin `{"entradas", "salidas", "codigo_solucion"}` y sale con 0 si pasa.
5. **Estado final:** el script del Auditor revisa los archivos que dejó la solución y sale con 0 si son correctos.

Cada paso corre en **su propio contenedor efímero** (`--rm`), con:
- sin red: `--network none`;
- sin root: usuario 65534;
- sin capabilities: `--cap-drop ALL` y `no-new-privileges`;
- disco de solo lectura, con `/tmp` en memoria de 32 MB;
- límites de 128 MB de memoria, medio CPU, 64 procesos y 64 archivos abiertos.

El código viaja por stdin: no se monta ningún volumen ni se pasa ninguna variable de entorno de la aplicación. Los scripts del Auditor nunca comparten contenedor con el código del analista.

El motor es un servicio aparte. Es el **único** con acceso a Docker y llama al cliente de Docker con una lista de argumentos, nunca con una línea de shell. La app web no tiene Docker.

## Arrancar

Requisitos: Docker Desktop (Windows) o Docker Engine con el plugin de Compose (Linux).

```bash
cp .env.example .env      # cambia TODAS las contraseñas y el SESSION_SECRET
docker pull python:3.13-slim          # imagen del sandbox (el motor no la descarga solo)
docker compose up -d --build
docker compose ps                     # db "healthy", app y motor "running"
docker compose logs motor --tail=20   # debe decir "imagen python:3.13-slim: lista"
```

En Windows, con el túnel de Cloudflare: `powershell -ExecutionPolicy Bypass -File scripts\publicar.ps1` hace todo lo anterior y levanta el conector.

Crear usuarios (la contraseña se pide sin mostrarse; mínimo 12 caracteres):

```bash
docker compose exec app node scripts/crear-usuario.js --nombre "Raúl Auditor" --correo raul@uv.mx --rol auditor
docker compose exec app node scripts/crear-usuario.js --nombre "Ana Analista" --correo ana@uv.mx --rol analista
```

## Casos de prueba STRIDE

La carpeta `ejemplos/` tiene cuatro casos listos para cargar como Auditor Líder. Cada uno trae su script de inicialización, entradas de validación (`entradas.txt`), salida esperada (`salida_esperada.txt`), verificación de sanitización y verificación de estado final, además de soluciones de prueba que se aprueban y se rechazan:

| Caso | STRIDE | Carpeta |
| --- | --- | --- |
| Inyección SQL en la búsqueda de usuarios | T · Manipulación | `ejemplos/caso1_inyeccion_sql` |
| XSS almacenado en comentarios | I · Fuga de información | `ejemplos/caso2_xss_comentarios` |
| Control de acceso a expedientes | E · Elevación de privilegios | `ejemplos/caso3_control_acceso` |
| Tokens de sesión firmados | S · Suplantación | `ejemplos/caso4_tokens_firmados` |

`ejemplos/README.md` explica cada caso, el veredicto esperado de cada solución y un guion para la demo.

> El esquema de la base (`db/init/`) solo se carga la primera vez que se crea el volumen.

## Estructura

```
├── docker-compose.yml       # db (MySQL), app (web), motor (auditorías) y tunel (Cloudflare, perfil "publicar")
├── Dockerfile               # imágenes "app" (sin Docker, usuario node) y "motor" (con cliente de Docker)
├── db/init/                 # esquema y usuario de BD con permisos mínimos
├── ejemplos/                # casos de demo
├── scripts/                 # crear-usuario.js y publicar.ps1
└── src/
    ├── app.js, server.js
    ├── config/              # entorno, MySQL con TLS, sesiones
    ├── lib/                 # archivos (UUID + SHA-256), validación, reportes
    ├── middleware/          # auth (roles), csrf, subidas (multer), errores
    ├── models/              # consultas preparadas (M)
    ├── controllers/         # incidentes, analista, consola, auth (C)
    ├── routes/              # rutas por rol y rutas con archivos
    ├── views/               # plantillas EJS (V)
    └── motor/               # index (cola), evaluador, sandbox (docker run) y arnes.py
```

## Controles de seguridad

| Control | Dónde | Requisito / STRIDE |
| --- | --- | --- |
| Contraseñas con bcrypt; bloqueo tras 5 intentos; 20 intentos por IP cada 15 min; mismo mensaje y tiempo si el correo no existe | `authController.js`, `usuarioModel.js`, `authRoutes.js` | RS-05 · S, D, I |
| Sesión regenerada al entrar; cookie `sid` HttpOnly, SameSite=Strict y Secure; vence por inactividad | `config/sesion.js` | RS-06 · S |
| Token CSRF en todos los formularios, también en los de archivos (después de multer) | `middleware/csrf.js`, `routes/subidasRoutes.js` | RS-06 · T |
| Rol verificado en el servidor en cada ruta; cada consulta del analista filtra por su usuario; 404 sin revelar envíos ajenos (IDOR) y registro en bitácora | `middleware/auth.js`, `analistaController.js` | RS-07 · E, I |
| Solo `.py` hasta 64 KB, contenido UTF-8 verificado (rechaza ELF, EXE, ZIP y PDF renombrados), nombre UUID fuera de la carpeta pública, modo 0644 | `lib/archivos.js`, `middleware/subidas.js` | RS-08 · T, E |
| SHA-256 al guardar y verificación antes de ejecutar, también para los scripts del caso | `lib/archivos.js`, `motor/evaluador.js` | RS-09 · T |
| Contenedor efímero sin red, sin root, sin capabilities, de solo lectura y con límites; código por stdin | `motor/sandbox.js` | RS-01, RS-03, RS-04 · E, D, I |
| Error, excepción o tiempo vencido = Auditoría Fallida; una falla de Docker devuelve el envío a la cola | `motor/evaluador.js`, `motor/index.js` | RS-02 · D |
| El analista no ve entradas de validación, salida esperada ni salida de los scripts del Auditor | `models/incidenteModel.js`, `lib/reportes.js` | I |
| Límite de envíos por usuario (10 cada 10 min) y máximo 3 en cola por analista | `routes/subidasRoutes.js`, `analistaController.js` | D |
| Bitácora de sesiones, accesos denegados, cambios de casos, envíos, veredictos y consultas de código; la app solo puede insertar y leer | `bitacoraModel.js`, `02-usuario-app.sh` | RS-10 · R |
| CSV sin inyección de fórmulas | `lib/reportes.js` | T |
| Consultas preparadas; EJS escapa la salida; CSP sin scripts ni estilos en línea; errores genéricos | `models/`, `views/`, `app.js`, `errores.js` | T, I |
| MySQL sin puerto expuesto y con TLS; app y motor de solo lectura y sin capabilities; app solo en `127.0.0.1` | `docker-compose.yml`, `config/db.js` | E, I |
| Publicación sin abrir puertos (Cloudflare Tunnel) y acceso solo para correos autorizados (Cloudflare Access) | `docker-compose.yml` (servicio `tunel`) | S, D |

**Riesgo residual documentado:** el motor monta el socket de Docker, que equivale a privilegios altos en el equipo. Se mitiga así:
- el motor no expone puertos;
- solo lo usa con argumentos fijos;
- nunca ejecuta código del analista dentro de su propio contenedor;
- corre de solo lectura y sin capabilities;
- la app web no tiene ese acceso.

```bash
npm run lint                   # ESLint
npm run auditar-dependencias   # npm audit de dependencias de producción
```
