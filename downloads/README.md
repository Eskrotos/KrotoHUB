# Media Kits descargables

Subir los PDF directamente a esta carpeta. No hace falta editar el HTML, JavaScript ni el JSON de estadísticas para habilitar una descarga.

- Si el nombre del archivo contiene **Kick**, aparecerá en Media Kit de Kick.
- Si contiene **YouTube**, aparecerá en Media Kit de YouTube.
- La comparación no distingue mayúsculas de minúsculas. Se admiten espacios, fechas, caracteres acentuados y nombres con doble extensión PDF.
- Solo se listan archivos cuyo nombre termine en .pdf. Los PDF sin ninguna de las dos palabras se omiten.
- Todos los informes coincidentes se muestran; se pueden conservar meses anteriores. Eliminar del repositorio los informes que ya no deban descargarse.

GitHub Pages genera `downloads/index.json` automáticamente durante cada publicación mediante Jekyll, a partir de los archivos reales de esta carpeta. No editar el índice a mano. Si Jekyll no está activo, la web intenta consultar el directorio público del repositorio en GitHub.

Las estadísticas y fechas visibles en las tablas siguen manteniéndose aparte en `data/media-kit.json`: subir un PDF nuevo habilita su descarga, pero no importa ni interpreta automáticamente su contenido.

Publicar únicamente Media Kits que se puedan compartir de forma pública.
