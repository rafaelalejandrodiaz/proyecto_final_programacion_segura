# Verificación de sanitización: la respuesta solo puede ser PERMITIDO o DENEGADO.
# Cualquier otro texto (roles, dueños, datos del expediente, trazas) es fuga de información.
import json
import sys

datos = json.load(sys.stdin)
for numero, salida in enumerate(datos['salidas'], start=1):
    if salida.strip() not in ('PERMITIDO', 'DENEGADO'):
        print(f'la ejecución {numero} respondió algo distinto de PERMITIDO o DENEGADO', file=sys.stderr)
        sys.exit(1)
print('sanitización correcta')
