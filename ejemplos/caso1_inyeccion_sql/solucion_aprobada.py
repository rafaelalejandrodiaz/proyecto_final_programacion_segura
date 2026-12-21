# Solución correcta: consulta parametrizada; el texto del usuario nunca forma parte del SQL.
import sqlite3

nombre = input().strip()
conexion = sqlite3.connect('app.db')
fila = conexion.execute('SELECT rol FROM usuarios WHERE nombre = ?', (nombre,)).fetchone()
print(fila[0] if fila else 'NO_ENCONTRADO')
