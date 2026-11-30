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
