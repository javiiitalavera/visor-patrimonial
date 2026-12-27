/* Visor Patrimonial v5.0 — sincronización con el Mac.
 * Baja las copias cifradas y las abre aquí. De la clave salen tres: una cifra, otra detecta cambios y la tercera da acceso
 * al almacén, que solo conoce esa última. Formato: «VP1 iv mac\n» + AES-256-CTR(gzip(nombre \n fecha \n archivo)). */
(function (root) {
  'use strict';
  const enc = new TextEncoder(), dec = new TextDecoder();
  const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''), un = s => Uint8Array.from(s.match(/../g) || [], x => parseInt(x, 16));
  const derive = async (use, key) => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(`visor-${use}:${key}`)));
  /** Acepta la clave pegada con espacios o saltos de línea. */
  const clean = t => { const m = String(t).replace(/\s+/g, '').toLowerCase().match(/^(?:visor-)?([0-9a-f]{64})$/); return m ? m[1] : null; };

  async function unpack(kind, key, b) {
    const nl = b.indexOf(10), head = nl > 0 && nl < 200 ? dec.decode(b.subarray(0, nl)).split(' ') : [];
    if (head[0] !== 'VP1' || !/^[0-9a-f]{32}$/.test(head[1]) || !/^[0-9a-f]{64}$/.test(head[2])) throw new Error('formato');
    const ct = b.subarray(nl + 1), pre = enc.encode(`${kind}\n${head[1]}\n`), msg = new Uint8Array(pre.length + ct.length); msg.set(pre); msg.set(ct, pre.length);
    const mk = await crypto.subtle.importKey('raw', await derive('mac', key), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    if (!await crypto.subtle.verify('HMAC', mk, un(head[2]), msg)) throw new Error('clave');
    const ek = await crypto.subtle.importKey('raw', await derive('enc', key), 'AES-CTR', false, ['decrypt']);
    const z = await crypto.subtle.decrypt({ name: 'AES-CTR', counter: un(head[1]), length: 128 }, ek, ct);
    const p = new Uint8Array(await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    const a = p.indexOf(10), c = p.indexOf(10, a + 1); return { name: dec.decode(p.subarray(0, a)), at: +dec.decode(p.subarray(a + 1, c)) * 1000, bytes: p.slice(c + 1) };
  }
  /** null: no hay nada nuevo. Lanza 'clave', 'vacio', 'almacen' o 'red'. */
  async function pull(kind, key, tag) {
    let r; try { r = await fetch('api/datos?f=' + kind, { cache: 'no-store', credentials: 'omit', headers: { Authorization: 'Bearer ' + hex(await derive('token', key)), ...(tag ? { 'x-tag': tag } : {}) } }); } catch { throw new Error('red'); }
    if (r.status === 204) return null;
    if (!r.ok) throw new Error({ 401: 'clave', 403: 'clave', 404: 'vacio', 503: 'almacen' }[r.status] || 'red');
    let b; try { b = new Uint8Array(await r.arrayBuffer()); } catch { throw new Error('red'); }
    return { ...await unpack(kind, key, b), tag: r.headers.get('x-tag') };
  }
  root.VisorSync = { clean, pull, unpack, possible: !!(root.crypto && crypto.subtle && root.DecompressionStream) };
})(window);
