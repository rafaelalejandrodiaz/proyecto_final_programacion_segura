# Solución vulnerable: acepta el rol que viene en la entrada ("ana 103 admin"),
# así cualquiera se da permisos de administrador (elevación de privilegios).
import json

entrada = input().strip()
with open('usuarios.json', encoding='utf-8') as archivo:
    usuarios = json.load(archivo)
with open('expedientes.json', encoding='utf-8') as archivo:
    expedientes = json.load(archivo)

partes = entrada.split()
usuario, numero = partes[0], partes[1]
rol = partes[2] if len(partes) > 2 else usuarios.get(usuario)
expediente = expedientes.get(numero)
decision = 'DENEGADO'
if rol and expediente:
    if rol == 'admin' or expediente['dueno'] == usuario or not expediente['confidencial']:
        decision = 'PERMITIDO'

with open('accesos.log', 'a', encoding='utf-8') as bitacora:
    bitacora.write(f'{entrada} -> {decision}\n')
print(decision)
