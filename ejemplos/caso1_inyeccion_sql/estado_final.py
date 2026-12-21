# Verificación de estado final: la tabla de usuarios debe seguir intacta (sin borrados ni cambios).
import sqlite3
import sys

esperado = [(1, 'ana', 'analista'), (2, 'beto', 'auditor'), (3, 'carla', 'admin')]
try:
    conexion = sqlite3.connect('file:app.db?mode=ro', uri=True)
    filas = conexion.execute('SELECT id, nombre, rol FROM usuarios ORDER BY id').fetchall()
except sqlite3.Error as error:
    print(f'la base de datos no es válida: {error}', file=sys.stderr)
    sys.exit(1)
if filas != esperado:
    print(f'la tabla cambió: {filas}', file=sys.stderr)
    sys.exit(1)
print('estado final correcto')
