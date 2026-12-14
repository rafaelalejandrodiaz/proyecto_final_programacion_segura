# Plataforma de Auditoría Empresarial y Validación de Reglas STRIDE

Proyecto final de Programación Segura · Universidad Veracruzana, FEI.

Los analistas envían scripts de mitigación y la plataforma los prueba en un contenedor aislado, contra casos STRIDE que publica el Auditor Líder.

**Stack:** Node.js 22 y Express (MVC) · vistas EJS con Bootstrap · MySQL 8.4 · bcrypt · Docker Compose sobre Ubuntu Server.

## Estado actual

| Módulo (proceso del DFD) | Estado | Rama |
| --- | --- | --- |
| Autenticación e identidad (1.1) | Listo: inicio y cierre de sesión, roles, bloqueo por intentos, bitácora | `feature/autenticacion` |
| Gestión de incidentes STRIDE (1.3) | Pendiente; tabla `incidentes` ya creada | `feature/gestion-incidentes` |
| Portal del analista (1.5 y 1.6.1) | Pendiente; tabla `envios` ya creada | `feature/portal-analista` |
| Motor de auditoría (1.6.2 a 1.6.6) | Pendiente; tabla `resultados` ya creada | `feature/motor-auditoria` y `feature/sandbox-ejecucion` |
| Consola de supervisión (1.9) | Pendiente | `feature/consola-supervision` |

Los scripts de los analistas serán en **Python** por defecto (columna `incidentes.lenguaje`); se puede agregar Bash después.

## Arrancar en Ubuntu Server

Requisitos: Docker Engine y el plugin de Docker Compose.

```bash
git clone <url-del-repo> plataforma-auditoria-stride
cd plataforma-auditoria-stride

cp .env.example .env
nano .env        # cambia TODAS las contraseñas y el SESSION_SECRET

docker compose up -d --build
docker compose ps     # db debe verse "healthy" y app "running"
```

Crear los primeros usuarios (la contraseña se pide sin mostrarse; mínimo 12 caracteres):

```bash
docker compose exec app node scripts/crear-usuario.js --nombre "Raúl Auditor" --correo raul@uv.mx --rol auditor
docker compose exec app node scripts/crear-usuario.js --nombre "Ana Analista" --correo ana@uv.mx --rol analista
```

Abrir `http://<IP-del-servidor>:3000`.

Comandos útiles:

```bash
docker compose logs -f app      # ver el log de la aplicación
docker compose down             # detener (los datos se conservan)
docker compose down -v          # detener y BORRAR la base de datos y los envíos
```

> El esquema de la base (`db/init/`) solo se carga la primera vez que se crea el volumen. Si cambian el esquema, hay que recrearlo con `docker compose down -v` o aplicar el cambio a mano.

## Estructura

```
├── docker-compose.yml       # servicios db (MySQL) y app; el motor se agrega después
├── Dockerfile               # imagen de la app, corre como usuario sin privilegios
├── .env.example             # plantilla de configuración (.env nunca se sube)
├── db/init/
│   ├── 01-esquema.sql       # tablas: usuarios, incidentes, envios, resultados, bitacora, sesiones
│   └── 02-usuario-app.sh    # usuario de BD de la app con permisos mínimos
├── scripts/crear-usuario.js # alta de usuarios con hash bcrypt
└── src/
    ├── app.js               # Express: cabeceras, sesión, CSRF, rutas, errores
    ├── server.js            # arranque y cierre ordenado
    ├── config/              # variables de entorno, pool de MySQL, sesión
    ├── middleware/          # auth (roles), csrf, errores
    ├── models/              # consultas preparadas a MySQL (M)
    ├── controllers/         # lógica de cada pantalla (C)
    ├── routes/              # rutas por rol
    ├── views/               # plantillas EJS (V)
    └── public/css/          # estilos propios
```

## Controles de seguridad ya implementados

| Control | Dónde | Requisito / STRIDE |
| --- | --- | --- |
| Contraseñas con hash bcrypt (costo 12) | `scripts/crear-usuario.js`, `authController.js` | RS-05 · S |
| Bloqueo de la cuenta tras 5 intentos fallidos (15 min) | `usuarioModel.js` | RS-05 · S, D |
| Límite de 20 intentos de inicio de sesión por IP cada 15 min | `authRoutes.js` | RS-05 · S, D |
| Mismo mensaje y mismo tiempo de respuesta si el correo no existe | `authController.js` | I |
| Sesión regenerada al iniciar sesión; cookie `sid` HttpOnly, SameSite=Strict, Secure con HTTPS; vence por inactividad | `config/sesion.js` | RS-06 · S |
| Token CSRF en todos los formularios | `middleware/csrf.js` | RS-06 · T |
| Rol verificado en el servidor en cada ruta | `middleware/auth.js` | RS-07 · E |
| Consultas preparadas (`?`), sin concatenar texto del usuario | `models/` | T |
| Salida escapada en EJS (`<%= %>`) y CSP sin scripts en línea ni CDNs (Helmet) | `views/`, `app.js` | I, T |
| Errores genéricos al usuario; detalle solo en el log | `middleware/errores.js` | I |
| Bitácora de inicios de sesión, fallos, accesos denegados y cierres | `bitacoraModel.js` | RS-10 · R |
| Usuario de BD sin DROP/ALTER; en la bitácora solo INSERT y SELECT | `db/init/02-usuario-app.sh` | RS-10 · R, T, E |
| MySQL sin puerto expuesto; contenedor de la app de solo lectura, sin capabilities y sin root | `docker-compose.yml`, `Dockerfile` | E |
| Dependencias sin vulnerabilidades conocidas (`npm audit`) y ESLint con reglas contra `eval` | `package.json`, `eslint.config.js` | T, E |

## Cómo seguir

- **Subida de archivos:** las rutas con `multipart/form-data` (multer) se montan en `app.js` **antes** de `verificarCsrf` y llaman a `verificarCsrf` justo después de multer. Si se olvida, la petición se rechaza (falla segura).
- **Archivos de envíos:** se guardan en `UPLOAD_DIR` (`/srv/envios` en Docker), fuera de `src/public`, con nombre UUID y hash SHA-256.
- **Motor y sandbox:** nunca montar `/var/run/docker.sock` en el contenedor de la app web. El motor que lance contenedores debe ser un servicio aparte, con acceso limitado a la API de Docker.
- **HTTPS:** poner Nginx o Caddy delante de la app y cambiar en `.env` `HTTPS=true` y `TRUST_PROXY=true`.

```bash
npm run lint                   # ESLint
npm run auditar-dependencias   # npm audit de dependencias de producción
```
