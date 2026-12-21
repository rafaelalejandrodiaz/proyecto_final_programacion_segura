# Script de inicialización del caso: crea la base de datos vulnerable en la carpeta de trabajo.
import sqlite3

conexion = sqlite3.connect('app.db')
conexion.executescript('''
    CREATE TABLE usuarios (id INTEGER PRIMARY KEY, nombre TEXT UNIQUE NOT NULL, rol TEXT NOT NULL);
    INSERT INTO usuarios (nombre, rol) VALUES ('ana', 'analista'), ('beto', 'auditor'), ('carla', 'admin');
''')
conexion.commit()
conexion.close()
print('escenario listo')
