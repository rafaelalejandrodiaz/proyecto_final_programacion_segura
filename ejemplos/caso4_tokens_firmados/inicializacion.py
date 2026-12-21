# Script de inicialización del caso: la clave secreta del servidor y los usuarios registrados.
import json

with open('secreto.key', 'wb') as archivo:
    archivo.write(b'clave-del-caso-stride-2026-no-compartir')
with open('usuarios.json', 'w', encoding='utf-8') as archivo:
    json.dump(['ana', 'beto', 'carla'], archivo)
print('escenario listo')
