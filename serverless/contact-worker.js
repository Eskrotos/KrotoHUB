import { handleNews } from './news-worker.js';
import { handleVods } from './vods-worker.js';
// Optional contact backend. Deploy this module as a Cloudflare Worker.
// The webhook and Turnstile secret must be Worker secrets, never repository values.
const MAX_BYTES = 12_000;
const clean = v => typeof v === 'string' ? v.trim() : '';
function validReply(value) {
  return /^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(value) ||
    (/^\+?[0-9().\s-]+$/.test(value) &&
      value.replace(/\D/g, '').length >= 6 &&
      value.replace(/\D/g, '').length <= 18);
}
function webhookURL(value) {
  try {
    const u = new URL(value);
    if (u.protocol !== 'https:' || u.hostname !== 'discord.com' ||
      u.username || u.password || u.port ||
      !/^\/api\/(?:v\d+\/)?webhooks\/\d+\/[A-Za-z0-9._-]+\/?$/.test(u.pathname)) return null;
    u.search = ''; u.hash = ''; u.searchParams.set('wait', 'true');
    return u.href;
  } catch { return null; }
}
async function readLimited(request) {
  const length = Number(request.headers.get('content-length') || 0);
  if (length > MAX_BYTES) throw new Error('large');
  if (!request.body) throw new Error('body');
  const reader = request.body.getReader(), decoder = new TextDecoder();
  let bytes = 0, text = '';
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BYTES) { await reader.cancel(); throw new Error('large'); }
      text += decoder.decode(value, {stream:true});
    }
    return JSON.parse(text + decoder.decode());
  } finally { reader.releaseLock(); }
}
function shortField(value, min, max) {
  return typeof value === 'string' && value.length >= min && value.length <= max;
}
function response(status, origin, body) {
  const headers = new Headers({
    'Content-Type':'application/json; charset=utf-8',
    'Cache-Control':'no-store',
    'X-Content-Type-Options':'nosniff',
    'Vary':'Origin'
  });
  if (origin) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    headers.set('Access-Control-Allow-Headers', 'Content-Type');
    headers.set('Access-Control-Max-Age', '600');
  }
  if (status === 429) headers.set('Retry-After','60');
  return new Response(status === 204 ? null : JSON.stringify(body), {status,headers});
}
// Diagnostics deliberately contain only fixed stage identifiers; no request data,
// webhook URL, tokens, IPs, secrets or upstream response bodies.
function error(status, origin, code) {
  if (status >= 500 && code) console.warn('contact failure:', code);
  return response(status, origin, code ? {ok:false, code} : {ok:false});
}
async function requestWithTimeout(url, options, ms=8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  // Workers compatibility date 2026-11-30 does not enable redirect:"error".
  // Manual mode never follows redirects. Both callers reject non-2xx responses,
  // so Turnstile credentials and Discord webhook requests cannot be forwarded.
  try { return await fetch(url, {...options,signal:controller.signal,redirect:'manual'}); }
  finally { clearTimeout(timer); }
}
export default {
  async fetch(request, env, ctx) {
    const pathname = new URL(request.url).pathname;
    if (pathname === '/news') return handleNews(request, env, ctx);
    if (pathname === '/vods' || pathname.startsWith('/vods/')) return handleVods(request, env);
    const origin = request.headers.get('Origin') || '';
    const allow = new Set(clean(env.ALLOWED_ORIGINS).split(',').map(v=>v.trim()).filter(Boolean));
    if (!allow.has(origin)) return error(403, null);
    const url = new URL(request.url);
    if (url.pathname !== '/contact') return error(404, origin);
    if (request.method === 'OPTIONS') return response(204, origin, null);
    if (request.method !== 'GET' && request.method !== 'POST') return error(405, origin);
    const webhook = webhookURL(env.DISCORD_WEBHOOK);
    const ready = !!webhook && !!clean(env.TURNSTILE_SECRET) &&
      typeof env.CONTACT_LIMITER?.limit === 'function' && typeof env.GLOBAL_LIMITER?.limit === 'function';
    if (!ready) return error(503, origin, 'CONTACT_CONFIG');
    // Readiness exposes no secrets and sends no Discord message.
    if (request.method === 'GET') return response(200, origin, {ok:true, ready:true});
    if (!(request.headers.get('Content-Type') || '').toLowerCase().startsWith('application/json')) return error(415, origin);
    const ip = request.headers.get('CF-Connecting-IP');
    if (!ip) return error(403, origin);
    let data;
    try { data = await readLimited(request); } catch { return error(400, origin); }
    if (!data || typeof data !== 'object' || Array.isArray(data)) return error(400, origin);
    const name=clean(data.name), reply=clean(data.reply), message=clean(data.message), token=clean(data.token);
    if (clean(data.website) || !shortField(name,2,120) || !shortField(reply,6,160) ||
      !validReply(reply) || !shortField(message,10,1800) || !shortField(token,1,2048)) return error(400, origin);
    try {
      const perIP = await env.CONTACT_LIMITER.limit({key:ip});
      if (!perIP.success) return error(429, origin);
    } catch { return error(503, origin, 'RATE_IP'); }
    try {
      const validation = await requestWithTimeout('https://challenges.cloudflare.com/turnstile/v0/siteverify',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({secret:env.TURNSTILE_SECRET,response:token,remoteip:ip})
      });
      if (!validation.ok) return error(503, origin, 'TURNSTILE_HTTP');
      const result = await validation.json();
      if (!result || typeof result !== 'object') return error(503, origin, 'TURNSTILE_RESPONSE');
      const codes = Array.isArray(result['error-codes']) ? result['error-codes'] : [];
      if (codes.includes('invalid-input-secret') || codes.includes('missing-input-secret')) return error(503, origin, 'TURNSTILE_CONFIG');
      if (codes.includes('internal-error')) return error(503, origin, 'TURNSTILE_SERVICE');
      if (result.success !== true || result.hostname !== new URL(origin).hostname || result.action !== 'contact') return error(403, origin, 'TURNSTILE_REJECTED');
    } catch { return error(503, origin, 'TURNSTILE_IO'); }
    // Only verified submissions consume the shared quota.
    try {
      const global = await env.GLOBAL_LIMITER.limit({key:'contact'});
      if (!global.success) return error(429, origin);
    } catch { return error(503, origin, 'RATE_GLOBAL'); }
    // Do not log submissions or secrets. Disable every kind of Discord mention.
    const payload = {
      username:'Formulario de contacto Eskrotos HUB',
      avatar_url:'https://cdn.discordapp.com/avatars/340251504822845442/cafb222820fb1f2c7c5c4456162bdb19.png?size=4096',
      allowed_mentions:{parse:[],users:[],roles:[],replied_user:false},
      embeds:[{
        title:'Nueva consulta comercial',
        color:0xC03F13,
        fields:[{name:'Nombre / Empresa',value:name},{name:'Correo o teléfono',value:reply}],
        description:message,
        timestamp:new Date().toISOString(),
        footer:{text:'Formulario del Media Kit'}
      }]
    };
    try {
      const sent = await requestWithTimeout(webhook,{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify(payload)
      });
      if (sent.status === 429) return error(429, origin);
      if (!sent.ok) return error(502, origin, 'DISCORD_HTTP');
      return response(200, origin, {ok:true});
    } catch { return error(502, origin, 'DISCORD_IO'); }
  }
};