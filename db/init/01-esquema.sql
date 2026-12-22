-- Esquema de la Plataforma de Auditoría STRIDE
-- Se ejecuta solo la primera vez que se crea el volumen de MySQL.
-- Los números entre paréntesis son los almacenes del DFD.

SET NAMES utf8mb4;

-- (1.2) Usuarios: contraseñas solo como hash bcrypt
CREATE TABLE IF NOT EXISTS usuarios (
  id                INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nombre            VARCHAR(100) NOT NULL,
  correo            VARCHAR(255) NOT NULL,
  hash_contrasena   CHAR(60)     NOT NULL,
  rol               ENUM('analista', 'auditor') NOT NULL,
  activo            TINYINT(1)   NOT NULL DEFAULT 1,
  intentos_fallidos TINYINT UNSIGNED NOT NULL DEFAULT 0,
  bloqueado_hasta   DATETIME     NULL,
  creado_en         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_usuarios_correo UNIQUE (correo)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- (1.4) Incidentes STRIDE que publica el Auditor Líder
CREATE TABLE IF NOT EXISTS incidentes (
  id                     INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  titulo                 VARCHAR(150) NOT NULL,
  descripcion            TEXT         NOT NULL,
  categoria_stride       ENUM('S', 'T', 'R', 'I', 'D', 'E') NOT NULL,
  lenguaje               VARCHAR(20)  NOT NULL DEFAULT 'python',
  entradas_validacion    TEXT         NULL,
  salida_esperada        TEXT         NULL,
  ruta_script_inicializacion VARCHAR(255) NULL,
  ruta_script_sanitizacion   VARCHAR(255) NULL,
  ruta_script_estado_final   VARCHAR(255) NULL,
  hash_scripts           CHAR(64)     NULL,
  publicado              TINYINT(1)   NOT NULL DEFAULT 0,
  creado_por             INT UNSIGNED NOT NULL,
  creado_en              TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_incidentes_usuario FOREIGN KEY (creado_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- (1.7) Envíos de los analistas y (1.6.3) cola de trabajos: estado = 'pendiente'
CREATE TABLE IF NOT EXISTS envios (
  id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  uuid             CHAR(36)     NOT NULL,
  incidente_id     INT UNSIGNED NOT NULL,
  analista_id      INT UNSIGNED NOT NULL,
  nombre_original  VARCHAR(255) NOT NULL,
  ruta_archivo     VARCHAR(255) NOT NULL,
  hash_sha256      CHAR(64)     NOT NULL,
  estado           ENUM('pendiente', 'ejecutando', 'terminado') NOT NULL DEFAULT 'pendiente',
  creado_en        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_envios_uuid UNIQUE (uuid),
  CONSTRAINT fk_envios_incidente FOREIGN KEY (incidente_id) REFERENCES incidentes (id),
  CONSTRAINT fk_envios_analista FOREIGN KEY (analista_id) REFERENCES usuarios (id),
  INDEX idx_envios_estado (estado, creado_en)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- (1.8) Resultados de auditoría: un veredicto por envío, con el hash del archivo evaluado
CREATE TABLE IF NOT EXISTS resultados (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  envio_id       INT UNSIGNED NOT NULL,
  veredicto      ENUM('aprobada', 'fallida') NOT NULL,
  motivo         VARCHAR(255) NOT NULL,
  salida         MEDIUMTEXT   NULL,
  errores        MEDIUMTEXT   NULL,
  codigo_salida  INT          NULL,
  duracion_ms    INT UNSIGNED NULL,
  hash_evaluado  CHAR(64)     NOT NULL,
  creado_en      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_resultados_envio UNIQUE (envio_id),
  CONSTRAINT fk_resultados_envio FOREIGN KEY (envio_id) REFERENCES envios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Bitácora de eventos: la aplicación solo puede insertar y leer (ver 02-usuario-app.sh)
CREATE TABLE IF NOT EXISTS bitacora (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  usuario_id  INT UNSIGNED NULL,
  accion      VARCHAR(50)  NOT NULL,
  detalle     VARCHAR(255) NULL,
  ip          VARCHAR(45)  NULL,
  creado_en   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_bitacora_fecha (creado_en),
  INDEX idx_bitacora_usuario (usuario_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Sesiones de express-session (express-mysql-session)
CREATE TABLE IF NOT EXISTS sesiones (
  session_id  VARCHAR(128) COLLATE utf8mb4_bin NOT NULL,
  expires     INT UNSIGNED NOT NULL,
  data        MEDIUMTEXT COLLATE utf8mb4_bin,
  PRIMARY KEY (session_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
