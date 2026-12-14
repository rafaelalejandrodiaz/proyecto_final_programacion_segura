#!/bin/bash
# Crea el usuario de base de datos de la aplicación con permisos mínimos.
# La imagen oficial de MySQL ejecuta este archivo solo la primera vez que se crea el volumen.
# Nunca se le da DROP, ALTER ni GRANT, y en la bitácora no puede editar ni borrar.
# Nota: el entrypoint de MySQL carga este archivo con "source"; no le des permiso de ejecución
# y no uses "set -u" aquí, porque cambiaría las opciones del propio entrypoint.

: "${APP_DB_USER:?Falta APP_DB_USER}"
: "${APP_DB_PASSWORD:?Falta APP_DB_PASSWORD}"
: "${MYSQL_DATABASE:?Falta MYSQL_DATABASE}"

# El nombre del usuario y de la base solo pueden tener letras, números y guion bajo
[[ "$APP_DB_USER" =~ ^[A-Za-z0-9_]+$ ]] || { echo "APP_DB_USER inválido" >&2; exit 1; }
[[ "$MYSQL_DATABASE" =~ ^[A-Za-z0-9_]+$ ]] || { echo "MYSQL_DATABASE inválido" >&2; exit 1; }

# Escapa comillas simples para que la contraseña no rompa la sentencia SQL
APP_PASS_SQL="${APP_DB_PASSWORD//\'/\'\'}"
DB="\`${MYSQL_DATABASE}\`"

# docker_process_sql la define el entrypoint oficial; si no existe, usa el cliente con root
if ! declare -F docker_process_sql > /dev/null; then
  docker_process_sql() { mysql -uroot -p"${MYSQL_ROOT_PASSWORD}" "$@"; }
fi

docker_process_sql --database=mysql <<SQL
CREATE USER IF NOT EXISTS '${APP_DB_USER}'@'%' IDENTIFIED BY '${APP_PASS_SQL}';
GRANT SELECT, INSERT, UPDATE ON ${DB}.usuarios   TO '${APP_DB_USER}'@'%';
GRANT SELECT, INSERT, UPDATE ON ${DB}.incidentes TO '${APP_DB_USER}'@'%';
GRANT SELECT, INSERT, UPDATE ON ${DB}.envios     TO '${APP_DB_USER}'@'%';
GRANT SELECT, INSERT, UPDATE ON ${DB}.resultados TO '${APP_DB_USER}'@'%';
GRANT SELECT, INSERT ON ${DB}.bitacora TO '${APP_DB_USER}'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON ${DB}.sesiones TO '${APP_DB_USER}'@'%';
FLUSH PRIVILEGES;
SQL
