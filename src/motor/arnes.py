# Arnés del Servidor de pruebas (4.0 del DFD). Corre DENTRO del contenedor efímero, como usuario
# sin privilegios, sin red y con el sistema de archivos en solo lectura (solo /tmp es escribible).
#
# Recibe por stdin un JSON:
#   {"codigo": "<script Python>", "estado": "<tar.gz en base64 o null>",
#    "entradas": ["...", ...], "segundos": 5}
# Ejecuta el script una vez por cada entrada (la entrada llega por stdin, terminada en salto de línea)
# dentro de /tmp/trabajo, y responde por stdout un JSON con la salida y el código de salida de cada
# ejecución y el nuevo estado de /tmp/trabajo.
#
# El motor trata esta respuesta como datos NO confiables: la valida y limita su tamaño.
import base64
import io
import json
import os
import subprocess
import sys
import tarfile
import time

MAX_PAQUETE = 8 * 1024 * 1024
MAX_SALIDA = 16 * 1024
MAX_ESTADO = 1024 * 1024
TRABAJO = '/tmp/trabajo'
CARPETA_CODIGO = '/tmp/codigo'
SCRIPT = CARPETA_CODIGO + '/script.py'


def responder(objeto):
    sys.stdout.write(json.dumps(objeto))
    sys.stdout.flush()
    sys.exit(0)


def leer_limitado(ruta):
    with open(ruta, 'rb') as archivo:
        datos = archivo.read(MAX_SALIDA + 1)
    return datos[:MAX_SALIDA].decode('utf-8', 'replace'), len(datos) > MAX_SALIDA


def principal():
    crudo = sys.stdin.buffer.read(MAX_PAQUETE + 1)
    if len(crudo) > MAX_PAQUETE:
        responder({'error': 'paquete_muy_grande'})
    paquete = json.loads(crudo)

    os.makedirs(TRABAJO, exist_ok=True)
    os.makedirs(CARPETA_CODIGO, exist_ok=True)
    if paquete.get('estado'):
        datos = base64.b64decode(paquete['estado'], validate=True)
        with tarfile.open(fileobj=io.BytesIO(datos), mode='r:gz') as tar:
            # filter='data' rechaza rutas absolutas, "..", enlaces hacia fuera y archivos especiales
            tar.extractall(TRABAJO, filter='data')
    with open(SCRIPT, 'w', encoding='utf-8') as archivo:
        archivo.write(paquete['codigo'])

    segundos = min(float(paquete.get('segundos', 5)), 30.0)
    entorno = {
        'PATH': '/usr/local/bin:/usr/bin:/bin',
        'HOME': TRABAJO,
        'LANG': 'C.UTF-8',
        'PYTHONIOENCODING': 'utf-8',
        'PYTHONDONTWRITEBYTECODE': '1',
    }
    ejecuciones = []
    for numero, entrada in enumerate(paquete.get('entradas') or [''], start=1):
        ruta_salida = f'{CARPETA_CODIGO}/salida{numero}'
        ruta_errores = f'{CARPETA_CODIGO}/errores{numero}'
        inicio = time.monotonic()
        with open(ruta_salida, 'wb') as salida, open(ruta_errores, 'wb') as errores:
            try:
                proceso = subprocess.run(
                    [sys.executable, '-I', SCRIPT],
                    input=(str(entrada) + '\n').encode('utf-8'),
                    stdout=salida, stderr=errores,
                    cwd=TRABAJO, env=entorno, timeout=segundos,
                )
                codigo_salida, vencido = proceso.returncode, False
            except subprocess.TimeoutExpired:
                codigo_salida, vencido = None, True
        texto_salida, salida_recortada = leer_limitado(ruta_salida)
        texto_errores, errores_recortados = leer_limitado(ruta_errores)
        ejecuciones.append({
            'numero': numero,
            'codigo_salida': codigo_salida,
            'vencido': vencido,
            'salida': texto_salida,
            'salida_recortada': salida_recortada,
            'errores': texto_errores,
            'errores_recortados': errores_recortados,
            'ms': int((time.monotonic() - inicio) * 1000),
        })
        if vencido or codigo_salida != 0:
            break

    memoria = io.BytesIO()
    with tarfile.open(fileobj=memoria, mode='w:gz') as tar:
        tar.add(TRABAJO, arcname='.')
    if memoria.tell() > MAX_ESTADO:
        responder({'error': 'estado_muy_grande', 'ejecuciones': ejecuciones})
    responder({'ejecuciones': ejecuciones, 'estado': base64.b64encode(memoria.getvalue()).decode('ascii')})


try:
    principal()
except SystemExit:
    raise
except Exception as error:  # cualquier fallo del arnés se reporta; el motor lo califica como fallida
    responder({'error': 'arnes', 'detalle': type(error).__name__})
