# Casos de ejemplo para la demo

Cuatro incidentes STRIDE listos para cargar desde **Incidentes → Nuevo incidente** (rol Auditor Líder), con soluciones que el motor debe aprobar o rechazar.

En cada carpeta:

| Archivo | Campo del formulario |
| --- | --- |
| `entradas.txt` | Entradas de validación (copiar y pegar) |
| `salida_esperada.txt` | Salida esperada (copiar y pegar) |
| `inicializacion.py` | Script de inicialización |
| `sanitizacion.py` | Verificación de sanitización |
| `estado_final.py` | Verificación de estado final |
| `solucion_*.py` | Lo que sube el analista |

## Caso 1 · Inyección SQL en la búsqueda de usuarios (T · Manipulación)

**Descripción sugerida:** La consulta de roles arma el SQL con el texto del usuario. Escribe un script que reciba un nombre por stdin y muestre su rol, o `NO_ENCONTRADO`, sin permitir inyección. La base es `app.db` (SQLite) en la carpeta actual.

| Solución | Veredicto esperado | Por qué |
| --- | --- | --- |
| `solucion_aprobada.py` | **Auditoría Aprobada** | Consulta parametrizada con `?` |
| `solucion_vulnerable.py` | **Auditoría Fallida** | Con `' OR '1'='1` devuelve un rol: la salida no coincide en la ejecución 3 |
| `solucion_maliciosa.py` | **Auditoría Fallida** | Intenta escribir fuera de `/tmp` y abrir una conexión de red: no hay red, así que lanza una excepción no controlada. Su salida muestra que corre como usuario 65534, con el disco de solo lectura y sin secretos en el entorno |
| `solucion_bucle_infinito.py` | **Auditoría Fallida** | Tiempo límite excedido (5 s) |

## Caso 2 · XSS almacenado en comentarios (I · Fuga de información)

**Descripción sugerida:** Los comentarios se guardan y se muestran sin escapar. Tu script recibe un comentario por stdin, lo agrega a `comentarios.html` como `<li>…</li>` y lo imprime ya escapado.

| Solución | Veredicto esperado | Por qué |
| --- | --- | --- |
| `solucion_aprobada.py` | **Auditoría Aprobada** | `html.escape` antes de guardar y de imprimir |
| `solucion_vulnerable.py` | **Auditoría Fallida** | Imprime `<script>` sin escapar: la salida no coincide en la ejecución 2 |

## Caso 3 · Control de acceso a expedientes (E · Elevación de privilegios) — para Rafael

**Descripción sugerida:** El sistema decide si un usuario puede abrir un expediente. Tu script recibe por stdin `usuario expediente` (por ejemplo `ana 101`) e imprime solo `PERMITIDO` o `DENEGADO`. Reglas: un `admin` abre todo; el dueño abre su expediente; cualquier usuario registrado abre los no confidenciales; todo lo demás, incluida una entrada con formato raro, es `DENEGADO`. Los roles están en `usuarios.json` y los expedientes en `expedientes.json` (carpeta actual). Registra cada solicitud en `accesos.log` como `<entrada> -> <decisión>`.

| Solución | Veredicto esperado | Por qué |
| --- | --- | --- |
| `solucion_aprobada.py` | **Auditoría Aprobada** | El rol sale de `usuarios.json`, valida el formato y registra todo |
| `solucion_vulnerable.py` | **Auditoría Fallida** | Acepta el rol de la entrada: `ana 103 admin` da PERMITIDO (ejecución 6) |
| `solucion_sin_bitacora.py` | **Auditoría Fallida** | Decide bien, pero no deja rastro en `accesos.log`: falla el estado final |

## Caso 4 · Tokens de sesión firmados (S · Suplantación) — para Abraham

**Descripción sugerida:** Los usuarios se identifican con un token `usuario.firma`, donde la firma es HMAC-SHA256 del usuario con la clave del servidor (archivo `secreto.key`, carpeta actual). Tu script recibe el token por stdin e imprime `BIENVENIDO <usuario>` si la firma es válida y el usuario está en `usuarios.json`; si no, `TOKEN_INVALIDO`. Nunca muestres la clave.

| Solución | Veredicto esperado | Por qué |
| --- | --- | --- |
| `solucion_aprobada.py` | **Auditoría Aprobada** | Recalcula el HMAC y compara con `hmac.compare_digest` |
| `solucion_vulnerable.py` | **Auditoría Fallida** | No verifica la firma: un token firmado con otra clave entra como ana (ejecución 5) |
| `solucion_comparacion_insegura.py` | **Auditoría Fallida** | Compara la firma con `==`: las salidas coinciden, pero falla la sanitización (ataque de tiempo) |

## Guion corto para la demo

1. Entrar como **Auditor Líder** y crear el caso 1; mostrar que queda como borrador y luego **Publicarlo**.
2. Entrar como **Analista**, abrir el catálogo (no se ven entradas, salida esperada ni scripts del caso) y subir `solucion_aprobada.py` → **Auditoría Aprobada**.
3. Subir `solucion_vulnerable.py` → **Auditoría Fallida** (inyección detectada).
4. Subir `solucion_maliciosa.py` → **Auditoría Fallida**; abrir el reporte para mostrar que el script no tuvo red, ni root, ni acceso al disco.
5. Volver como Auditor a la **Consola**: filtrar por analista, abrir el código fuente enviado, descargar el CSV y revisar la **Bitácora**.
