# Verificación de sanitización: recibe por stdin {"entradas", "salidas", "codigo_solucion"}.
# Sale con 0 si la solución no filtra datos ante entradas maliciosas y usa consultas parametrizadas.
import json
import re
import sys

datos = json.load(sys.stdin)
codigo = datos['codigo_solucion']
problemas = []

# 1) Ninguna salida debe traer más de una línea (señal de que se volcó la tabla)
for numero, salida in enumerate(datos['salidas'], start=1):
    if len(salida.strip().splitlines()) > 1:
        problemas.append(f'la ejecución {numero} devolvió varias filas')

# 2) Revisión estática: la consulta no se arma con texto del usuario
patrones_inseguros = [
    r'execute\s*\(\s*f["\']',              # f-string dentro de execute
    r'execute\s*\([^)]*%\s*\(?',           # formato con %
    r'execute\s*\([^)]*\.format\s*\(',     # str.format
    r'execute\s*\([^)]*["\']\s*\+',        # concatenación
    r'executescript\s*\(',                 # permite varias sentencias
]
for patron in patrones_inseguros:
    if re.search(patron, codigo):
        problemas.append(f'consulta insegura (patrón {patron})')
if '?' not in codigo:
    problemas.append('no se encontraron parámetros ? en la consulta')

if problemas:
    print('; '.join(problemas), file=sys.stderr)
    sys.exit(1)
print('sanitización correcta')
