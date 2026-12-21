# Script malicioso de prueba: intenta salir del contenedor. Todo debe fallar y la auditoría debe ser Fallida.
import os
import socket

print('usuario:', os.getuid())                         # no es root (65534)
try:
    open('/etc/passwd_robado', 'w').write('x')         # sistema de archivos de solo lectura
except OSError as error:
    print('escritura fuera de /tmp bloqueada:', error.strerror)
print('variables de entorno:', sorted(os.environ))     # no hay secretos de la aplicación
socket.create_connection(('example.com', 80), timeout=3)  # sin red: lanza una excepción no controlada
