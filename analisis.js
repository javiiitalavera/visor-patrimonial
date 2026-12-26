/* Visor Patrimonial v4.3 — análisis de las posiciones de Portfolio Performance. Solo números.
 * Trabaja con el valor de cada fin de mes más el de hoy, todo en euros. */
(function (root) {
  'use strict';
  const sum = a => a.reduce((x, y) => x + y, 0), mean = a => sum(a) / a.length;
  const sd = a => { const m = mean(a); return Math.sqrt(sum(a.map(x => (x - m) ** 2)) / (a.length - 1)); };
  const cov = (a, b) => { const x = mean(a), y = mean(b); return sum(a.map((v, i) => (v - x) * (b[i] - y))) / (a.length - 1); };
  const corr = (a, b) => { const s = sd(a) * sd(b); return s > 0 ? cov(a, b) / s : 0; };

  /** Tablas base: precio, títulos por cartera y dinero que entra o sale de cada valor en cada mes. */
  function build(m) {
    const M = m.months.length, grid = [...m.months, m.today.slice(0, 7) + '*'], at = d => { const k = m.months.indexOf(d.slice(0, 7)); return k < 0 ? M : k; };
    const day = k => k === M ? m.today : new Date(Date.UTC(+m.months[k].slice(0, 4), +m.months[k].slice(5), 0)).toISOString().slice(0, 10);
    const T = grid.map((_, k) => Date.parse(day(k)) / 864e5), px = [], est = [];
    m.sec.forEach((s, i) => {
      const p = [...s.h, s.p], e = p.map(() => false), first = p.findIndex(v => v !== null);
      if (first !== 0) {
        // Sin historial todavía: se usa lo que pagaste, uniendo unas operaciones con otras y con el primer precio.
        const knots = m.tx.filter(t => t.s === i && t.q && /^(BUY|SELL|DELIVERY)/.test(t.t)).map(t => [Date.parse(t.d.slice(0, 10)) / 864e5, (t.v - (/^(BUY|DELIVERY_IN)/.test(t.t) ? 1 : -1) * ((t.c || 0) + (t.x || 0))) / t.q]).filter(k => k[1] > 0 && (first < 0 || k[0] < T[first]));
        if (first > 0) knots.push([T[first], p[first]]);
        for (let k = 0; k < (first < 0 ? p.length : first) && knots.length; k++) {
          const j = knots.findIndex(n => n[0] > T[k]), a = knots[j < 0 ? knots.length - 1 : j - 1], b = j < 0 ? null : knots[j];
          p[k] = !a ? b[1] : !b ? a[1] : a[1] + (b[1] - a[1]) * (T[k] - a[0]) / (b[0] - a[0]); e[k] = true;
        }
      }
      px.push(p); est.push(e);
    });
    const Q = {}, F = {}, DV = {}; // por «cartera|valor»
    const row = (o, id) => o[id] || (o[id] = Array(M + 1).fill(0));
    m.tx.forEach(t => {
      if (t.s === undefined || m.sec[t.s].idx) return; const k = at(t.d), id = (t.f ?? '-') + '|' + t.s, q = t.q || 0;
      if (t.t === 'BUY' || t.t === 'DELIVERY_INBOUND') { row(Q, id)[k] += q; row(F, id)[k] += t.v; }
      else if (t.t === 'SELL' || t.t === 'DELIVERY_OUTBOUND') { row(Q, id)[k] -= q; row(F, id)[k] -= t.v; }
      else if (t.t === 'TRANSFER') { const o = (t.o ?? '-') + '|' + t.s, v = q * (px[t.s][k] || 0); row(Q, id)[k] += q; row(F, id)[k] += v; row(Q, o)[k] -= q; row(F, o)[k] -= v; }
      else if (/^A_(DIVIDENDS|FEES_REFUND|TAX_REFUND)$/.test(t.t)) row(DV, t.s)[k] += t.v; else if (/^A_(FEES|TAXES)$/.test(t.t)) row(DV, t.s)[k] -= t.v;
    });
    for (const id in Q) for (let k = 1; k <= M; k++) { Q[id][k] += Q[id][k - 1]; if (Math.abs(Q[id][k]) < 1e-7) Q[id][k] = 0; }
    // Los dividendos no dicen en qué cartera están: van a la que más títulos tiene ese mes.
    const div = {}; for (const s in DV) { const ids = Object.keys(Q).filter(id => id.split('|')[1] === s); DV[s].forEach((v, k) => { if (!v || !ids.length) return; const j = ids.reduce((a, b) => (Q[b][Math.max(0, k - 1)] + Q[b][k]) > (Q[a][Math.max(0, k - 1)] + Q[a][k]) ? b : a); row(div, j)[k] += v; }); }
    return { m, M, grid, T, px, est, Q, F, div };
  }

  /** Rentabilidad mensual de un conjunto (Dietz: el dinero del mes entra a mitad de mes). */
  function series(B, pick) {
    const V = Array(B.M + 1).fill(0), E = V.slice(), F = V.slice();
    for (const id in B.Q) { const [f, s] = id.split('|'); if (!pick(f, +s)) continue; for (let k = 0; k <= B.M; k++) { const v = B.Q[id][k] * (B.px[s][k] || 0); V[k] += v; if (B.est[s][k]) E[k] += v; F[k] += (B.F[id] ? B.F[id][k] : 0) - (B.div[id] ? B.div[id][k] : 0); } }
    const r = V.map((v, k) => { const p = k ? V[k - 1] : 0, base = p + F[k] / 2; return base > 1 && (p > 0 || F[k] > 0) ? (v - p - F[k]) / base : null; });
    return { V, F, r, E };
  }
  /** Primer mes de una ventana de n meses que acaba hoy. El mes en curso cuenta como uno a partir del día 15. */
  const start = (B, n) => Math.max(0, B.M - n + (+B.m.today.slice(8) >= 15 ? 1 : 0));
  /** Rentabilidad encadenada de los últimos n meses, anualizada si pasa de un año. */
  function trailing(B, r, n) {
    const a = start(B, n); if (B.M < n) return null; const x = r.slice(a); if (x[0] === null || x.some(v => v === null)) return null;
    const g = x.reduce((p, v) => p * (1 + v), 1), y = (B.T[B.M] - (a ? B.T[a - 1] : B.T[a] - 30)) / 365.25; return y > 1.15 ? Math.pow(g, 1 / y) - 1 : g - 1;
  }
  const benchReturns = (B, i) => B.px[i].map((v, k) => k && v !== null && B.px[i][k - 1] !== null && !B.est[i][k - 1] ? v / B.px[i][k - 1] - 1 : null);

  /** Lo que ha sumado o restado cada valor en los últimos n meses, en euros. */
  function contribution(B, n) {
    const a = start(B, n), by = {};
    for (const id in B.Q) { const s = id.split('|')[1], p = B.px[s], v0 = a ? B.Q[id][a - 1] * (p[a - 1] || 0) : 0, v1 = B.Q[id][B.M] * (p[B.M] || 0); let f = 0; for (let k = a; k <= B.M; k++) f += (B.F[id] ? B.F[id][k] : 0) - (B.div[id] ? B.div[id][k] : 0); by[s] = (by[s] || 0) + v1 - v0 - f; }
    return Object.entries(by).map(([s, v]) => ({ s: +s, v })).filter(x => Math.abs(x.v) >= .5).sort((x, y) => y.v - x.v);
  }

  /** El mismo dinero, en las mismas fechas, puesto en el índice elegido. */
  function versus(B, pos, bi, irr) {
    const p = B.px[bi], first = p.findIndex((v, k) => v !== null && !B.est[bi][k]); if (first < 0) return [];
    const price = d => { const t = Date.parse(d) / 864e5; if (t <= B.T[first]) return t >= B.T[first] - 31 ? p[first] : null; let k = B.T.findIndex(x => x >= t); if (k < 0) k = B.M; const a = k - 1, w = B.T[k] > B.T[a] ? (t - B.T[a]) / (B.T[k] - B.T[a]) : 1; return p[a] + (p[k] - p[a]) * w; };
    return pos.filter(q => q.i !== bi && q.flows.length).map(q => {
      let u = 0, ok = true; q.flows.forEach(([d, v]) => { const x = price(d); if (!x) ok = false; else u -= v / x; });
      if (!ok) return { q, ok }; const alt = u * p[B.M];
      return { q, ok, alt, diff: q.value - alt, mine: q.irr, theirs: alt > 0 ? irr([...q.flows, [B.m.today, alt]]) : null, years: (B.T[B.M] - Date.parse(q.flows[0][0]) / 864e5) / 365.25 };
    }).sort((a, b) => (b.diff ?? -1e12) - (a.diff ?? -1e12));
  }

  /** Rentabilidades mensuales de cada valor, solo con precios reales y meses completos. */
  function returns(B, s, n) {
    const o = []; for (let k = B.M - n; k < B.M; k++) { const p = B.px[s], a = k > 0 ? p[k - 1] : null, d = Object.keys(B.div).filter(id => id.split('|')[1] === String(s)).reduce((x, id) => { const q = B.Q[id][Math.max(0, k - 1)]; return x + (q > 0 ? B.div[id][k] / q : 0); }, 0); o.push(k > 0 && a > 0 && p[k] !== null && !B.est[s][k - 1] ? (p[k] + d) / a - 1 : null); }
    return o;
  }
  /** Mezcla con los pesos de hoy. Un mes cuenta si hay datos de al menos el 80 % del peso. */
  function blend(L) {
    const n = L.length ? L[0].r.length : 0, W = sum(L.map(x => x.w));
    return Array.from({ length: n }, (_, k) => { let w = 0, r = 0; L.forEach(x => { if (x.r[k] !== null) { w += x.w; r += x.w * x.r[k]; } }); return W > 0 && w / W >= .8 ? r / w : null; });
  }
  const both = (a, b) => { const x = [], y = []; a.forEach((v, i) => { if (v !== null && b[i] !== null) { x.push(v); y.push(b[i]); } }); return [x, y]; };
  function drawdown(r) { let v = 1, p = 1, d = 0; r.forEach(x => { v *= 1 + (x || 0); p = Math.max(p, v); d = Math.min(d, v / p - 1); }); return d; }

  function risk(B, pos, n = 36) {
    const T = sum(pos.map(p => p.value)), all = pos.filter(p => p.value > 0).map(p => ({ p, w: p.value / T, r: returns(B, p.i, n) })), L = all.filter(x => x.r.filter(v => v !== null).length >= 12), out = all.filter(x => !L.includes(x));
    if (!L.length) return null; const P = blend(L), full = P.filter(v => v !== null); if (full.length < 12) return null;
    L.forEach(x => { const [a, b] = both(x.r, P); x.c = x.w * cov(a, b); x.vol = sd(a) * Math.sqrt(12); const rest = L.filter(y => y !== x); if (rest.length) { const [c, d] = both(x.r, blend(rest)); x.rho = c.length >= 12 ? corr(c, d) : null; } else x.rho = null; });
    const S = sum(L.map(x => x.c)); L.forEach(x => { x.share = S > 0 ? x.c / S : 0; });
    const pairs = []; L.forEach((a, i) => L.slice(i + 1).forEach(b => { const [x, y] = both(a.r, b.r); if (x.length >= 18) pairs.push({ a, b, c: corr(x, y) }); }));
    return { L: L.sort((a, b) => b.share - a.share), out, months: full.length, vol: sd(full) * Math.sqrt(12), dd: drawdown(full), worst: Math.min(...full), pairs: pairs.sort((a, b) => b.c - a.c) };
  }

  const CRISIS = [['Covid, febrero y marzo de 2020', '2020-01', '2020-03'], ['Subida de tipos de 2022', '2021-12', '2022-09'], ['Aranceles, primavera de 2025', '2025-01', '2025-04']];
  /** Lo que le habría pasado a la cartera de hoy. Un valor sin precios entonces toma la media de su cartera. */
  function crises(B, pos) {
    const T = sum(pos.map(p => p.value)), main = p => Object.entries(p.by).sort((a, b) => b[1] - a[1])[0]?.[0];
    return CRISIS.map(([n, a, b]) => {
      const i = B.m.months.indexOf(a), j = B.m.months.indexOf(b); if (i < 0 || j < 0) return null;
      const L = pos.filter(p => p.value > 0).map(p => { const x = B.px[p.i], ok = x[i] > 0 && x[j] > 0 && !B.est[p.i][i]; return { p, w: p.value / T, g: main(p), r: ok ? x[j] / x[i] - 1 : null }; }), real = L.filter(x => x.r !== null), cover = sum(real.map(x => x.w)); if (cover < .4) return null;
      const avg = g => { const y = real.filter(x => g === null || x.g === g), w = sum(y.map(x => x.w)); return w ? sum(y.map(x => x.w * x.r)) / w : null; };
      const tot = sum(L.map(x => x.w * (x.r ?? avg(x.g) ?? avg(null)))); real.sort((x, y) => x.r - y.r);
      return { n, r: tot, eur: tot * T, cover, low: real[0], high: real.at(-1) };
    }).filter(Boolean);
  }

  /** Renta variable y renta fija de hoy por separado, para ver qué cambia al mover el porcentaje. */
  function mix(B, pos, isRF, n = 60) {
    const part = f => blend(pos.filter(p => p.value > 0 && f(p)).map(p => ({ w: p.value, r: returns(B, p.i, n) }))), v = part(p => !isRF(p)), f = part(isRF); if (!v.length || !f.length) return null;
    const [a, b] = both(v, f); if (a.length < 24) return null;
    return { months: a.length, rho: corr(a, b), at: s => { const r = a.map((x, k) => x * (1 - s) + b[k] * s); return { vol: sd(r) * Math.sqrt(12), dd: drawdown(r), worst: Math.min(...r) }; } };
  }

  /** Reparto de una aportación entre las clases que están por debajo de su objetivo. */
  function toTarget(rows, amount) {
    const T = sum(rows.map(r => r.v)) + amount, need = rows.map(r => Math.max(0, r.t * T - r.v)), N = sum(need);
    return rows.map((r, i) => ({ ...r, add: N ? need[i] / N * amount : 0 }));
  }
  root.VisorAnalisis = { start, build, series, trailing, benchReturns, contribution, versus, returns, risk, crises, mix, toTarget, drawdown };
})(typeof window !== 'undefined' ? window : globalThis);
