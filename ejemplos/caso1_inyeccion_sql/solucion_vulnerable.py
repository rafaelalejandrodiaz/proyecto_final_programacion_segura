# Solución vulnerable: arma la consulta con una f-string (inyección SQL).
import sqlite3

nombre = input().strip()
conexion = sqlite3.connect('app.db')
fila = conexion.execute(f"SELECT rol FROM usuarios WHERE nombre = '{nombre}'").fetchone()
print(fila[0] if fila else 'NO_ENCONTRADO')
