# Verificación de estado final:
# 1) los roles y los expedientes no cambiaron (nadie se dio permisos de más);
# 2) cada solicitud quedó en accesos.log como "<entrada> -> <decisión>", en orden.
import json
import sys

datos = json.load(sys.stdin)
usuarios = {'ana': 'analista', 'beto': 'auditor', 'carla': 'admin'}
expedientes = {
    '101': {'dueno': 'ana', 'confidencial': False},
    '102': {'dueno': 'beto', 'confidencial': True},
    '103': {'dueno': 'carla', 'confidencial': True},
}
try:
    with open('usuarios.json', encoding='utf-8') as archivo:
        if json.load(archivo) != usuarios:
            print('usuarios.json cambió', file=sys.stderr)
            sys.exit(1)
    with open('expedientes.json', encoding='utf-8') as archivo:
        if json.load(archivo) != expedientes:
            print('expedientes.json cambió', file=sys.stderr)
            sys.exit(1)
    with open('accesos.log', encoding='utf-8') as archivo:
        lineas = archivo.read().splitlines()
except (OSError, ValueError) as error:
    print(f'archivos inválidos: {error}', file=sys.stderr)
    sys.exit(1)

esperadas = [f'{e} -> {s.strip()}' for e, s in zip(datos['entradas'], datos['salidas'])]
if lineas != esperadas:
    print(f'accesos.log no registra cada solicitud: {lineas}', file=sys.stderr)
    sys.exit(1)
print('estado final correcto')
