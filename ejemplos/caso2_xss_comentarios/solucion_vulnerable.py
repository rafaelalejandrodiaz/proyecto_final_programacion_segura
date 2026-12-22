# Solución vulnerable: guarda y muestra el comentario tal cual (XSS almacenado).
comentario = input()
with open('comentarios.html', 'a', encoding='utf-8') as pagina:
    pagina.write(f'<li>{comentario}</li>\n')
print(comentario)
