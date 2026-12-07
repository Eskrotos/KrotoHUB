# Activar el formulario de contacto de KrotoHUB

La web pública sigue en GitHub Pages (https://eskrotos.github.io/KrotoHUB/). El Worker independiente se ejecuta en Cloudflare y reenvía las consultas a un canal privado de Discord. No requiere VPS, PC encendida ni publicar secretos.

## Desde el panel web de Cloudflare

1. Crear una webhook en un canal privado de Discord (Editar canal → Integraciones → Webhooks). Guardar su URL en privado.
2. En Turnstile, crear un widget Managed (Gestionado), autorizar el hostname `eskrotos.github.io`, sin protocolo ni ruta. Guardar la Site Key pública y la Secret Key privada por separado.
3. En Workers & Pages, elegir **Create application** y conectar GitHub. Autorizar el acceso únicamente al repositorio `Eskrotos/KrotoHUB`. Seleccionar ese repositorio.
4. Usar el nombre `eskrotos-contact`, rama `main`, directorio raíz del proyecto `serverless`, sin comando de build y con comando de deploy `npx wrangler@latest deploy`. Si la cuenta ya tiene un Worker con el mismo nombre o identificadores de rate limit en uso, revisar la configuración antes de publicar. Crear el subdominio workers.dev si se solicita.
5. Desplegar. La configuración Wrangler crea los bindings de rate limit. En Settings → Variables and Secrets del Worker, agregar como tipo **Secret** (secretos de ejecución, no variables de build):
   - `DISCORD_WEBHOOK`: URL de la webhook de Discord.
   - `TURNSTILE_SECRET`: Secret Key de Turnstile.
   Guardar/desplegar los cambios sin compartir las credenciales. No ponerlas en GitHub, el frontend ni este documento.
6. La URL HTTPS pública del Worker debe terminar en `/contact`. Comprobar la disponibilidad mediante una solicitud GET con el encabezado `Origin: https://eskrotos.github.io`. Debe devolver `{"ok":true,"ready":true}`. Esto comprueba dependencias, no la validez real de las credenciales.
7. En `data/media-kit.json`, completar únicamente los dos valores públicos de `contact.form`:

```json
"form": {
  "endpoint": "https://eskrotos-contact.TU-SUBDOMINIO.workers.dev/contact",
  "turnstile_site_key": "TU_SITE_KEY_PUBLICA"
}
```

8. Abrir KrotoHUB, completar el formulario y verificar que una consulta de prueba llega al canal privado.

## Seguridad

El formulario es el único método de contacto mostrado en la web. Los visitantes deben completar nombre/empresa, correo o teléfono y mensaje. El servidor verifica Turnstile, origen permitido, tamaño y formato de los campos; aplica límites aproximados por ubicación de Cloudflare (3 solicitudes/minuto por IP y 15 envíos verificados/minuto), bloquea menciones y sólo confirma éxito después de que Discord acepte el mensaje.

No incluir información personal en logs ni compartir los secretos. Restringir el acceso al canal y establecer una política de retención. Los PDF oficiales se conservan intactos y pueden contener datos de contacto propios de la plataforma.

Documentación: https://developers.cloudflare.com/workers/ci-cd/builds/ y https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/ .


## Noticias de Discord (opcional, desactivado hasta configurar)

KrotoHUB tiene una página `news.html` y una ruta GET `/news` independiente de `/contact`. No cambiar los secretos ni la configuración del formulario.

1. Crear una aplicación/bot independiente en https://discord.com/developers/applications . En Bot activar **Message Content Intent**. No hace falta ejecutar un bot de Gateway ni mantener una PC encendida.
2. Instalar el bot en el servidor de Eskrotos usando el scope bot. No otorgar permisos de administrador, enviar mensajes, administrar mensajes ni otros permisos. En los overrides del canal autorizado conceder exclusivamente View Channel y Read Message History. Revisar los permisos efectivos en el resto del servidor (también los heredados de @everyone) y limitar el bot al canal destinado a publicación web.
3. Confirmar explícitamente que **todo el historial del canal seleccionado puede hacerse público en Internet**, incluidos adjuntos, y que sólo personas autorizadas publican. No seleccionar un canal interno o comercial.
4. En el Worker existente (Settings → Variables and Secrets), agregar **NEWS_BOT_TOKEN** como Secret, con el token del bot. Nunca compartir el token ni pegarlo en el repositorio. Agregar como Text: **NEWS_GUILD_ID** (ID del servidor), **NEWS_CHANNEL_ID** (ID del canal de anuncios). Discord Developer Mode permite copiar ambos IDs. Al final agregar **NEWS_ENABLED** = true y aplicar el despliegue. La ruta usa ALLOWED_ORIGINS de producción (o NEWS_ALLOWED_ORIGINS si se configura explícitamente). Wrangler conserva variables del dashboard mediante keep_vars.
5. Verificar que los bindings incluyan NEWS_REFRESH_LIMITER y abrir la pestaña Noticias de KrotoHUB. En Network comprobar GET /news. Si falla, copiar solamente el JSON de respuesta y su código HTTP. No compartir credenciales.
6. Publicar un anuncio de prueba en Discord, confirmar el titular, los enlaces, timestamps y adjuntos, fijarlo/desfijarlo, editarlo y borrarlo. Verificar el cambio tras la siguiente renovación. Probar también el formulario de contacto para confirmar que no sufrió regresiones.

### Cómo redactar anuncios

Primera línea no vacía = título (si supera 180 caracteres, se conserva íntegra en el cuerpo). El resto = cuerpo. No hace falta anteponer un encabezado Markdown, aunque se admite. Las menciones de usuarios, roles, @everyone, @here y @Plebe desaparecen de la edición web. Las menciones de canales conservan un enlace a Discord y su nombre si se conoce. No se eliminan del mensaje original de Discord. Se admiten enlaces HTTP(S) y enlaces Markdown con etiqueta, timestamps Discord en segundos (t, T, d, D, f, F, s, S y R), negrita, cursiva, subrayado, tachado, listas, citas, código y spoilers dentro de un subconjunto conservador de Markdown. Las fechas se convierten a la zona horaria del navegador, sin solicitar ubicación.

Imágenes raster y videos MP4/WebM adjuntos se presentan como material visual; otros archivos conservan enlaces. Los videos se cargan bajo demanda. Los adjuntos marcados como spoiler no se muestran automáticamente. No se inyecta HTML ni se incrustan sitios arbitrarios. Los enlaces de Discord a adjuntos pueden vencer; las consultas periódicas recuperan los enlaces actuales.

### Noticias completas, continuaciones y ampliaciones

- Las noticias de más de 400 caracteres de texto muestran un resumen y el botón **Ver noticia completa**. Las que tienen continuaciones o respuestas también abren el panel completo. Se conserva el formato y los adjuntos en el artículo completo.
- Los mensajes normales publicados en los 10 minutos (inclusive) desde el primer mensaje de un anuncio se incorporan como continuaciones, sin reiniciar el reloj por cada mensaje. Para un anuncio independiente, esperá más de 10 minutos desde el primero.
- Para ampliar una noticia después de esa ventana, usá la función Responder de Discord. Las respuestas a una continuación o a otra ampliación quedan vinculadas a la misma noticia raíz, con sus fechas. Si el mensaje original ya no existe o no se puede recuperar, la respuesta aparece separada con una advertencia.
- Una noticia es destacada si cualquiera de sus mensajes está fijado. Las noticias se ordenan por su última actualización, sin cambiar la fecha del anuncio original.
- La agrupación requiere desplegar el Worker actualizado (respuesta /news con schema_version: 2). Una versión anterior del Worker sigue mostrando los mensajes individualmente. No hacen falta nuevos secretos, bindings, permisos ni cambios del formulario.

### Reenvíos y menciones de canales

Los reenvíos publicados en anuncios se muestran como bloques «Mensaje reenviado» con el texto, embeds y adjuntos de la copia (message_snapshots). Se aplican las mismas reglas de agrupación. No se consulta el mensaje original, ni se publica el enlace de origen o la autoría. Recordar que los anuncios y sus reenvíos son públicos.

Se consultan hasta 12 IDs de canales mencionados para conocer sus nombres, nunca su historial. Si el bot no tiene acceso al nombre, se mantiene el enlace genérico #canal. Opcionalmente, configurar NEWS_CHANNEL_LABELS (Text en Cloudflare) como un objeto JSON de ID a nombre público, por ejemplo {"123456789012345678":"general"}. No ampliar permisos de lectura del bot.

### Límites y seguridad

Se publica el último conjunto de hasta 100 mensajes y hasta 50 fijados, con deduplicación y orden cronológico. Para resolver respuestas a noticias antiguas se recuperan hasta 32 mensajes de contexto del mismo canal, con un máximo de 8 consultas adicionales de IDs concretos por actualización. Nunca se consultan otros canales ni se publican mensajes reenviados de otros canales como contexto. La agrupación sólo puede realizarse con el historial disponible en esa instantánea. No es un archivo histórico completo. El caché interno dura 60 s y el navegador consulta cada minuto cuando la pestaña está visible; la caché y el rate limiter de Cloudflare son por ubicación y aproximados, no globales. No se almacenan mensajes en GitHub ni se envía al cliente la respuesta cruda de Discord. Ante fallo de actualización, el frontend oculta los datos previos. Cambiar NEWS_ENABLED a false o retirar el token deshabilita las consultas. La información que ya se publicó podría haber sido copiada por visitantes: revisar el canal antes de activar.

Referencias: https://docs.discord.com/developers/resources/message y https://docs.discord.com/developers/reference .


## VODs: adaptador de metadatos públicos

La API web de Kick no habilita CORS para GitHub Pages. El Worker consulta exclusivamente el listado público de Eskrotos (canal 30993522) y el detalle por UUID. GET /vods devuelve los últimos siete días con caché interno de 120 segundos; GET /vods/{uuid} comprueba nuevamente el estado público y devuelve el detalle sin almacenar el manifiesto.

Las dos rutas aceptan los orígenes https://thenestorhd.github.io y https://eskrotos.github.io. No se amplían los orígenes de /contact ni /news, no se añaden secretos y se conservan los bindings existentes. Wrangler instala VODS_LIMITER. El límite es aproximado por ubicación; se aplica a las peticiones que consultan a Kick. VODS_ENABLED=false permite desactivar únicamente los VODs.

No se retransmiten videos o miniaturas, no se admiten URLs o canales arbitrarios y no se envían cookies ni autorización. El navegador carga el contenido audiovisual directamente de Kick. Si el servidor rechaza las consultas públicas o el CDN no permite reproducir desde otro origen, respetar ese rechazo y usar el enlace oficial.

Probar después de desplegar el Worker actualizado: abrir el sitio de desarrollo, revisar GET /vods, y pulsar un VOD. Debe aparecer GET /vods/{uuid} seguido de las peticiones HLS a stream.kick.com. Si falla el Worker, revisar el código de error (KICK_ACCESS_DENIED, KICK_RATE_LIMIT, VODS_FORMAT, VODS_IO, etc.). No compartir tokens. Las pruebas simuladas no garantizan acceso desde Cloudflare ni reproducción real.

Pruebas: node tests/vod-current-api.cjs y node tests/vods-worker.cjs.
