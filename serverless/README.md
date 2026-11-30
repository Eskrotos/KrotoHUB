# Activar el formulario de contacto de Eskrotos

La web continúa en GitHub Pages. Un Cloudflare Worker independiente reenvía las consultas al canal privado de Discord. No requiere un VPS ni un servidor permanentemente encendido. Usar Workers Free y Turnstile Free para un formulario de bajo tráfico, sujeto a sus límites.

## Configuración inicial (una sola vez)

1. En Discord, crear una webhook en un canal privado de consultas comerciales (Editar canal → Integraciones → Webhooks). Guardar la URL en privado.
2. Entrar en https://dash.cloudflare.com/ y crear un widget Turnstile llamado **Eskrotos Contacto**, región Rest of World, modo Managed, hostname **thenestorhd.github.io** (sin protocolo ni ruta). Guardar la Site Key pública y la Secret Key privada por separado.
3. Clonar el repositorio o descargar su ZIP y abrir una terminal en la carpeta `serverless`. Se necesita Node.js y npm. Usar Wrangler 4.36 o posterior. Si el nombre del Worker o los namespace_id de `wrangler.jsonc` ya están en uso, elegir nombres/identificadores libres antes de desplegar.
4. Ejecutar:

```powershell
npx wrangler@latest login
npx wrangler@latest deploy
npx wrangler@latest secret put DISCORD_WEBHOOK
npx wrangler@latest secret put TURNSTILE_SECRET
```

Wrangler solicitará los secretos de forma interactiva. Introducir la URL de la webhook en el primer comando de secretos y la Secret Key de Turnstile en el segundo. **Nunca** incluirlos como argumentos, en el repositorio o en mensajes de chat. Si Cloudflare pide crear el subdominio workers.dev, completarlo en el dashboard.

5. Copiar la URL pública del Worker que devuelve el despliegue y añadir `/contact`. Verificar la configuración con PowerShell, sustituyendo el ejemplo por la URL real:

```powershell
Invoke-RestMethod -Uri 'https://eskrotos-contact.TU-SUBDOMINIO.workers.dev/contact' -Headers @{Origin='https://thenestorhd.github.io'}
```

Debe devolver `ok: true` y `ready: true`. Esto comprueba la presencia de las credenciales y los bindings, no la validez real de la webhook ni de la clave.

6. En `data/media-kit.json`, completar exclusivamente estos dos valores públicos:

```json
"form": {
  "endpoint": "https://eskrotos-contact.TU-SUBDOMINIO.workers.dev/contact",
  "turnstile_site_key": "TU_SITE_KEY_PUBLICA"
}
```

Guardar y publicar el cambio. La web consulta la disponibilidad del servicio antes de activar el botón de envío.

7. Abrir el Media Kit, completar el formulario, verificar Turnstile y enviar una consulta de prueba. Confirmar que llega a Discord. Sólo entonces considerar el servicio activado.

## Seguridad

- El código público no contiene los secretos. El Worker valida los tokens de Turnstile en el servidor, incluido hostname y action.
- Se aceptan únicamente las solicitudes con origen configurado; CORS por sí solo no protege de clientes externos.
- Se limitan tamaño y longitud de los campos. Hay un honeypot y límites aproximados por ubicación de Cloudflare: 3 solicitudes por minuto por IP, 15 envíos verificados por minuto.
- Se bloquean las menciones de Discord y sólo se aceptan webhooks HTTPS del dominio oficial de Discord.
- El formulario confirma el envío únicamente después de una respuesta exitosa de Discord. No se reintenta automáticamente una solicitud cuyo resultado es incierto.
- El endpoint GET /contact sólo indica si el Worker tiene las dependencias necesarias. No revela secretos ni envía mensajes.
- Se debe restringir el acceso al canal privado y definir la retención de los datos de contacto. No registrar solicitudes con información personal en servicios de observabilidad.
- No publicar archivos .env ni .dev.vars, ni guardar la webhook o la Secret Key en el JSON.

Al transferir la web a la cuenta de Eskro, actualizar ALLOWED_ORIGINS y autorizar el nuevo hostname en Turnstile. El Worker puede conservarse si sigue bajo control del equipo autorizado.

Documentación: https://developers.cloudflare.com/turnstile/get-started/ y https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/
