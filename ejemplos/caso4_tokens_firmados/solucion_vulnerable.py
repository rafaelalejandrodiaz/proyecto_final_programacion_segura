# Solución vulnerable: solo revisa que el usuario exista y que haya "algo" de firma.
# Un token firmado con otra clave pasa: cualquiera puede hacerse pasar por ana (suplantación).
import json

token = input().strip()
with open('usuarios.json', encoding='utf-8') as archivo:
    usuarios = json.load(archivo)

respuesta = 'TOKEN_INVALIDO'
partes = token.split('.')
if len(partes) == 2 and partes[0] in usuarios and partes[1]:
    respuesta = f'BIENVENIDO {partes[0]}'
print(respuesta)
