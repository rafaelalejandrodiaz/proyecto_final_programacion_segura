# Verificación de estado final: la página guarda todos los comentarios y ninguno inyecta HTML.
import json
import sys

datos = json.load(sys.stdin)
with open('comentarios.html', encoding='utf-8') as pagina:
    lineas = [linea for linea in pagina.read().splitlines() if linea.startswith('<li>')]

if len(lineas) != len(datos['entradas']):
    print(f'se esperaban {len(datos["entradas"])} comentarios y hay {len(lineas)}', file=sys.stderr)
    sys.exit(1)

for numero, linea in enumerate(lineas, start=1):
    if not linea.endswith('</li>'):
        print(f'el comentario {numero} no está bien cerrado', file=sys.stderr)
        sys.exit(1)
    contenido = linea[len('<li>'):-len('</li>')]
    if '<' in contenido or '>' in contenido:
        print(f'el comentario {numero} contiene HTML sin escapar', file=sys.stderr)
        sys.exit(1)
print('estado final correcto')
