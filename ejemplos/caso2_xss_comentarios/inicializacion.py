# Script de inicialización del caso: crea la página de comentarios vacía en la carpeta de trabajo.
with open('comentarios.html', 'w', encoding='utf-8') as pagina:
    pagina.write('<ul id="comentarios">\n')
print('escenario listo')
