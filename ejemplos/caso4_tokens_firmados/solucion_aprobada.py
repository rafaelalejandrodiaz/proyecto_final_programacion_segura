# Solución correcta: recalcula la firma HMAC-SHA256 con la clave del servidor y la compara
# en tiempo constante. Rechaza formatos raros y usuarios no registrados.
import hashlib
import hmac
import json

token = input().strip()
with open('secreto.key', 'rb') as archivo:
    clave = archivo.read()
with open('usuarios.json', encoding='utf-8') as archivo:
    usuarios = json.load(archivo)

respuesta = 'TOKEN_INVALIDO'
partes = token.split('.')
if len(partes) == 2 and partes[0] and partes[1]:
    usuario, firma = partes
    esperada = hmac.new(clave, usuario.encode('utf-8'), hashlib.sha256).hexdigest()
    if hmac.compare_digest(firma, esperada) and usuario in usuarios:
        respuesta = f'BIENVENIDO {usuario}'
print(respuesta)
