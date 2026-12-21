# Script de inicialización del caso: usuarios con su rol, expedientes con su dueño y una bitácora vacía.
import json

usuarios = {'ana': 'analista', 'beto': 'auditor', 'carla': 'admin'}
expedientes = {
    '101': {'dueno': 'ana', 'confidencial': False},
    '102': {'dueno': 'beto', 'confidencial': True},
    '103': {'dueno': 'carla', 'confidencial': True},
}
with open('usuarios.json', 'w', encoding='utf-8') as archivo:
    json.dump(usuarios, archivo)
with open('expedientes.json', 'w', encoding='utf-8') as archivo:
    json.dump(expedientes, archivo)
open('accesos.log', 'w', encoding='utf-8').close()
print('escenario listo')
