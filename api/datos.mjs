/* Almacén de las copias cifradas. Aquí solo llegan datos ilegibles: la clave no sale del Mac ni del iPhone.
 * GET /api/datos?f=excel|pp   (cabecera x-tag con la última versión conocida: responde 204 si no hay cambios)
 * PUT /api/datos?f=excel|pp   (cuerpo: el archivo ya cifrado)
 * El primer PUT registra la clave de acceso; a partir de ahí, cualquier otra se rechaza. */
import { get, put } from '@vercel/blob';
import { createHash, timingSafeEqual } from 'node:crypto';

const MAX = 4.3e6, KINDS = ['excel', 'pp'], OPT = { access: 'private' };
const say = (status, error) => Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });
const sha = t => createHash('sha256').update(t).digest('hex');
const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
let owner = null; // huella de la clave registrada, para no leerla en cada petición

async function registered() {
  if (!owner) { const r = await get('acceso.txt', { ...OPT, useCache: false }); owner = r && r.stream ? (await new Response(r.stream).text()).trim() : null; }
  return owner;
}

async function handle(req) {
  const f = new URL(req.url, 'http://x').searchParams.get('f'), token = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
  if (!KINDS.includes(f)) return say(400, 'archivo');
  if (!/^[0-9a-f]{64}$/.test(token)) return say(401, 'clave');
  const known = await registered(), mine = sha(token);
  if (known && !same(known, mine)) return say(403, 'clave');

  if (req.method === 'GET') {
    if (!known) return say(404, 'vacio');
    const tag = req.headers.get('x-tag') || undefined, r = await get(f + '.bin', { ...OPT, useCache: false, ifNoneMatch: tag });
    if (!r) return say(404, 'vacio');
    if (r.statusCode === 304) return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
    return new Response(r.stream, { headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'x-tag': r.blob.etag } });
  }

  if (+(req.headers.get('content-length') || 0) > MAX) return say(413, 'grande');
  const b = Buffer.from(await req.arrayBuffer());
  if (b.length > MAX) return say(413, 'grande');
  if (b.subarray(0, 4).toString() !== 'VP1 ') return say(400, 'formato');
  if (!known) {
    // Sin sobrescribir: si dos llegan a la vez, solo se registra una.
    try { await put('acceso.txt', mine, { ...OPT, contentType: 'text/plain' }); owner = mine; }
    catch (e) { owner = null; if (await registered() !== mine) { if (owner) return say(403, 'clave'); throw e; } }
  }
  await put(f + '.bin', b, { ...OPT, allowOverwrite: true, contentType: 'application/octet-stream', cacheControlMaxAge: 60 });
  return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
}
async function safe(req) {
  try { return await handle(req); }
  catch (e) { console.error(e); return say(503, /token|store|credential|access|oidc/i.test(e.name + e.message) ? 'almacen' : 'fallo'); }
}
export const GET = safe, PUT = safe;
