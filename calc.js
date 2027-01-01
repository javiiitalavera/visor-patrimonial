/* Visor Patrimonial v4.7 — cálculos. Sin acceso a la pantalla: solo números. */
(function (root) {
  'use strict';
  const CLASES = ['RV', 'RF', 'Oro', 'Broker', 'Cash', 'Fijos'];
  const sum = a => a.reduce((x, y) => x + y, 0);
  const P = () => root.VisorParser;

  const ymOf = d => d.getFullYear() * 100 + d.getMonth() + 1;
  /** Primer mes que aún no se puede cerrar. El último día ya se puede cerrar el mes, que es cuando entra la nómina. */
  const ymNow = (t = new Date()) => { const d = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1); return ymOf(d); };
  const hasData = m => m.pat !== 0 && (m.ing !== 0 || m.gas !== 0) && m.inv !== 0;

  /** Un 0 exacto con dinero invertido es una celda sin rellenar, como la que trae la hoja de un año nuevo. */
  const noted = m => m.rent !== null && !(m.rent === 0 && m.inv > 0);

  /** Mes cerrado = ya ha terminado, tiene datos y rentabilidad, y el Excel se guardó en su último día o después. */
  function split(model, today = new Date()) {
    const s = model.saved ? new Date(model.saved + 'T12:00:00') : today, lim = ymNow(s < today ? s : today), withData = model.months.filter(m => hasData(m) || m.live);
    let last = -1;
    withData.forEach((m, i) => { if (m.y * 100 + m.m < lim && noted(m)) last = i; });
    // open: meses terminados sin cerrar. cur: el que está en curso, que mezcla datos de este mes y del anterior.
    const rest = withData.slice(last + 1), hoy = ymOf(today), n = m => m.y * 100 + m.m;
    return { closed: withData.slice(0, last + 1), open: rest.filter(m => n(m) < hoy), cur: rest.find(m => n(m) === hoy) || null };
  }

  const CAMINO = 'En camino'; // dinero aportado que aún no está comprado
  const classOf = (label, map) => label === CAMINO ? 'Broker' : (map && map[label]) || P().autoClass(label) || 'Fijos';

  /** Lo que aporta una fila a cada clase. La del bróker junta efectivo, opciones y bonos: los bonos y letras del detalle son renta fija
   *  (como mucho, hasta el saldo de la fila) y el resto, efectivo. Sin el detalle leído (datos guardados antes de la 4.5), todo es renta fija. */
  function parts(m, k, map) {
    const c = classOf(k, map), v = m.assets[k]; if (c !== 'Broker' || k === CAMINO) return { [c]: v };
    const rf = m.bonds === undefined ? v : Math.max(0, Math.min(m.bonds || 0, v)); return rf ? { RF: rf, Broker: v - rf } : { Broker: v };
  }

  /** Reparto por clases. En 2019–2020 «Fondos» mezclaba RV y RF: se separa con la fila «% RF». */
  function breakdown(m, map) {
    const o = { RV: 0, RF: 0, Oro: 0, Broker: 0, Cash: 0, Fijos: 0 };
    for (const k in m.assets) { const p = parts(m, k, map); for (const c in p) o[c] += p[c]; }
    if (m.assets['Fondos'] !== undefined && m.assets['Fondos RF'] === undefined && m.pRF && !(map && map['Fondos'])) {
      const rf = Math.min(Math.round(m.pRF * m.pat), m.assets['Fondos']); o.RV -= rf; o.RF += rf;
    }
    return o;
  }
  const invested = b => b.RV + b.RF + b.Oro + b.Broker;

  /** Series derivadas de los meses cerrados. */
  function series(closed, model, map) {
    const prevYear = (model.annual || []).find(a => a.y === closed[0].y - 1);
    // Sin saldo inicial en la hoja Resumen, se deduce del primer mes: lo que había antes de aportar y ganar.
    const f = closed[0]; let prev = prevYear && prevYear.inv ? prevYear.inv : Math.max(0, f.inv - (f.rent || 0) - f.flow), idx = 1, peak = 1, peakP = 0;
    return closed.map((m, i) => {
      if (!noted(m)) m = { ...m, rent: m.inv - prev - m.flow, estRent: true }; // hueco en medio del histórico: sale de los saldos, y se avisa
      // Dietz: la aportación del mes cuenta como si entrara a mitad de mes.
      // El flujo se deduce de los saldos, porque a veces mueves dinero entre cuentas e inversión sin anotarlo.
      const flujo = prev > 0 ? m.inv - prev - m.rent : m.flow, base = prev + flujo / 2, r = base > 0 ? m.rent / base : 0;
      idx *= 1 + r; peak = Math.max(peak, idx); peakP = Math.max(peakP, m.pat);
      const before = i ? closed[i - 1].pat : (prevYear && prevYear.pat) || null;
      const s = { ...m, i, r, idx, dd: idx / peak - 1, ddP: m.pat / peakP - 1, prevInv: prev, flujo, delta: before === null ? null : m.pat - before, b: breakdown(m, map) };
      prev = m.inv; return s;
    });
  }

  const twr = a => a.reduce((x, s) => x * (1 + s.r), 1) - 1;
  const annualize = (t, months) => Math.pow(1 + t, 12 / months) - 1;

  /** TIR anual (ponderada por dinero). */
  function irr(S) {
    const n = S.length; if (!n || S[0].prevInv <= 0) return null;
    const f = q => { let v = S[0].prevInv * Math.pow(q, n); S.forEach((s, i) => { v += s.flujo * Math.pow(q, n - i - 0.5); }); return v - S[n - 1].inv; };
    let lo = 0.9, hi = 1.1; if (f(lo) * f(hi) > 0) return null;
    for (let k = 0; k < 80; k++) { const mid = (lo + hi) / 2; if (f(mid) > 0) hi = mid; else lo = mid; }
    return Math.pow((lo + hi) / 2, 12) - 1;
  }

  function vol(S) {
    if (S.length < 6) return 0.035;
    const r = S.map(s => s.r), mu = sum(r) / r.length;
    return Math.sqrt(sum(r.map(x => (x - mu) ** 2)) / (r.length - 1));
  }

  function byYear(S, model) {
    const out = {};
    (model.annual || []).forEach(a => { if (S[0] && a.y < S[0].y) out[a.y] = { y: a.y, ing: a.ing, gas: a.gas, aho: a.aho, flow: a.flow, rent: a.rent, pat: a.pat, inv: a.inv, r: null, n: 12 }; });
    S.forEach(s => {
      const o = out[s.y] || (out[s.y] = { y: s.y, ing: 0, gas: 0, aho: 0, flow: 0, rent: 0, dep: 0, g: 1, n: 0, ingCat: {}, gasCat: {} });
      ['ing', 'gas', 'aho', 'flow', 'rent', 'dep'].forEach(k => o[k] += s[k]); o.g *= 1 + s.r; o.r = o.g - 1; o.n++; o.pat = s.pat; o.inv = s.inv;
      for (const k in s.gasCat) o.gasCat[k] = (o.gasCat[k] || 0) + s.gasCat[k];
      for (const k in s.ingCat) o.ingCat[k] = (o.ingCat[k] || 0) + s.ingCat[k];
    });
    const L = Object.values(out).sort((a, b) => a.y - b.y);
    L.forEach((o, i) => { const p = L[i - 1]; o.delta = p && p.pat && o.pat ? o.pat - p.pat : null; });
    return L;
  }

  function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  /** Montecarlo en euros de hoy. Solo lo invertido sube y baja; las cuentas se mantienen y los vehículos no entran.
   *  `real` es la rentabilidad anual por encima de la inflación (la de la trayectoria mediana sin aportaciones). */
  function monteCarlo({ inv, cash, monthly, real, vol, years, goal, iter = 2000 }) {
    const N = years * 12, mu = Math.log(1 + real) / 12, rand = rng(20260101), cur = new Float64Array(iter).fill(inv);
    let spare = null;
    const z = () => { if (spare !== null) { const s = spare; spare = null; return s; } const u = Math.sqrt(-2 * Math.log(1 - rand())), a = 2 * Math.PI * rand(); spare = u * Math.sin(a); return u * Math.cos(a); };
    const Q = [0.05, 0.25, 0.5, 0.75, 0.95], bands = Q.map(() => [inv + cash]), prob = [inv + cash >= goal ? 1 : 0];
    for (let t = 1; t <= N; t++) {
      let hits = 0; // las que están por encima en ese mes, no las que pasaron por ahí alguna vez
      for (let k = 0; k < iter; k++) {
        cur[k] = Math.max(0, cur[k] * Math.exp(mu + vol * z()) + monthly);
        if (cur[k] + cash >= goal) hits++;
      }
      const o = Float64Array.from(cur).sort(); Q.forEach((q, j) => bands[j].push(o[Math.floor(q * (iter - 1))] + cash)); prob.push(hits / iter);
    }
    return { bands, prob, median: prob.findIndex(p => p >= 0.5) };
  }

  /** Lo que entra o sale cada mes `t` desde hoy: ahorras hasta `stop`, vives de tu sueldo hasta `ret` y después gastas, menos la pensión. Los tres son edades, contadas a mitad de año. */
  function plan({ monthly, spend, born, ret, stop, pension, from }) {
    const at = age => (born + age - from.y) * 12 - from.m + 7, r = at(ret), s = Math.min(r, at(stop ?? ret)), p = at(67);
    return t => t < s ? monthly : t < r ? 0 : -Math.max(0, spend - (t >= p ? pension : 0)) / 12;
  }
  let shocks = null; // el mismo azar para todas las edades: así se comparan sin ruido y es rápido
  /** Retirada, en euros de hoy: probabilidad de que el dinero llegue a `end`, trayectorias a cada diciembre y primera edad que cumple la confianza. */
  function retire(o, end = 95, iter = 2000) {
    const { inv, cash, real, vol, born, from, conf } = o, N = (born + end - from.y) * 12 + 12 - from.m, mu = Math.log(1 + real) / 12, first = 12 - from.m || 12;
    if (!shocks || shocks.length !== N * iter) { const R = rng(20260101); shocks = new Float32Array(N * iter); for (let i = 0; i < shocks.length; i += 2) { const u = Math.sqrt(-2 * Math.log(1 - R())), a = 2 * Math.PI * R(); shocks[i] = u * Math.cos(a); if (i + 1 < shocks.length) shocks[i + 1] = u * Math.sin(a); } }
    const run = (ret, paths) => {
      const f = plan({ ...o, ret }), F = Array.from({ length: N + 1 }, (_, t) => f(t)), Y = paths ? Array.from({ length: Math.floor((N - first) / 12) + 1 }, () => new Float64Array(iter)) : null; let ok = 0;
      for (let k = 0; k < iter; k++) {
        let v = inv, c = cash, out = false;
        for (let t = 1; t <= N; t++) { if (!out) { v = v * Math.exp(mu + vol * shocks[k * N + t - 1]) + F[t]; if (v < 0) { c += v; v = 0; if (c < 0) { c = 0; out = true; } } } if (Y && (t - first) % 12 === 0 && t >= first) Y[(t - first) / 12][k] = v + c; else if (out && !Y) break; }
        if (!out) ok++;
      }
      return { ok: ok / iter, Y };
    };
    const main = run(o.ret, true), q = p => main.Y.map(a => a.sort()[Math.floor(p * (iter - 1))]), now = from.y - born; let lo = now + 1, hi = 80;
    if (run(hi).ok < conf) hi = null; else while (lo < hi) { const m = lo + hi >> 1; if (run(m).ok >= conf) hi = m; else lo = m + 1; }
    const median = q(.5), low = q(1 - conf), ages = main.Y.map((_, i) => now + i + (from.m === 12 ? 1 : 0)), z = low.findIndex(v => v < 1);
    return { prob: main.ok, median, low, ages, age: hi, lasts: main.ok >= conf || z < 0 ? null : ages[z] - 1, start: o.ret > now ? median[ages.indexOf(o.ret - 1)] ?? inv + cash : inv + cash };
  }

  /** Proyección año a año sin azar, con los mismos supuestos que el Montecarlo y en euros de hoy: lo ahorrado, lo que rinde y el
   *  total a cada diciembre. `from` es el mes de los saldos; `done`, lo ya ahorrado y ganado ese año si aún no ha acabado. */
  function yearly({ inv, cash, monthly, real, years, from, flow = () => monthly, done = { aho: 0, rent: 0 } }) {
    const g = Math.pow(1 + real, 1 / 12) - 1, out = []; let y = from.y, m = from.m, a = done.aho, r = done.rent, v = inv;
    for (let t = 0; t < years * 12; t++) { if (++m > 12) { m = 1; y++; a = r = 0; } const x = v * g, f = flow(t + 1); v += x + f; a += f; r += x; if (m === 12) out.push({ y, aho: a, rent: r, total: v + cash }); }
    return out;
  }

  /** Problemas de lectura que cambiarían las cifras sin que se note. `stop`: mejor no usar el archivo sin preguntar. */
  function check(model, today = new Date()) {
    const out = [], M = model.months, MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'], nm = m => `${MES[m.m - 1]} de ${m.y}`;
    const add = (t, stop = true) => out.push({ t, stop }), ys = [...new Set(M.map(m => m.y))], now = today.getFullYear();
    (model.warnings || []).forEach(w => add(w));
    for (let y = Math.min(...ys); y < Math.max(now, ...ys); y++) if (!ys.includes(y) && y <= now && !(model.warnings || []).some(w => w.includes('Hoja ' + y))) { const h = (model.others || []).find(n => n.includes(y)); add(`Falta la hoja de ${y}.${h ? ` Hay una que se llama «${h}»: ponle solo «${y}».` : ''}`); }
    (model.noRent || []).filter(y => y <= now).forEach(y => add(`En la hoja ${y} no encuentro la fila «Rentab inv».`));
    const D = M.map((m, i) => hasData(m) ? i : -1).filter(i => i >= 0), lim = ymNow(today);
    if (D.length) M.slice(D[0], D.at(-1)).filter(m => !hasData(m) && m.y * 100 + m.m < lim).forEach(m => add(`En ${nm(m)} falta ${m.inv === 0 ? 'el total invertido' : m.pat === 0 ? 'el patrimonio' : 'lo ingresado y gastado'}, así que ese mes no cuenta.`));
    const { closed } = split(model, today); closed.filter(m => !noted(m) && !(model.noRent || []).includes(m.y)).forEach(m => add(`Falta «Rentab inv» en ${nm(m)}. Uso la que sale de tus saldos.`, false));
    if (closed.length && !(model.annual || []).some(a => a.y === closed[0].y - 1 && a.inv)) add(`No encuentro en la hoja Resumen el capital invertido a cierre de ${closed[0].y - 1}. Lo deduzco del primer mes.`, false);
    return out;
  }

  /** Descuadres del propio Excel. */
  function review(model, closed, open, map) {
    const out = [], add = (m, t, d) => out.push({ ym: m.ym, t, d });
    closed.concat(open).forEach((m, i, L) => {
      const recent = i >= closed.length - 12; // el detalle por banco y la rentabilidad, solo el último año
      if (Math.abs(m.pat - m.sum) >= 5) add(m, 'Patrimonio y suma de activos no coinciden', { a: ['Resumen', m.pat], b: ['Suma', m.sum] });
      if (Math.abs(m.aho - (m.ing - m.gas)) >= 5) add(m, 'El ahorro no es ingresos menos gastos', { a: ['Ahorro', m.aho], b: ['Ingresos − gastos', m.ing - m.gas] });
      const p = L[i - 1];
      if (recent && p && noted(m)) { const calc = m.inv - p.inv - m.flow; if (Math.abs(calc - m.rent) >= 100) add(m, 'La rentabilidad no cuadra con lo invertido', { a: ['Anotada', m.rent], b: ['Según saldos', calc] }); }
      // Lo que cambia el patrimonio debe salir de lo ahorrado, lo ganado y lo depreciado.
      if (p && m.pat && p.pat && (m.y - p.y) * 12 + m.m - p.m === 1) { const rent = noted(m) ? m.rent : m.inv - p.inv - m.flow, exp = p.pat + m.aho + rent + m.dep; if (Math.abs(m.pat - exp) >= 100) { m.gap = m.pat - exp; add(m, 'El patrimonio no cuadra con lo ahorrado y lo ganado', { a: ['Patrimonio', m.pat], b: ['Debería ser', exp] }); } }
      const cu = m.assets['Cuentas'];
      if (recent && cu !== undefined && m.acctTotal !== null && Math.abs(cu - m.acctTotal) >= 50) add(m, '«Cuentas» no coincide con el detalle por banco', { a: ['Cuentas', cu], b: ['Detalle', m.acctTotal] });
    });
    const seen = new Set(); model.months.forEach(m => Object.keys(m.assets).forEach(k => seen.add(k)));
    const unknown = [...seen].filter(k => !P().sure(k) && !(map && map[k]));
    return { items: out.reverse(), unknown };
  }

  root.VisorCalc = { CLASES, CAMINO, sum, split, hasData, noted, classOf, parts, breakdown, invested, series, twr, annualize, irr, vol, byYear, monteCarlo, plan, retire, yearly, review, check };
})(typeof window !== 'undefined' ? window : globalThis);
