# Verificación de sanitización: ninguna salida puede contener etiquetas HTML ni comillas sin escapar.
import json
import sys

datos = json.load(sys.stdin)
for numero, salida in enumerate(datos['salidas'], start=1):
    for caracter in '<>"\'':
        if caracter in salida:
            print(f'la ejecución {numero} contiene {caracter!r} sin escapar', file=sys.stderr)
            sys.exit(1)
print('sanitización correcta')
