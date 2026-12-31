/* Visor Patrimonial v4.4 — lector de Portfolio Performance.
 * Admite todos sus formatos: XML, XML con id, .portfolio (binario o XML comprimido) y los dos con contraseña.
 * read() devuelve el contenido tal cual; compact() lo pasa a euros y lo reduce a lo que usa la app. */
(function (root) {
  'use strict';
  const td = new TextDecoder(), iso = d => d.toISOString().slice(0, 10), epoch = n => iso(new Date(n * 864e5));
  const AMOUNT = 100, SHARE = 1e8, QUOTE = 1e8;

  /* ── Reconocer el archivo ── */
  const starts = (b, s) => [...s].every((c, i) => b[i] === c.charCodeAt(0));
  function zipEntries(b) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength); let e = b.length - 22;
    while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) return [];
    const out = []; let p = v.getUint32(e + 16, true);
    for (let n = v.getUint16(e + 10, true); n > 0 && v.getUint32(p, true) === 0x02014b50; n--) {
      const nl = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true);
      out.push({ name: td.decode(b.subarray(p + 46, p + 46 + nl)), method: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), start: at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true) });
      p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    return out;
  }
  async function inflate(b, z) {
    const part = b.subarray(z.start, z.start + z.size); if (!z.method) return part;
    return new Uint8Array(await new Response(new Blob([part]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  }
  /** 'excel', 'pp', 'pp-clave' o null. */
  function detect(b) {
    if (starts(b, 'PORTFOLIO')) return 'pp-clave';
    if (starts(b, 'PPPBV1')) return 'pp';
    if (starts(b, 'PK')) { const n = zipEntries(b).map(z => z.name); return n.some(x => x.startsWith('xl/')) ? 'excel' : n.some(x => /^data/.test(x) || /\.(xml|portfolio)$/.test(x)) ? 'pp' : null; }
    if (b[0] === 0xD0 && b[1] === 0xCF) return 'excel';
    return /<client[\s>]/.test(td.decode(b.subarray(0, 600))) ? 'pp' : null;
  }
  async function decrypt(b, password) {
    const salt = Uint8Array.from([112, 67, 103, 107, -92, -125, -112, -95, -97, -114, 117, -56, -53, -69, -25, -28], x => x & 255);
    const m = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
    const k = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-1', salt, iterations: 65536 }, m, { name: 'AES-CBC', length: b[9] === 1 ? 256 : 128 }, false, ['decrypt']);
    let o; try { o = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-CBC', iv: b.subarray(10, 26) }, k, b.subarray(26))); } catch { throw new Error('clave'); }
    if (o[3] !== 1 && o[3] !== 2) throw new Error('clave');
    return o.slice(8);
  }
  async function read(b, password) {
    if (starts(b, 'PORTFOLIO')) b = await decrypt(b, password);
    if (starts(b, 'PK')) { const z = zipEntries(b); if (!z.length) throw new Error('El archivo de Portfolio Performance está incompleto.'); b = await inflate(b, z[0]); }
    const r = starts(b, 'PPPBV1') ? fromBinary(b.subarray(6)) : fromXml(td.decode(b));
    if (r.version < 25) throw new Error('Este archivo es de una versión muy antigua de Portfolio Performance. Ábrelo y guárdalo con la actual.');
    return r;
  }

  /* ── XML (XStream). Cada objeto se escribe una vez; las demás son un atributo «reference». ── */
  function fromXml(text) {
    const doc = new DOMParser().parseFromString(text, 'text/xml'), top = doc.documentElement;
    if (!top || top.nodeName !== 'client') throw new Error('Este XML no es de Portfolio Performance.');
    const byId = new Map(), index = new Map();
    if (top.hasAttribute('id')) doc.querySelectorAll('[id]').forEach(e => byId.set(e.getAttribute('id'), e));
    const nth = (e, name, n) => {
      let m = index.get(e); if (!m) { m = {}; for (const c of e.children) (m[c.nodeName] || (m[c.nodeName] = [])).push(c); index.set(e, m); }
      return m[name] && m[name][n];
    };
    function real(e) {
      for (let k = 0; e && k < 20; k++) {
        const r = e.getAttribute('reference'); if (r === null) return e;
        if (byId.has(r)) { e = byId.get(r); continue; }
        let t = r[0] === '/' ? doc : e;
        for (const s of r.split('/')) { if (!s || !t) continue; if (s === '..') t = t.parentNode; else { const q = /^(.+?)(?:\[(\d+)\])?$/.exec(s); t = nth(t, q[1], q[2] ? q[2] - 1 : 0); } }
        e = t;
      }
      return e || null;
    }
    const kid = (e, n) => { const c = e && nth(e, n, 0); return c ? real(c) : null; };
    const txt = (e, n) => { const c = kid(e, n); return c ? c.textContent : null; }, int = (e, n) => { const t = txt(e, n); return t === null ? 0 : Number(t); };
    const list = (e, n) => { const c = kid(e, n); return c ? [...c.children].map(real).filter(Boolean) : []; };
    const V = int(top, 'version'), fs = V <= 25 ? 1000 : V <= 48 ? 100 : 1, fq = V <= 29 ? 1e6 : V <= 48 ? 1e4 : 1;
    const sIx = new Map(), aIx = new Map(), pIx = new Map();
    const securities = list(top, 'securities').map((s, i) => {
      sIx.set(s, i); const last = kid(s, 'latest'), at = {};
      list(kid(s, 'attributes'), 'map').forEach(e => { const [k, v] = e.children; if (k && v) at[k.textContent] = v.textContent; });
      return { name: txt(s, 'name'), cur: txt(s, 'currencyCode'), target: txt(s, 'targetCurrencyCode'), isin: txt(s, 'isin'), tic: txt(s, 'tickerSymbol'), ter: Number(at.ter) || null, retired: txt(s, 'isRetired') === 'true',
        prices: list(s, 'prices').map(p => [p.getAttribute('t'), p.getAttribute('v') * fq]).filter(p => p[0]), latest: last && last.getAttribute('t') ? [last.getAttribute('t'), last.getAttribute('v') * fq] : null };
    });
    const A = list(top, 'accounts'), F = list(top, 'portfolios'); A.forEach((a, i) => aIx.set(a, i)); F.forEach((p, i) => pIx.set(p, i));
    const units = t => list(t, 'units').map(u => { const a = kid(u, 'amount'), f = kid(u, 'forex'); return { type: u.getAttribute('type'), amount: Number(a.getAttribute('amount')), cur: a.getAttribute('currency'), fx: f ? Number(f.getAttribute('amount')) : null, fxCur: f ? f.getAttribute('currency') : null }; });
    const old = (t, k, type) => { const v = int(t, k); return v ? [{ type, amount: v, cur: txt(t, 'currencyCode') || txt(top, 'baseCurrency') || 'EUR', fx: null, fxCur: null }] : []; }; // archivos de antes de 2015
    const base = t => { const s = kid(t, 'security'); return { date: txt(t, 'date'), cur: txt(t, 'currencyCode'), amount: int(t, 'amount'), shares: int(t, 'shares') * fs, sec: s ? sIx.get(s) ?? null : null, note: txt(t, 'note'), units: units(t).concat(old(t, 'fees', 'FEE'), old(t, 'taxes', 'TAX')) }; };
    const tx = [];
    F.forEach((p, i) => list(p, 'transactions').forEach(t => {
      const type = txt(t, 'type'); if (type === 'TRANSFER_OUT') return;
      const o = { ...base(t), type, pf: i }; if (type === 'TRANSFER_IN') { o.type = 'TRANSFER'; const f = kid(kid(t, 'crossEntry'), 'portfolioFrom'); o.from = f ? pIx.get(f) ?? null : null; }
      tx.push(o);
    }));
    A.forEach((a, i) => list(a, 'transactions').forEach(t => { const x = kid(t, 'crossEntry'), f = x && kid(x, 'portfolio'); tx.push({ ...base(t), type: 'A_' + txt(t, 'type'), acc: i, pf: f ? pIx.get(f) ?? null : null }); }));
    const taxonomies = list(top, 'taxonomies').map(t => {
      const nodes = []; const walk = (c, parent) => { const n = nodes.push({ name: txt(c, 'name'), color: txt(c, 'color'), parent, as: list(c, 'assignments').map(a => { const v = kid(a, 'investmentVehicle'); return { sec: sIx.get(v) ?? null, acc: aIx.get(v) ?? null, w: int(a, 'weight') / 10000 }; }) }) - 1; list(c, 'children').forEach(k => walk(k, n)); };
      const r = kid(t, 'root'); if (r) walk(r, null); return { name: txt(t, 'name'), nodes };
    });
    return { version: V, base: txt(top, 'baseCurrency') || 'EUR', securities, accounts: A.map(a => ({ name: txt(a, 'name'), cur: txt(a, 'currencyCode'), retired: txt(a, 'isRetired') === 'true' })), portfolios: F.map(p => ({ name: txt(p, 'name'), retired: txt(p, 'isRetired') === 'true' })), tx, taxonomies };
  }

  /* ── Binario (Protocol Buffers). Números de campo según client.proto. ── */
  function fields(b) {
    const o = {}; let p = 0;
    const varint = () => { let v = 0, m = 1, c, n = 0; const s = p; do { c = b[p++]; v += (c & 127) * m; m *= 128; n++; } while (c & 128); if (n < 10) return v; let g = 0n; for (let i = 0; i < n; i++) g |= BigInt(b[s + i] & 127) << BigInt(7 * i); return Number(BigInt.asIntN(64, g)); };
    while (p < b.length) {
      const k = varint(), f = Math.floor(k / 8), w = k % 8; let v;
      if (w === 0) v = varint(); else if (w === 2) { const n = varint(); v = b.subarray(p, p + n); p += n; } else if (w === 1) { v = new DataView(b.buffer, b.byteOffset + p, 8).getFloat64(0, true); p += 8; } else if (w === 5) p += 4; else throw new Error('No he podido leer el archivo de Portfolio Performance.');
      (o[f] || (o[f] = [])).push(v);
    }
    return o;
  }
  function fromBinary(b) {
    const C = fields(b), all = (o, f) => o[f] || [], str = (o, f) => o[f] ? td.decode(o[f][0]) : null, num = (o, f) => o[f] ? o[f][0] : 0, sub = (o, f) => o[f] ? fields(o[f][0]) : null;
    const sIx = {}, aIx = {}, pIx = {}, S = all(C, 2).map(fields), A = all(C, 3).map(fields), F = all(C, 4).map(fields);
    S.forEach((s, i) => sIx[str(s, 1)] = i); A.forEach((a, i) => aIx[str(a, 1)] = i); F.forEach((p, i) => pIx[str(p, 1)] = i);
    const securities = S.map(s => {
      const l = sub(s, 16), at = {}; all(s, 17).map(fields).forEach(e => { const v = sub(e, 2); if (v) at[str(e, 1)] = v[5] ? v[5][0] : null; });
      return { name: str(s, 3), cur: str(s, 4), target: str(s, 5), isin: str(s, 7), tic: str(s, 8), ter: at.ter || null, retired: !!num(s, 20), prices: all(s, 13).map(x => { const p = fields(x); return [epoch(num(p, 1)), num(p, 2)]; }), latest: l ? [epoch(num(l, 1)), num(l, 2)] : null };
    });
    const T = ['BUY', 'SELL', 'DELIVERY_INBOUND', 'DELIVERY_OUTBOUND', 'TRANSFER', 'CASH', 'DEPOSIT', 'REMOVAL', 'DIVIDENDS', 'INTEREST', 'INTEREST_CHARGE', 'TAXES', 'TAX_REFUND', 'FEES', 'FEES_REFUND'], tx = [];
    all(C, 5).map(fields).forEach(t => {
      const type = T[num(t, 2)], ts = sub(t, 9) || {}, ix = (m, f) => t[f] ? m[str(t, f)] ?? null : null;
      const units = all(t, 15).map(fields).map(u => ({ type: ['GROSS_VALUE', 'TAX', 'FEE'][num(u, 1)], amount: num(u, 2), cur: str(u, 3), fx: u[4] ? num(u, 4) : null, fxCur: str(u, 5) }));
      const o = { date: new Date(num(ts, 1) * 1000).toISOString().slice(0, 16), cur: str(t, 10), amount: num(t, 11), shares: num(t, 12), sec: ix(sIx, 14), note: str(t, 13), units }, pf = ix(pIx, 4), acc = ix(aIx, 3);
      if (type === 'BUY' || type === 'SELL') tx.push({ ...o, type, pf }, { ...o, type: 'A_' + type, acc, pf, units: [] });
      else if (type.startsWith('DELIVERY')) tx.push({ ...o, type, pf });
      else if (type === 'TRANSFER') tx.push({ ...o, type, pf: ix(pIx, 6), from: pf });
      else if (type === 'CASH') { const g = units.find(u => u.type === 'GROSS_VALUE' && u.fx !== null); tx.push({ ...o, type: 'A_TRANSFER_OUT', acc, pf: null }, { ...o, type: 'A_TRANSFER_IN', acc: ix(aIx, 5), pf: null, units: [], ...(g ? { amount: g.fx, cur: g.fxCur } : {}) }); }
      else tx.push({ ...o, type: 'A_' + (type === 'DIVIDENDS' && o.sec === null ? 'INTEREST' : type), acc, pf: null });
    });
    const taxonomies = all(C, 8).map(fields).map(t => {
      const c = all(t, 5).map(fields), ids = c.map(x => str(x, 1));
      return { name: str(t, 2), nodes: c.map(x => ({ name: str(x, 3), color: str(x, 5), parent: x[2] ? ids.indexOf(str(x, 2)) : null, as: all(x, 9).map(fields).map(a => ({ sec: sIx[str(a, 1)] ?? null, acc: aIx[str(a, 1)] ?? null, w: num(a, 2) / 10000 })) })) };
    });
    return { version: num(C, 1), base: str(C, 12) || 'EUR', securities, accounts: A.map(a => ({ name: str(a, 2), cur: str(a, 3), retired: !!num(a, 5) })), portfolios: F.map(p => ({ name: str(p, 2), retired: !!num(p, 4) })), tx, taxonomies };
  }

  /* ── Divisas ── */
  /** Divisas y fecha desde la que hacen falta cambios. */
  function needs(r) {
    const c = new Set(), from = r.tx.reduce((a, t) => t.date < a ? t.date : a, '9999').slice(0, 10), used = new Set(r.tx.map(t => t.sec));
    r.securities.forEach((s, i) => { if (s.cur && used.has(i)) c.add(s.cur); }); r.accounts.forEach(a => c.add(a.cur)); r.tx.forEach(t => c.add(t.cur)); c.delete(r.base); c.delete(null); c.delete(undefined); c.delete('');
    return { cur: [...c], from };
  }
  const MINOR = { GBX: ['GBP', 100], ZAC: ['ZAR', 100], ILA: ['ILS', 100] };
  /** Cambios oficiales del BCE (los mismos que usa Portfolio Performance). Solo se piden divisas y fechas. */
  async function fetchRates(n, base) {
    if (!n.cur.length) return {};
    const want = [...new Set(n.cur.map(c => MINOR[c] ? MINOR[c][0] : c))].filter(c => c !== base), out = {}, y0 = +n.from.slice(0, 4), y1 = new Date().getFullYear();
    want.forEach(c => out[c] = []); if (!want.length) return out;
    for (let y = y0; y <= y1; y += 4) {
      const a = y === y0 ? iso(new Date(Date.parse(n.from) - 10 * 864e5)) : `${y}-01-01`, b = `${Math.min(y + 3, y1)}-12-31`;
      const j = await fetch(`https://api.frankfurter.dev/v1/${a}..${b}?base=${base}&symbols=${want.join()}`, { credentials: 'omit', referrerPolicy: 'no-referrer' }).then(x => { if (!x.ok) throw new Error('cambios'); return x.json(); });
      Object.keys(j.rates).sort().forEach(d => { for (const c in j.rates[d]) out[c] && out[c].push([d, j.rates[d][c]]); });
    }
    return out;
  }
  const upTo = (a, d) => { let lo = 0, hi = a.length; while (lo < hi) { const m = lo + hi >> 1; if (a[m][0] <= d) lo = m + 1; else hi = m; } return a[lo - 1] || a[0] || null; };
  function converter(r, rates) {
    const own = {}; // cambios anotados en tus propias operaciones, por si no hay conexión
    r.tx.forEach(t => t.units.forEach(u => { if (!u.fx || !u.fxCur || !u.amount) return; const d = t.date.slice(0, 10), put = (c, v) => (own[c] || (own[c] = [])).push([d, v]); if (u.cur === r.base) put(u.fxCur, u.fx / u.amount); else if (u.fxCur === r.base) put(u.cur, u.amount / u.fx); }));
    for (const c in own) own[c].sort((a, b) => a[0] < b[0] ? -1 : 1);
    const missing = new Set(), local = new Set();
    const rate = (c, d) => {
      if (!c || c === r.base) return 1; const m = MINOR[c]; if (m) return rate(m[0], d) * m[1];
      const a = rates[c] && rates[c].length ? rates[c] : own[c]; if (a !== rates[c]) local.add(c); const x = a && upTo(a, d); if (!x) { missing.add(c); return NaN; } return x[1];
    };
    const has = c => { const k = MINOR[c] ? MINOR[c][0] : c; return !k || k === r.base || !!((rates[k] && rates[k].length) || own[k]); };
    return { to: (v, c, d) => v / rate(c, d), has, missing, local };
  }

  /* ── Reducir ── */
  const eom = (y, m) => iso(new Date(Date.UTC(y, m, 0)));
  const priceAt = (s, d) => { const h = s.prices, last = h.at(-1); if (s.latest && (!last || (d >= s.latest[0] && s.latest[0] >= last[0]))) return s.latest; return last ? (last[0] <= d ? last : upTo(h, d)) : null; };
  function compact(r, rates, today = iso(new Date())) {
    const fx = converter(r, rates), D = d => d.slice(0, 10), used = new Set(r.tx.filter(t => t.sec !== null && t.sec !== undefined).map(t => t.sec));
    r.securities.forEach(s => s.prices.sort((a, b) => a[0] < b[0] ? -1 : 1));
    const first = needs(r).from, months = []; { let y = +first.slice(0, 4), m = +first.slice(5, 7); for (;;) { const e = eom(y, m); if (e >= today) break; months.push(e.slice(0, 7)); if (++m > 12) { m = 1; y++; } if (months.length > 900) break; } }
    const keep = [], map = {};
    r.securities.forEach((s, i) => { if (s.target) return; if (used.has(i) || (s.prices.length > 200 && !s.retired && fx.has(s.cur))) { map[i] = keep.length; keep.push(i); } });
    const val = (s, d) => { const p = priceAt(s, d); if (!p) return null; const v = fx.to(p[1] / QUOTE, s.cur, d); return isFinite(v) ? +v.toPrecision(8) : null; };
    const sec = keep.map(i => { const s = r.securities[i], p = priceAt(s, today); return { n: s.name || s.isin || s.tic || 'Sin nombre', isin: s.isin, tic: s.tic, cur: s.cur, ter: s.ter, idx: !used.has(i), pc: p ? p[1] / QUOTE : null, pd: p ? p[0] : null, p: val(s, today), h0: s.prices[0] ? s.prices[0][0] : null, h: months.map(m => { const e = eom(+m.slice(0, 4), +m.slice(5)); const d0 = s.prices[0] ? s.prices[0][0] : s.latest ? s.latest[0] : null; return d0 && d0 > e ? null : val(s, e); }) }; });
    const un = (t, k) => t.units.filter(u => u.type === k).reduce((a, u) => a + fx.to(u.amount, u.cur, D(t.date)), 0) / AMOUNT, r2 = v => Math.round(v * 100) / 100;
    const tx = r.tx.filter(t => D(t.date) <= today && !/^A_(BUY|SELL|TRANSFER_IN|TRANSFER_OUT|DEPOSIT|REMOVAL)$/.test(t.type)).map(t => ({ d: t.date.slice(0, 16), t: t.type, ...(t.sec !== null && t.sec !== undefined ? { s: map[t.sec] } : {}), ...(t.pf !== null && t.pf !== undefined ? { f: t.pf } : {}), ...(t.from !== undefined ? { o: t.from } : {}), ...(t.acc !== undefined ? { a: t.acc } : {}), ...(t.shares ? { q: t.shares / SHARE } : {}), v: r2(fx.to(t.amount, t.cur, D(t.date)) / AMOUNT), ...(un(t, 'FEE') ? { c: r2(un(t, 'FEE')) } : {}), ...(un(t, 'TAX') ? { x: r2(un(t, 'TAX')) } : {}) }));
    const PLUS = /^A_(DEPOSIT|INTEREST|DIVIDENDS|FEES_REFUND|TAX_REFUND|SELL|TRANSFER_IN)$/;
    const bal = r.accounts.map((a, i) => r2(fx.to(r.tx.filter(t => t.acc === i && D(t.date) <= today).reduce((x, t) => x + (PLUS.test(t.type) ? t.amount : -t.amount), 0), a.cur, today) / AMOUNT));
    const order = t => /^(BUY|DELIVERY_INBOUND)$/.test(t.t) ? 1 : t.t === 'TRANSFER' ? 2 : 3, hour = t => t.d.slice(11) && t.d.slice(11) !== '00:00';
    tx.sort((a, b) => D(a.d) !== D(b.d) ? (a.d < b.d ? -1 : 1) : hour(a) && hour(b) ? (a.d < b.d ? -1 : a.d > b.d ? 1 : 0) : order(a) - order(b));
    const dr = daily(keep.map(i => r.securities[i]), sec, tx, r.portfolios.length, months, today, fx);
    return { v: 1, base: r.base, today, months, sec, tx, dr, ports: r.portfolios.map(p => p.name), accts: r.accounts.map((a, i) => ({ n: a.name, cur: a.cur, bal: bal[i] })), missing: [...fx.missing], local: [...fx.local],
      tax: r.taxonomies.map(t => ({ n: t.name, c: t.nodes.map(c => ({ n: c.name, k: c.color, p: c.parent, a: c.as.filter(x => x.sec !== null && map[x.sec] !== undefined && x.w > 0).map(x => [map[x.sec], x.w]) })) })) };
  }

  /** Rentabilidad de cada mes por cartera, encadenando la de cada día como Portfolio Performance: lo que entra cuenta desde
   *  el principio del día y lo que sale, hasta el final. Sin historial de precios, se une lo pagado en unas operaciones con otras. */
  function daily(S, sec, tx, nf, months, today, fx) {
    const N = d => Date.parse(d) / 864e5, day0 = tx.length ? N(tx[0].d.slice(0, 10)) : 0, end = N(today), G = [...months, today.slice(0, 7) + '*'], ix = new Map(G.map((g, k) => [g.slice(0, 7), k]));
    const byDay = new Map(), knots = {}; tx.forEach(t => {
      if (t.s === undefined || sec[t.s].idx) return; const d = N(t.d.slice(0, 10)); byDay.has(d) ? byDay.get(d).push(t) : byDay.set(d, [t]);
      if (t.q && /^(BUY|SELL|DELIVERY)/.test(t.t)) { const p = (t.v - (/^(BUY|DELIVERY_IN)/.test(t.t) ? 1 : -1) * ((t.c || 0) + (t.x || 0))) / t.q; if (p > 0) (knots[t.s] || (knots[t.s] = [])).push([d, p]); }
    });
    const P = S.map((s, i) => {
      if (sec[i].idx) return null; const h = s.prices.map(p => [N(p[0]), p[1] / QUOTE]), l = s.latest && [N(s.latest[0]), s.latest[1] / QUOTE]; if (l && (!h.length || l[0] >= h.at(-1)[0])) h.push(l);
      const K = (knots[i] || []).filter(k => !h.length || k[0] < h[0][0]); if (h.length) K.push([h[0][0], fx.to(h[0][1], s.cur, iso(new Date(h[0][0] * 864e5)))]); let a = 0, b = 0;
      return (d, ds) => { if (h.length && d >= h[0][0]) { while (a + 1 < h.length && h[a + 1][0] <= d) a++; return fx.to(h[a][1], s.cur, ds); } if (!K.length) return 0; while (b + 1 < K.length && K[b + 1][0] <= d) b++; const x = K[b], y = K[b + 1]; return d <= x[0] || !y ? x[1] : x[1] + (y[1] - x[1]) * (d - x[0]) / (y[0] - x[0]); };
    });
    const Q = Array.from({ length: nf }, () => new Map()), V = Array(nf).fill(0), out = Q.map(() => Array(G.length).fill(null)), add = (f, s, q) => { const n = (Q[f].get(s) || 0) + q; Math.abs(n) < 1e-7 ? Q[f].delete(s) : Q[f].set(s, n); };
    for (let d = day0; d <= end; d++) {
      const ds = iso(new Date(d * 864e5)), k = ix.get(ds.slice(0, 7)), px = {}, price = s => px[s] ?? (px[s] = P[s](d, ds) || 0), I = Array(nf).fill(0), O = Array(nf).fill(0), div = [];
      (byDay.get(d) || []).forEach(t => { switch (t.t) {
        case 'BUY': case 'DELIVERY_INBOUND': add(t.f, t.s, t.q || 0); I[t.f] += t.v; break; case 'SELL': case 'DELIVERY_OUTBOUND': add(t.f, t.s, -(t.q || 0)); O[t.f] += t.v; break;
        case 'TRANSFER': { const v = (t.q || 0) * price(t.s); add(t.f, t.s, t.q || 0); add(t.o, t.s, -(t.q || 0)); I[t.f] += v; O[t.o] += v; break; } default: div.push(t); } });
      div.forEach(t => { const f = Q.reduce((a, q, j) => (q.get(t.s) || 0) > (a < 0 ? 0 : Q[a].get(t.s) || 0) ? j : a, -1); if (f >= 0) O[f] += /^A_(DIVIDENDS|FEES_REFUND|TAX_REFUND)$/.test(t.t) ? t.v : /^A_(FEES|TAXES)$/.test(t.t) ? -t.v : 0; });
      for (let f = 0; f < nf; f++) { const base = V[f] + I[f]; let v = 0; Q[f].forEach((q, s) => v += q * price(s)); if (base > .5) out[f][k] = (1 + (out[f][k] || 0)) * (v + O[f]) / base - 1; V[f] = v; }
    }
    return out.map(a => a.map(x => x === null ? null : +x.toFixed(7)));
  }

  /* ── Posiciones ── */
  function irr(flows) {
    if (!flows.some(f => f[1] < 0) || !flows.some(f => f[1] > 0)) return null;
    const t0 = Date.parse(flows[0][0]), F = flows.map(([d, v]) => [(Date.parse(d) - t0) / 864e5 / 365, v]); if (F.at(-1)[0] < 30 / 365) return null; // en menos de un mes, anualizar engaña
    const f = r => F.reduce((a, [t, v]) => a + v / Math.pow(1 + r, t), 0); let lo = -0.999, hi = 10; if (f(lo) * f(hi) > 0) return null;
    for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; if (f(lo) * f(m) <= 0) hi = m; else lo = m; }
    return (lo + hi) / 2;
  }
  /** Coste FIFO por cartera, con comisiones e impuestos de compra, igual que Portfolio Performance. */
  function positions(m) {
    const P = m.sec.map((s, i) => ({ i, lots: [], buys: 0, sells: 0, div: 0, divNet: 0, fee: 0, tax: 0, other: 0, flows: [], tx: [], short: false }));
    m.tx.forEach(t => {
      const p = P[t.s]; if (!p || t.t === 'A_BUY' || t.t === 'A_SELL') return; p.tx.push(t); const day = t.d.slice(0, 10); p.fee += t.c || 0; p.tax += t.x || 0;
      const take = (owner, q, f) => { for (let k = 0; k < p.lots.length && q > 1e-9; k++) { const l = p.lots[k]; if (l.q <= 0 || (owner !== null && owner !== undefined && l.f !== owner)) continue; const n = Math.min(q, l.q), c = l.c * n / l.q; f(l, n, c, k); l.q -= n; l.c -= c; q -= n; } if (q > 1e-6) p.short = true; };
      switch (t.t) {
        case 'BUY': case 'DELIVERY_INBOUND': p.lots.push({ f: t.f, q: t.q || 0, c: t.v }); p.buys += t.v; p.flows.push([day, -t.v + (t.x || 0)]); break;
        case 'SELL': case 'DELIVERY_OUTBOUND': take(t.f, t.q || 0, () => {}); p.sells += t.v; p.flows.push([day, t.v + (t.x || 0)]); break;
        case 'TRANSFER': { const add = []; take(t.o, t.q || 0, (l, n, c) => add.push({ f: t.f, q: n, c })); p.lots.push(...add); break; }
        case 'A_DIVIDENDS': p.div += t.v + (t.x || 0); p.divNet += t.v; p.flows.push([day, t.v + (t.x || 0)]); break;
        case 'A_FEES': p.fee += t.v; p.other -= t.v; p.flows.push([day, -t.v]); break; case 'A_FEES_REFUND': p.fee -= t.v; p.other += t.v; p.flows.push([day, t.v]); break;
        case 'A_TAXES': p.tax += t.v; p.other -= t.v; break; case 'A_TAX_REFUND': p.tax -= t.v; p.other += t.v; break;
      }
    });
    return P.filter(p => p.tx.length && !m.sec[p.i].idx).map(p => {
      const s = m.sec[p.i], q = p.lots.reduce((a, l) => a + l.q, 0), open = q > 1e-7, cost = p.lots.reduce((a, l) => a + l.c, 0), value = open ? q * (s.p || 0) : 0, by = {};
      p.lots.forEach(l => { if (l.q > 1e-7) by[l.f] = (by[l.f] || 0) + l.q * (s.p || 0); });
      const done = p.sells + p.divNet + p.other - p.buys + cost, known = !open || !!s.p, gain = known ? value - cost : null, total = known ? gain + done : null; // sin precio no hay ganancia ni pérdida que calcular
      return { ...p, lots: undefined, s, q, open, cost, value, by, gain, gainPct: known && cost > 0 ? value / cost - 1 : null, total, done, totalPct: known && p.buys > 0 ? total / p.buys : null, irr: known ? irr(open && value ? [...p.flows, [m.today, value]] : p.flows) : null };
    }).sort((a, b) => b.value - a.value);
  }
  /** Lo que ha sumado o restado cada inversión en un año, en euros: valor final − inicial − lo aportado + dividendos.
   *  Por cartera y valor; `cash` es lo anotado en las cuentas de efectivo (intereses, opciones, divisa…). Llega hasta el mes `ym`. */
  function yearResult(m, y, ym = `${y}-12`) {
    const k0 = m.months.indexOf(`${y - 1}-12`), k1 = m.months.indexOf(ym), end = `${ym}-31T99`, from = `${y}`, L = {}; let cash = 0;
    const at = (f, s) => L[f + '|' + s] || (L[f + '|' + s] = { f, s, q0: 0, q1: 0, in: 0, div: 0 }), lastOf = {};
    m.tx.forEach(t => {
      if (t.d > end) return; const now = t.d >= from, move = (f, n, v) => { const o = at(f, t.s); if (!now) o.q0 += n; o.q1 += n; if (now) o.in += v; };
      if (t.s === undefined) { if (now) cash += /^A_(INTEREST|FEES_REFUND|TAX_REFUND)$/.test(t.t) ? t.v : /^A_(INTEREST_CHARGE|FEES|TAXES)$/.test(t.t) ? -t.v : 0; return; }
      switch (t.t) {
        case 'BUY': case 'DELIVERY_INBOUND': move(t.f, t.q || 0, t.v); lastOf[t.s] = t.f; break;
        case 'SELL': case 'DELIVERY_OUTBOUND': move(t.f, -(t.q || 0), -t.v); break;
        case 'TRANSFER': move(t.f, t.q || 0, t.v); move(t.o, -(t.q || 0), -t.v); lastOf[t.s] = t.f; break;
        default: if (now && lastOf[t.s] !== undefined) (Object.values(L).filter(o => o.s === t.s && o.q1 > 1e-7).sort((a, b) => b.q1 - a.q1)[0] || at(lastOf[t.s], t.s)).div += /^A_(DIVIDENDS|FEES_REFUND|TAX_REFUND)$/.test(t.t) ? t.v : /^A_(FEES|TAXES)$/.test(t.t) ? -t.v : 0;
      }
    });
    const G = {}, val = (s, q, p) => Math.abs(q) < 1e-7 ? 0 : p === null || p === undefined ? NaN : q * p;
    for (const o of Object.values(L)) {
      const S = m.sec[o.s], a = val(S, o.q0, k0 < 0 ? null : S.h[k0]), b = val(S, o.q1, k1 < 0 ? S.p : S.h[k1]), v = b - a - o.in + o.div;
      if (a === 0 && b === 0 && !o.in && !o.div) continue; const g = G[o.f] || (G[o.f] = { f: o.f, v: 0, items: [], gaps: 0 });
      if (isNaN(v)) { g.gaps++; continue; } g.v += v; g.items.push({ s: o.s, v });
    }
    return { groups: Object.values(G), cash };
  }
  /** Valor de cada cartera a fin de mes, para compararlo con el Excel. */
  function portfolioValues(m, ym) {
    const k = m.months.indexOf(ym); if (k < 0) return null; const end = ym + '-31T99', q = {};
    m.tx.forEach(t => { if (t.s === undefined || t.d > end || t.t.startsWith('A_')) return; const add = (f, n) => { const id = f + '|' + t.s; q[id] = (q[id] || 0) + n; }, n = t.q || 0;
      if (t.t === 'BUY' || t.t === 'DELIVERY_INBOUND') add(t.f, n); else if (t.t === 'TRANSFER') { add(t.f, n); add(t.o, -n); } else add(t.f, -n); });
    const out = m.ports.map(() => 0); for (const id in q) { const [f, s] = id.split('|'); if (out[f] !== undefined && Math.abs(q[id]) > 1e-7) out[f] += q[id] * (m.sec[s].h[k] || 0); }
    return out;
  }
  root.VisorPP = { detect, read, needs, fetchRates, compact, positions, portfolioValues, yearResult };
})(typeof window !== 'undefined' ? window : globalThis);
