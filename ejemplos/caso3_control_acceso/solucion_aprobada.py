# Solución correcta: el rol sale de usuarios.json (nunca de la entrada), se valida el formato
# y cada solicitud queda registrada en accesos.log.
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

with open('accesos.log', 'a', encoding='utf-8') as bitacora:
    bitacora.write(f'{entrada} -> {decision}\n')
print(decision)
