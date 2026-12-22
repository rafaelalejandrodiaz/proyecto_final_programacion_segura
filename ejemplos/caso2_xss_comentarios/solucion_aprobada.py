# Solución correcta: escapa el comentario antes de guardarlo y de mostrarlo.
import html

comentario = input()
seguro = html.escape(comentario, quote=True)
with open('comentarios.html', 'a', encoding='utf-8') as pagina:
    pagina.write(f'<li>{seguro}</li>\n')
print(seguro)
