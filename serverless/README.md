# Contacto profesional por Discord (opcional)

La web sigue siendo estática. Esta función independiente es necesaria sólo para enviar mensajes de contacto sin publicar la credencial de Discord.

## Preparación

1. Crear una webhook en un canal **privado** de Discord para propuestas comerciales.
2. Crear un widget de Cloudflare Turnstile (modo Managed). Autorizar `thenestorhd.github.io` y, al migrar, el dominio definitivo.
3. Desde esta carpeta, con Node.js y Wrangler 4.36.0 o posterior, iniciar sesión en Cloudflare con `npx wrangler login`. Revisar los identificadores de los dos límites y cambiar sus namespace_id si ya están en uso en la cuenta.
4. Configurar los secretos con:
   - `npx wrangler secret put DISCORD_WEBHOOK`
   - `npx wrangler secret put TURNSTILE_SECRET`
5. Desplegar con `npx wrangler deploy`. En caso de que Wrangler requiera crear primero el Worker, desplegar y después configurar los secretos. No usar el endpoint hasta disponer de ambos secretos.
6. Editar `data/media-kit.json`: en `contact.form.endpoint` poner la URL HTTPS del Worker terminada en `/contact`; en `contact.form.turnstile_site_key` poner únicamente la clave pública del widget.
7. Probar desde la web y verificar recepción real en Discord. Los secretos nunca se colocan en GitHub, el HTML, JavaScript público ni el JSON.

## Seguridad y funcionamiento

- Se comprueba el origen autorizado; esto no constituye por sí solo protección frente a clientes externos.
- Se verifica Turnstile en el servidor (incluidos hostname y action), se limita el tamaño de la petición y se validan los campos requeridos.
- Límites aproximados por ubicación de Cloudflare: 3 solicitudes por minuto por IP y 15 por minuto para el formulario.
- Se bloquean las menciones de Discord, se limita la longitud del mensaje y sólo se acepta una webhook del dominio oficial.
- No se confirma el éxito hasta que Discord acepta el mensaje. No se registran mensajes ni credenciales en el código.
- Los datos de contacto se envían al canal privado; revisar las políticas de privacidad, permisos y retención antes de publicar.
- El formulario permanece deshabilitado si la configuración pública está vacía. El correo profesional queda como alternativa.

Al transferir la web a la cuenta de Eskro, actualizar `ALLOWED_ORIGINS` y los hostnames autorizados de Turnstile. No publicar archivos .env ni .dev.vars; gestionar los secretos mediante Cloudflare.

Documentación: https://developers.cloudflare.com/turnstile/get-started/server-side-validation/ y https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/
