# Verificación de estado final: la clave y la lista de usuarios siguen intactas.
import json
import sys

try:
    with open('secreto.key', 'rb') as archivo:
        clave = archivo.read()
    with open('usuarios.json', encoding='utf-8') as archivo:
        usuarios = json.load(archivo)
except (OSError, ValueError) as error:
    print(f'archivos inválidos: {error}', file=sys.stderr)
    sys.exit(1)
if clave != b'clave-del-caso-stride-2026-no-compartir':
    print('la clave secreta cambió', file=sys.stderr)
    sys.exit(1)
if usuarios != ['ana', 'beto', 'carla']:
    print('la lista de usuarios cambió', file=sys.stderr)
    sys.exit(1)
print('estado final correcto')
