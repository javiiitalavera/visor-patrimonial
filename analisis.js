/* Visor Patrimonial v4.4 — rentabilidad de cada cartera de Portfolio Performance. Solo números.
 * Trabaja con el valor de cada fin de mes más el de hoy, todo en euros. */
(function (root) {
  'use strict';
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

  /** Rentabilidad mensual de un conjunto (Dietz: el dinero del mes entra a mitad de mes; en el primero, cuenta todo lo que se puso). */
  function series(B, pick) {
    const V = Array(B.M + 1).fill(0), E = V.slice(), F = V.slice();
    for (const id in B.Q) { const [f, s] = id.split('|'); if (!pick(f, +s)) continue; for (let k = 0; k <= B.M; k++) { const v = B.Q[id][k] * (B.px[s][k] || 0); V[k] += v; if (B.est[s][k]) E[k] += v; F[k] += (B.F[id] ? B.F[id][k] : 0) - (B.div[id] ? B.div[id][k] : 0); } }
    const r = V.map((v, k) => { const p = k ? V[k - 1] : 0, base = p > 0 ? p + F[k] / 2 : F[k]; return base > 1 && (p > 0 || F[k] > 0) ? (v - p - F[k]) / base : null; });
    return { V, F, r, E };
  }
  const benchReturns = (B, i) => B.px[i].map((v, k) => k && v !== null && B.px[i][k - 1] !== null && !B.est[i][k - 1] ? v / B.px[i][k - 1] - 1 : null);

  root.VisorAnalisis = { build, series, benchReturns };
})(typeof window !== 'undefined' ? window : globalThis);
