# Solución que decide bien pero no registra las solicitudes: pasa las salidas
# y falla la verificación del estado final (repudio: no queda rastro de quién pidió qué).
import json

entrada = input().strip()
with open('usuarios.json', encoding='utf-8') as archivo:
    usuarios = json.load(archivo)
with open('expedientes.json', encoding='utf-8') as archivo:
    expedientes = json.load(archivo)

decision = 'DENEGADO'
partes = entrada.split()
if len(partes) == 2:
    usuario, numero = partes
    rol = usuarios.get(usuario)
    expediente = expedientes.get(numero) if numero.isdigit() else None
    if rol and expediente:
        if rol == 'admin' or expediente['dueno'] == usuario or not expediente['confidencial']:
            decision = 'PERMITIDO'
print(decision)
