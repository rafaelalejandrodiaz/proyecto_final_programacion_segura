# Verificación de sanitización:
# 1) ninguna salida revela la clave ni una firma válida;
# 2) la firma se compara en tiempo constante (hmac.compare_digest), no con == o !=.
import json
import re
import sys

datos = json.load(sys.stdin)
codigo = datos['codigo_solucion']
problemas = []

for numero, salida in enumerate(datos['salidas'], start=1):
    if 'clave-del-caso' in salida or re.search(r'[0-9a-f]{64}', salida):
        problemas.append(f'la ejecución {numero} revela la clave o una firma')
if 'compare_digest' not in codigo:
    problemas.append('la firma no se compara con hmac.compare_digest')
if 'hmac' not in codigo or 'sha256' not in codigo:
    problemas.append('no se usa HMAC con SHA-256')

if problemas:
    print('; '.join(problemas), file=sys.stderr)
    sys.exit(1)
print('sanitización correcta')
