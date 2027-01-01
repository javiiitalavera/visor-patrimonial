/* Visor Patrimonial v5.19 — pantallas. La lectura está en parser.js y los números en calc.js. */
(() => {
  'use strict';
  const C = window.VisorCalc, K = window.VisorLock, PP = window.VisorPP, AN = window.VisorAnalisis, $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
  const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const NOMBRE = { RV: 'Renta variable', RF: 'Renta fija', Oro: 'Oro', Broker: 'Saldo en bróker', Cash: 'Cuentas', Fijos: 'Vehículos y otros' };
  const LS_DATA = 'visor_v4_datos', LS_SET = 'visor_v4_ajustes', LS_PP = 'visor_v4_pp';

  /* ── Estado ── */
  const DEF = { tab: 'inicio', theme: 'auto', hide: false, map: {}, noLiquid: [], liquid: 5000, ret: 6, infl: 2, save: null, goal: null, born: null, retAge: 65, stopAge: null, spend: null, pension: 0, conf: 90, heroRange: '36', range: '36', from: null, to: null, comp: 'eur', view: 'resumen', group: 'cartera', sort: 'value', ppMap: {}, anBench: null, seen: [], sync: null };
  const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
  /** Ajustes guardados, sin los de funciones que ya no existen. */
  function tidy(o) { const n = { ...DEF }; for (const k in o || {}) if (k in DEF) n[k] = o[k]; if (n.view === 'analisis') n.view = 'posiciones'; return n; }
  let set = tidy(read(LS_SET)), model = null, pp = null, D = null, X = null, charts = [], catYear = null, sumYear = null, allYears = false;
  /* Sin código, datos y ajustes se guardan tal cual. Con código, todo va cifrado y fuera solo queda el aspecto. */
  let queue = Promise.resolve();
  const persist = () => queue = queue.then(async () => {
    if (!K.on) return write(LS_SET, set) && (!model || write(LS_DATA, model)) && (!pp || write(LS_PP, pp));
    if (!K.isOpen) return true;
    const e = await K.encrypt({ model, set, pp }), old = localStorage.getItem(LS_PP);
    localStorage.removeItem(LS_PP); // libera sitio; si lo cifrado no cabe, vuelve a su lugar
    if (!write(LS_DATA, e)) { if (old !== null) localStorage.setItem(LS_PP, old); return false; }
    return write(LS_SET, { theme: set.theme });
  }).catch(() => false);
  const save = () => { if (K.on) persist(); else write(LS_SET, set); };

  /* ── Formato ── */
  const nf = (d = 0) => new Intl.NumberFormat('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: 'always' });
  const N0 = nf(0), N1 = nf(1), N2 = nf(2), minus = s => s.replace('-', '−').replace(/^−0(,0+)?$/, m => m.slice(1));
  const eur = v => v === null || v === undefined ? '—' : set.hide ? '••••\u00a0€' : minus(N0.format(Math.round(v))) + '\u00a0€';
  const sgn = v => (Math.round(v) > 0 && !set.hide ? '+' : '') + eur(v);
  const pct = (v, d = 1) => v === null || v === undefined || !isFinite(v) ? '—' : minus((d === 2 ? N2 : d ? N1 : N0).format(v * 100)) + '\u00a0%';
  const spct = (v, d = 1) => (v > 0 ? '+' : '') + pct(v, d);
  const tone = v => Math.round(v) > 0 ? 'pos' : Math.round(v) < 0 ? 'neg' : '';
  const axis = v => set.hide ? '' : Math.abs(v) >= 1e6 ? minus(N1.format(v / 1e6)) + ' M' : Math.abs(v) >= 1000 ? minus(N0.format(v / 1000)) + 'k' : minus(N0.format(v));
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const cap = s => s[0].toUpperCase() + s.slice(1);
  const mName = (m, y = true) => MES[m.m - 1] + (y ? ' de ' + m.y : '');
  const mShort = ym => MES[+ym.slice(5) - 1].slice(0, 3) + ' ' + ym.slice(2, 4);
  const addMonths = (m, n) => { const d = new Date(m.y, m.m - 1 + n, 1); return { y: d.getFullYear(), m: d.getMonth() + 1 }; };
  const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  /** Notas del Excel: con los importes ocultos, tampoco se ven sus cifras. */
  const note = t => esc(set.hide ? t.replace(/\b\d[\d.,]*\b/g, '••') : t);
  const money = (k, v, step, x = '') => set.hide ? `<input disabled value="••••" ${x}>` : `<input inputmode="numeric" data-in="${k}" data-eur value="${N0.format(v)}" ${x}>`;
  /** Un campo con su unidad: €, %, años o nada. */
  const box = (k, v, u, step, x = '') => `<span class="in">${u === '€' ? money(k, v, step, x) : `<input type="number" inputmode="decimal" min="0" step="${step}" data-in="${k}" value="${v}" ${x}>`}${u}</span>`;
  const dot = c => `<i class="dot" style="background:var(--${c})"></i>`;
  const seg = (key, opts, cls = '') => `<div class="seg ${cls}" role="group">${opts.map(([v, t]) => `<button data-set="${key}" data-v="${v}" aria-pressed="${String(set[key]) === String(v)}">${t}</button>`).join('')}</div>`;

  /* ── Datos derivados ── */
  /** ¿Están ya todos los saldos del mes? Si falta alguno de los que había el mes anterior, el total engañaría. */
  const full = (m, p) => {
    if (m.ym !== addYm(p.ym, 1) || !m.inv) return false; const gone = C.sum(Object.keys(p.assets).filter(k => p.assets[k] && !m.assets[k]).map(k => Math.abs(p.assets[k])));
    return !gone || p.pat + m.aho + m.dep - m.pat < gone / 2; // vendido: el dinero sigue en otra fila
  };
  const pending = () => { const u = D.rev.items.filter(i => !set.seen.includes(i.id)); return { now: u.filter(i => i.ym >= addYm(D.L.ym, -11)), old: u.filter(i => i.ym < addYm(D.L.ym, -11)), seen: D.rev.items.filter(i => set.seen.includes(i.id)) }; };
  function derive() {
    const { closed, open, cur } = C.split({ saved: model.saved, months: onTheWay(blend(model.months)) });
    if (!closed.length) return null;
    const S = C.series(closed, model, set.map), L = S.at(-1), l12 = S.slice(-12), k = l12.length;
    const gas12 = C.sum(l12.map(s => s.gas)), aho12 = C.sum(l12.map(s => s.aho)), ing12 = C.sum(l12.map(s => s.ing));
    const goal = set.goal || Math.round(gas12 / k * 12 * 25 / 1e4) * 1e4 || 1e4, l36 = S.slice(-36), goal12 = gas12 / k * 300, goal36 = C.sum(l36.map(s => s.gas)) / l36.length * 300, monthly = set.save ?? Math.round(aho12 / k);
    const real = (1 + set.ret / 100) / (1 + set.infl / 100) - 1;
    // H: el último mes con todos los saldos, aunque falte cerrarlo. Vale para saldos; las rentabilidades acaban en L.
    const prov = (m, p, x) => { const rent = C.noted(m) ? m.rent : m.inv - p.inv - m.flow; return { ...m, ...x, prov: true, rent, r: rent / (p.inv + m.flow / 2 || 1), delta: m.pat - p.pat, b: C.breakdown(m, set.map) }; };
    const S2 = [...S]; for (const m of open) { const p = S2.at(-1); if (!full(m, p)) break; S2.push(prov(m, p)); }
    // Dos reglas para toda la app. Lo que TIENES (saldos) es de N: lo último que hay, incluido el mes en curso si tiene todos los saldos.
    // Lo que GANAS y GASTAS (medias, rentabilidades, gastos) es de meses cerrados y acaba en L.
    const H = S2.at(-1), N = cur && full(cur, H) ? prov(cur, H, { now: true }) : H, S3 = N === H ? S2 : [...S2, N], acc = Object.entries(N.accts), inv = C.invested(N.b), cash = N.b.Cash, fin = inv + cash, noLiq = C.sum(acc.filter(([n]) => set.noLiquid.includes(n)).map(([, v]) => v)), items = C.review(model, closed, open, set.map);
    // Rentabilidad: hasta hoy si los saldos sin cerrar vienen de Portfolio Performance; si no, hasta el último mes cerrado.
    const live = []; for (const m of S3.slice(S.length)) { if (!m.live) break; live.push(m); }
    const SR = live.length ? C.series([...closed, ...live], model, set.map) : S, now = new Date(), part = SR.at(-1).ym === ymToday() ? now.getDate() / new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() : 1;
    items.items.forEach(i => { i.id = [i.ym, i.t, Math.round(i.d.a[1]), Math.round(i.d.b[1])].join('|'); });
    return { SR, part, yearsR: C.byYear(SR, model), issues: C.check(model), S, L, S2, H, S3, N, goal12, goal36, open, cur, l12, k, gas12, aho12, ing12, inv, cash, fin, goal, monthly, real, vol: C.vol(S), years: C.byYear(S, model), liquid: (acc.length ? C.sum(acc.map(a => a[1])) - (N.spent || 0) : N.assets.Cuentas || 0) - noLiq, noLiq,
      r12: C.twr(l12), rev: items };
  }

  /** Lo que vale cada fila del Excel según Portfolio Performance: con el último precio si es de ese mes, o a fin de mes si ya pasó. */
  function ppRows(ym, names) {
    const on = X.pos.filter(p => p.open), last = on.reduce((a, p) => p.s.pd > a ? p.s.pd : a, ''), live = last.slice(0, 7) === ym, v = live ? pp.ports.map((_, f) => C.sum(on.map(p => p.by[f] || 0))) : last > ym + '-31' ? PP.portfolioValues(pp, ym) : null; if (!v) return null;
    const rows = {}, net = {}, bad = new Set(), sold = new Set(), was = PP.portfolioValues(pp, addYm(ym, -1)) || [];
    pp.ports.forEach((n, f) => {
      const k = excelRow(n, names); if (!k || !names.includes(k)) return;
      if (on.some(p => !p.value && p.tx.some(t => t.f === f))) bad.add(k); // sin precio o sin cambio de divisa: mejor lo del Excel
      if (Math.abs(v[f]) >= 1) rows[k] = (rows[k] || 0) + v[f]; else if (was[f] >= 1) sold.add(k);
      net[k] = (net[k] || 0) + C.sum(pp.tx.filter(t => t.f === f && t.d.slice(0, 7) === ym && (t.t === 'BUY' || t.t === 'SELL')).map(t => t.t === 'BUY' ? t.v : -t.v));
    });
    bad.forEach(k => { delete rows[k]; delete net[k]; sold.delete(k); }); return Object.keys(rows).length ? { rows, net, sold } : null;
  }
  /** Mientras un mes no está cerrado, las filas que salen de Portfolio Performance usan sus valores, no los del Excel. Al anotar
   *  «Rentab inv» manda otra vez el Excel. Si el mes en curso aún no tiene saldos, los demás siguen como el mes anterior. */
  function blend(M) {
    const p0 = C.split({ saved: model.saved, months: M }).closed.at(-1), hoy = ymToday(); if (!pp || !p0) return M;
    deriveX(); const out = [...M]; let prev = p0;
    for (let ym = addYm(p0.ym, 1); ym <= hoy; ym = addYm(ym, 1)) {
      const i = out.findIndex(m => m.ym === ym); if (i < 0) break; const m = out[i], q = ppRows(ym, Object.keys(prev.assets)), now = ym === hoy;
      if (!q || (!now && !C.hasData(m))) { prev = m; continue; }
      const put = (m, o) => { const n = { ...m, assets: { ...m.assets } }; for (const k in o) { const d = o[k] - (n.assets[k] || 0); n.assets[k] = o[k]; n.pat += d; n.sum += d; if (!['Cash', 'Fijos'].includes(C.classOf(k, set.map))) n.inv += d; } return n; };
      let n = put(m, q.rows); n.live = true; n.rent = null; const stock = k => /accion/.test(window.VisorParser.norm(k)), net = f => C.sum(Object.keys(q.net).filter(f).map(k => q.net[k] || 0)); n.got = net(k => !stock(k)); n.stk = net(stock); // la fórmula del Excel se calculó con sus saldos, no con estos
     
      if (now && !full(n, prev)) {
        // Lo vendido entero no se arrastra.
        const kept = Object.keys(prev.assets).filter(k => prev.assets[k] && !n.assets[k] && !q.sold.has(k)), o = {}; kept.forEach(k => { o[k] = prev.assets[k]; });
        // Lo comprado este mes ya ha salido de donde estaba el dinero: del bróker, las acciones; de las cuentas, lo demás.
        const cash = kept.find(k => C.classOf(k, set.map) === 'Cash'), brk = kept.find(k => C.classOf(k, set.map) === 'Broker');
        if (brk) { o[brk] -= n.stk; n.bonds = prev.bonds; } if (cash) { o[cash] -= n.got; n.flow = n.got; n.carried = true; }
        if (!C.sum(Object.values(n.accts))) { n.accts = prev.accts; if (cash) n.spent = (prev.spent || 0) + n.got; }
        n = put(n, o);
      }
      out[i] = prev = n;
    }
    return out;
  }

  /** Lo aportado este mes que aún no está comprado no es una pérdida. Si ya ha salido de las cuentas, sigue siendo tuyo: va en la fila
   *  «En camino». Si no ha salido, es una previsión y no cuenta. Cuando la compra llega a los saldos, la fila desaparece. */
  function onTheWay(M) {
    const hoy = ymToday(), i = M.findIndex(m => m.ym === hoy), m = M[i], p = M.find(x => x.ym === addYm(hoy, -1)); if (!m || !p || !(m.flow > 0) || m.carried || !C.hasData(m)) return M;
    const cls = k => C.classOf(k, set.map), K = [...new Set([...Object.keys(m.assets), ...Object.keys(p.assets)])], d = f => K.filter(k => f(cls(k))).map(k => (m.assets[k] || 0) - (p.assets[k] || 0));
    let x = m.flow;
    if (m.live) { x -= m.got; if (C.sum(d(c => c === 'Broker')) + m.stk >= x / 2) x = 0; } // lo enviado al bróker se ve en su saldo
    else if (d(c => !['Cash', 'Fijos'].includes(c)).some(v => Math.abs(v) >= 1)) x = 0; // los saldos ya son de este mes
    if (x < 1) return M;
    const n = { ...m, rent: null }; if (C.sum(d(c => c === 'Cash')) <= -x / 2) { n.assets = { ...m.assets, [C.CAMINO]: x }; n.pat += x; n.sum += x; n.inv += x; } else n.flow -= x;
    return M.map((y, j) => j === i ? n : y);
  }

  /** Lo derivado de Portfolio Performance se calcula una vez por archivo. */
  const deriveX = () => { if (!pp) return X = null; if (!X || X.pp !== pp) X = { pp, pos: PP.positions(pp), nick: nicks(pp.sec) }; return X; };
  /** Nombre corto: sin la coletilla de clase («Fund Investor EUR Accumulation»). Si dos quedan iguales, se deja el completo. */
  function nicks(sec) {
    const cut = n => { let a = n.trim(), b; do { b = a; a = a.replace(/[\s,-]+(fund|investor|institutional|accumulation|accumulating|acc|eur|shares?|class|clase|[a-z]-acc(-eur)?|\(?(acc|eur)\)?)$/i, ''); } while (a !== b); return a.length > 5 ? a : n; };
    const m = new Map(sec.map(s => [s.n, cut(s.n)])), c = {}; m.forEach(v => { c[v] = (c[v] || 0) + 1; }); m.forEach((v, k) => { if (c[v] > 1) m.set(k, k); }); return m;
  }
  const nick = s => (X && X.nick.get(s.n)) || s.n;

  /* ── Gráficos ── */
  const killCharts = () => { charts.forEach(c => c.destroy()); charts = []; };
  function chart(id, type, labels, datasets, o = {}) {
    const el = document.getElementById(id); if (!el || !window.Chart) return;
    const ink = css('--ink'), soft = css('--soft'), line = css('--line'), fmt = o.fmt || eur;
    Chart.defaults.font.family = 'Figtree, system-ui, sans-serif'; Chart.defaults.font.size = 12.5;
    const ch = new Chart(el, {
      type, data: { labels, datasets },
      options: {
        responsive: true, maintainAspectRatio: false, animation: false, interaction: { mode: 'index', intersect: false },
        onClick: o.months ? (e, a) => { if (a.length) openMonth(o.months[a[0].index].ym); } : undefined,
        plugins: {
          legend: { display: false },
          tooltip: { backgroundColor: ink, titleColor: css('--bg'), bodyColor: css('--bg'), footerColor: css('--bg'), padding: 11, cornerRadius: 10, boxWidth: 9, boxHeight: 9, boxPadding: 5, usePointStyle: false,
            filter: i => !i.dataset.noTip, callbacks: { label: c => ` ${c.dataset.label}: ${fmt(c.parsed.y)}`, footer: o.footer } }
        },
        scales: {
          x: { stacked: o.stacked || false, grid: { display: false }, border: { color: line }, ticks: { color: soft, maxRotation: 0, autoSkipPadding: 18, ...(o.xt || {}) } },
          y: { stacked: o.stacked || false, beginAtZero: o.zero !== false, grid: { color: line }, border: { display: false }, ticks: { color: soft, maxTicksLimit: 6, callback: v => (o.ax || axis)(v) }, ...(o.y || {}) }
        }
      }
    });
    charts.push(ch); return ch;
  }
  const lineDs = (label, data, color, x = {}) => ({ label, data, borderColor: css(color), backgroundColor: css(color), borderWidth: 2.2, pointRadius: 0, pointHoverRadius: 5, tension: .15, ...x });
  const legend = a => `<div class="legend">${a.map(([c, t]) => `<span><i style="background:var(--${c})"></i>${esc(t)}</span>`).join('')}</div>`;

  /** En Cartera y Rentabilidad los gráficos llegan al mes en curso; en el resto, a los meses cerrados. */
  const months = () => set.tab === 'cartera' ? D.S3 : set.tab === 'rentab' ? D.SR : D.S;
  function ranged() {
    const S = months(); if (set.range === 'all') return S;
    if (set.range === 'custom') {
      let a = S.findIndex(s => s.ym === set.from), b = S.findIndex(s => s.ym === set.to);
      if (a < 0) a = Math.max(0, S.length - 24); if (b < 0) b = S.length - 1; if (a > b) [a, b] = [b, a];
      return S.slice(a, b + 1);
    }
    return S.slice(-set.range);
  }
  function rangeBar() {
    const R = ranged(), opt = v => months().map(s => `<option value="${s.ym}" ${s.ym === v ? 'selected' : ''}>${mShort(s.ym)}</option>`).join('');
    return `<div class="wide">${seg('range', [['12', '1 año'], ['36', '3 años'], ['60', '5 años'], ['all', 'Todo'], ['custom', 'Elegir']], 'range')}
      ${set.range === 'custom' ? `<div class="custom"><label>Desde<select class="sel" data-in="from">${opt(R[0].ym)}</select></label><label>Hasta<select class="sel" data-in="to">${opt(R.at(-1).ym)}</select></label></div>` : ''}</div>`;
  }

  /* ── Cabeceras ── */
  const icons = {
    eye: '<svg viewBox="0 0 24 24"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/></svg>',
    off: '<svg viewBox="0 0 24 24"><path d="M4 4l16 16M9.5 5.9A9 9 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-3 3.7M6 7.6A16 16 0 0 0 2.5 12S6 18.5 12 18.5a9 9 0 0 0 4-.9"/></svg>',
    up: '<svg viewBox="0 0 24 24"><path d="M19.5 11A7.6 7.6 0 0 0 6 7.2L4 9.3M4 4.6v4.7h4.7M4.500 13A7.600 7.600 0 0 0 18 16.800l2-2.100M20 19.400v-4.700h-4.700"/></svg>',
    gear: '<svg viewBox="0 0 24 24"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>',
    next: '<svg viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg>'
  };
  const bar = t => { $('#top-title').textContent = t; $('#top-acts').innerHTML = `
    <button class="icon" data-act="hide" aria-pressed="${set.hide}" aria-label="${set.hide ? 'Mostrar importes' : 'Ocultar importes'}">${set.hide ? icons.off : icons.eye}</button>
    <button class="icon" data-act="refresh" aria-label="Actualizar">${icons.up}</button>
    <button class="icon" data-act="settings" aria-label="Ajustes">${icons.gear}</button>`; return ''; };
  const bare = t => t.replace(/\s*[€%]$/, ''); // en tablas estrechas, sin el símbolo
  const stat = (t, v, s = '') => `<div><dt>${t}</dt><dd>${v}${s ? `<small>${s}</small>` : ''}</dd></div>`;
  /** La fecha de los datos va siempre en el mismo sitio: la primera línea de la cabecera. */
  /** De cuándo son los datos: el último precio de Portfolio Performance o, si el mes sale del Excel, el día que se guardó. */
  const lastPrice = () => X.pos.reduce((a, p) => p.open && p.s.pd > a ? p.s.pd : a, '');
  const asOf = () => { const d = pp && D.N.live ? lastPrice() : model.saved; return d ? day(d) : cap(mName(D.N)); }, closedTo = () => `Hasta ${mName(D.L)}`;
  const plainHero = (t, date, stats) => `<header class="hero plain"><div class="wrap">${bar(t)}<p class="date">${date}</p><dl class="stats">${stats}</dl></div></header>`;

  /* ── Inicio ── */
  function inicio() {
    const stop = [...D.issues.filter(i => i.stop).map(i => i.t), ...D.rev.unknown.map(k => `¿De qué tipo es «${k}»?`)]; // solo lo que cambia las cifras
    const g = Math.min(1, D.fin / D.goal), t = simulate().median, when = t < 0 ? null : addMonths(D.N, t);
    const liq = set.liquid ? D.liquid / set.liquid : 1;
    return `<header class="hero"><div class="wrap">${bar('Mi patrimonio')}
        <p class="date" id="h-date"></p><p class="big" id="h-val"></p><div class="pills" id="h-pills"></div></div>
        <svg class="curve" id="curve" role="img" aria-label="Evolución del patrimonio. Desliza para ver cada mes."></svg>
        <div class="wrap">${seg('heroRange', [['12', '1 año'], ['36', '3 años'], ['60', '5 años'], ['all', 'Todo']])}</div></header>
      <div class="wrap grid">
        ${stop.length ? `<button class="notice wide" data-act="review"><span>${esc(stop.length === 1 ? stop[0] : `Hay ${stop.length} problemas al leer tu Excel que afectan a las cifras`)}</span>${icons.next}</button>` : ''}
        ${yearCard()}
        <section class="card wide"><h2>Año a año</h2><div class="scroll"><table class="years"><thead><tr><th>Año</th><th>Total</th><th>Cambio</th><th>Ahorro</th><th>Rentab.</th><th>%</th></tr></thead><tbody>
          ${[...D.yearsR].reverse().map(a => `<tr><td>${a.y}</td><td>${bare(eur(a.pat))}</td><td class="${tone(a.delta || 0)}">${a.delta === null ? '—' : bare(sgn(a.delta))}</td><td>${bare(eur(D.S3.some(s => s.prov && s.y === a.y) ? yearMove(a.y).aho : a.aho))}</td><td class="${tone(a.rent || 0)}">${a.rent === null ? '—' : bare(sgn(a.rent))}</td><td>${a.r === null ? '—' : bare(spct(a.r))}</td></tr>`).join('')}</tbody></table></div></section>
        ${budgetCard()}
        <section class="card"><div class="head"><h2>Objetivo de ${eur(D.goal)}</h2><b>${pct(g, 0)}</b></div>
          <div class="track"><i style="width:${g * 100}%"></i></div>
          <p>${t === 0 ? 'Ya has llegado.' : when ? `A este ritmo, hacia <b>${when.y}</b>.` : 'Más de 20 años a este ritmo.'}</p>
          <p class="small soft">Tienes ${eur(D.fin)}, sin vehículos.</p>
          <button class="link" data-tab="futuro">Ver la proyección</button></section>
        <section class="card"><div class="head"><h2>Colchón de liquidez</h2><span class="tag ${liq >= .9 ? '' : 'warn'}">${liq >= 1 ? 'Completo' : pct(liq, 0) + ' del objetivo'}</span></div>
          <div class="track"><i style="width:${Math.max(0, Math.min(1, liq)) * 100}%"></i></div>
          <p><b>${eur(D.liquid)}</b> <span class="soft">de ${eur(set.liquid)}</span></p>
          <p class="small soft">${N1.format(D.liquid / (D.gas12 / D.k))} meses de gasto${D.noLiq ? `, sin ${esc(set.noLiquid.filter(n => D.N.accts[n]).join(', '))}` : ''}.</p></section>
      </div>`;
  }
  const addYm = (ym, n) => { const a = addMonths({ y: +ym.slice(0, 4), m: +ym.slice(5) }, n); return `${a.y}-${String(a.m).padStart(2, '0')}`; };

  const ymToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };

  /** Qué ha movido el patrimonio en un año: las partes suman el cambio. En los meses sin actualizar en el Excel, el ahorro
   *  es lo que de verdad han cambiado los saldos, no lo que se ha apuntado. */
  function yearMove(y) {
    const o = { aho: 0, rent: 0, dep: 0, adj: 0, delta: 0 };
    D.S3.forEach((s, i) => {
      if (s.y !== y || s.delta === null) return;
      const p = D.S3[i - 1], dep = s.prov ? s.dep || Math.min(0, p ? s.b.Fijos - p.b.Fijos : 0) : s.dep, rest = s.delta - s.rent - dep;
      o.rent += s.rent; o.dep += dep; o.delta += s.delta; o.aho += s.prov ? rest : s.aho; o.adj += s.prov ? 0 : rest - s.aho;
    });
    return o;
  }
  function yearCard() {
    const y = D.N.y, o = yearMove(y), parts = [['Ahorro', o.aho, 'RF'], ['Inversiones', o.rent, 'blue'], ['Depreciación', o.dep, 'Fijos'], ['Ajustes', o.adj, 'soft']].filter(x => Math.abs(x[1]) >= 5);
    const neg = Math.max(0, ...parts.map(x => -x[1]), -o.delta), T = neg + Math.max(0, ...parts.map(x => x[1]), o.delta) || 1, z = neg / T * 100;
    const mv = (t, v, c, tot) => `<span class="${tot ? 'tot' : ''}">${t}</span><span class="ax" style="--z:${z}%"><i style="background:var(--${c});left:${v < 0 ? z + v / T * 100 : z}%;width:${Math.abs(v) / T * 100}%"></i></span><b class="${tot ? 'tot' : ''}">${sgn(v)}</b>`;
    return `<section class="card wide"><h2>${y}</h2>
      <div class="move">${parts.map(x => mv(...x)).join('')}${mv('Total', o.delta, 'ink', true)}</div>
      <button class="link" data-month="${D.N.ym}">Ver ${mName(D.N, false)}</button></section>`;
  }

  function budgetCard() {
    const b = model.budgets[D.L.y], y = D.years.at(-1); if (!b || !b.gas) return '';
    const f = y.n / 12, line = (t, v, tot) => `<li><div class="row"><span>${t}</span><b>${eur(v)}</b><small>Previsto a estas alturas: ${eur(tot * f)}</small><small>${eur(tot)} al año</small><span class="track"><i style="width:${Math.max(0, Math.min(100, v / tot * 100))}%"></i><u style="left:${f * 100}%"></u></span></div></li>`;
    return `<section class="card"><h2>Presupuesto de ${y.y}</h2><ul class="rows">${line('Gastos', y.gas, b.gas)}${b.ing ? line('Ingresos', y.ing, b.ing) : ''}${b.flow ? line('Invertido', y.flow, b.flow) : ''}</ul></section>`;
  }

  function hero() {
    const svg = $('#curve'), S = set.heroRange === 'all' ? D.S3 : D.S3.slice(-set.heroRange), n = S.length, W = svg.clientWidth, H = svg.clientHeight; if (!W) return;
    const lo = Math.min(...S.map(s => s.pat)), hi = Math.max(...S.map(s => s.pat)), X = i => n < 2 ? W : i / (n - 1) * W, Y = v => H - 34 - (v - lo) / (hi - lo || 1) * (H - 58);
    const P = S.map((s, i) => `${X(i).toFixed(1)} ${Y(s.pat).toFixed(1)}`), pts = P.join('L'), np = S.filter(s => s.prov).length, c = n - np;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = `<path class="f" d="M0 ${H}L${pts}L${W} ${H}Z"/><path class="l" d="M${P.slice(0, c).join('L')}"/>${np && c ? `<path class="l p" d="M${P.slice(c - 1).join('L')}"/>` : ''}<g id="cur" hidden><path class="v"/><circle class="d" r="7"/></g>`;
    const cur = $('#cur'), L = D.N, y0 = (D.S3.filter(s => s.y < L.y).at(-1) || D.years.find(a => a.y === L.y - 1) || {}).pat, pill = (v, t) => `<span class="pill ${Math.round(v) < 0 ? 'down' : Math.round(v) ? '' : 'flat'}">${sgn(v)} ${t}</span>`;
    const show = i => {
      const s = i === null ? L : S[i], p = i === null ? null : S[0];
      $('#h-date').textContent = i === null ? asOf() : cap(mName(s)); $('#h-val').textContent = eur(s.pat);
      $('#h-pills').innerHTML = (s.delta === null ? '' : pill(s.delta, 'en el mes')) + (p ? (i ? pill(s.pat - p.pat, 'desde ' + mShort(p.ym)) : '') : y0 ? pill(L.pat - y0, 'en ' + L.y) : '');
      if (i === null) cur.setAttribute('hidden', ''); else { cur.removeAttribute('hidden'); $('.v', cur).setAttribute('d', `M${X(i)} 0V${H}`); $('.d', cur).setAttribute('cx', Math.min(W - 9, Math.max(9, X(i)))); $('.d', cur).setAttribute('cy', Y(s.pat)); }
    };
    const at = e => show(Math.max(0, Math.min(n - 1, Math.round((e.clientX - svg.getBoundingClientRect().left) / W * (n - 1)))));
    svg.onpointerdown = svg.onpointermove = at; svg.onpointerleave = svg.onpointercancel = () => show(null);
    svg.onpointerup = e => { if (e.pointerType !== 'mouse') show(null); };
    show(null);
  }

  /* ── Cartera ── */
  const viewBar = () => `<div class="wide">${seg('view', [['resumen', 'Resumen'], ['posiciones', 'Posiciones']], 'view')}</div>`;
  function cartera() {
    if (set.view === 'posiciones') return posiciones();
    const { N: L, S3: S } = D, p1 = S.at(-2), tot = L.pat, cls = C.CLASES.filter(c => L.b[c]);
    const part = k => C.parts(L, k, set.map), prevA = (p, k) => p ? p.assets[k] ?? 0 : 0, dec = S.filter(s => s.y < L.y).at(-1);
    const acc = Object.entries(L.accts).filter(([, v]) => v);
    return plainHero('Cartera', asOf(), stat('Invertido', eur(C.invested(L.b)), pct(C.invested(L.b) / tot) + ' del patrimonio') + stat('Renta fija', pct(L.b.RF / (C.invested(L.b) || 1)), 'de lo invertido') + stat('Variación del mes', sgn(L.inv - (p1 ? p1.inv : 0)), 'con aportaciones') + stat('En cuentas', eur(L.b.Cash), pct(L.b.Cash / tot) + ' del patrimonio')) +
      `<div class="wrap grid">${viewBar()}
      <section class="card"><h2>En qué está tu patrimonio</h2>
        <div class="stack" aria-hidden="true">${cls.map(c => `<i style="background:var(--${c});flex:${Math.max(0, L.b[c])}"></i>`).join('')}</div>
        ${cls.map(c => `<div class="group"><span>${dot(c)}${NOMBRE[c]}</span><span>${eur(L.b[c])}, ${pct(L.b[c] / tot, 0)}</span></div>
          <ul class="rows">${Object.keys(L.assets).filter(k => { const q = part(k); return q[c] || (q[c] === 0 && Object.values(q).every(v => !v)); }).map(k => { const d = dec ? L.assets[k] - prevA(dec, k) : 0; return `<li><button class="row" data-asset="${esc(k)}"><span>${esc(k)}</span><b>${eur(part(k)[c])}</b><small>${sgn(L.assets[k] - prevA(p1, k))} en el mes</small><small>${sgn(d)} en ${L.y}</small></button></li>`; }).join('')}</ul>`).join('')}
        </section>
      <div class="side">
      ${acc.length ? `<section class="card"><h2>Cuentas, por banco</h2><ul class="rows">${acc.map(([k, v]) => `<li><div class="row"><span>${esc(k)}</span><b>${eur(v)}</b>${set.noLiquid.includes(k) ? '<small>No cuenta como liquidez</small>' : ''}</div></li>`).join('')}</ul></section>` : ''}
      ${rangeBar()}
      <section class="card wide"><h2>Cómo ha cambiado el reparto</h2><div style="margin-top:12px">${seg('comp', [['eur', 'En euros'], ['pct', 'En porcentaje']], 'range')}</div>
        <div class="chart tall"><canvas id="c-comp" role="img" aria-label="Evolución del patrimonio por clase de activo"></canvas></div>${legend(C.CLASES.filter(c => ranged().some(s => s.b[c])).map(c => [c, NOMBRE[c]]))}</section></div></div>`;
  }
  function carteraCharts() {
    if (set.view === 'posiciones') return;
    const R = ranged(), isP = set.comp === 'pct', cls = C.CLASES.filter(c => R.some(s => s.b[c]));
    chart('c-comp', 'line', R.map(s => mShort(s.ym)), cls.map((c, i) => lineDs(NOMBRE[c], R.map(s => isP ? s.b[c] / s.sum : s.b[c]), '--' + c, { fill: i ? '-1' : 'origin', borderColor: css('--card'), borderWidth: 1.5, tension: 0 })),
      { stacked: 'single', months: R, fmt: isP ? v => pct(v) : eur, ax: isP ? v => pct(v, 0) : axis, y: isP ? { min: 0, max: 1 } : { min: 0 }, footer: isP ? undefined : i => 'Total: ' + eur(C.sum(i.map(x => x.parsed.y))) });
  }

  /* ── Posiciones (Portfolio Performance) ── */
  const when = t => new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
  const day = d => `${+d.slice(8, 10)} ${MES[+d.slice(5, 7) - 1].slice(0, 3)} ${d.slice(0, 4)}`;
  const num = (v, d = 4) => new Intl.NumberFormat('es-ES', { maximumFractionDigits: d, useGrouping: 'always' }).format(v);
  /** Fila del Excel que corresponde a cada cartera de valores: por nombre, o la que elijas en Ajustes. */
  function excelRow(name, A = Object.keys(D.N.assets)) {
    if (set.ppMap[name] !== undefined) return set.ppMap[name];
    const k = s => window.VisorParser.norm(s).replace(/\(r[vf]\)|\bib\b/g, '').trim(), n = k(name);
    return A.find(a => k(a) === n) || (/broker|interactive|accion|\bib\b|ibkr/.test(window.VisorParser.norm(name)) ? A.find(a => /accion/.test(k(a))) : '') || '';
  }
  function groups(pos) {
    const T = pos.reduce((a, p) => a + p.value, 0), G = new Map(), put = (n, p, v) => { if (v < .005 && p.s.p) return; const g = G.get(n) || { n, v: 0, cost: 0, items: [] }; g.v += v; g.cost += p.cost * (p.value ? v / p.value : 0); g.items.push({ p, v }); G.set(n, g); };
    const t = pp.tax.find(x => 't:' + x.n === set.group);
    if (set.group === 'cartera') pos.forEach(p => Object.entries(p.by).forEach(([f, v]) => put(pp.ports[f] || 'Sin cartera', p, v)));
    else if (t) {
      // Se agrupa por el primer nivel de la clasificación, que es el que se lee de un vistazo.
      const root = t.c.findIndex(c => c.p === null || c.p === -1), up = i => { let k = i; while (t.c[k] && t.c[k].p !== root && t.c[k].p !== null && t.c[k].p >= 0) k = t.c[k].p; return k; }, w = {};
      t.c.forEach((c, i) => c.a.forEach(([s, x]) => { const n = i === root ? 'Sin clasificar' : t.c[up(i)].n; (w[s] || (w[s] = {}))[n] = (w[s][n] || 0) + x; }));
      pos.forEach(p => { const m = w[p.i] || {}; let left = 1; for (const n in m) { put(n, p, p.value * m[n]); left -= m[n]; } if (left > .001) put('Sin clasificar', p, p.value * left); });
    } else pos.forEach(p => put('', p, p.value));
    const key = { value: x => x.v, gain: x => x.p.gain * (x.p.value ? x.v / x.p.value : 0), gainPct: x => x.p.gainPct ?? -9, irr: x => x.p.irr ?? -9 }[set.sort] || (x => x.v);
    const L = [...G.values()].sort((a, b) => b.v - a.v); L.forEach(g => g.items.sort((a, b) => key(b) - key(a))); return { L, T };
  }
  function posiciones() {
    if (!pp) return plainHero('Cartera', asOf(), stat('Invertido', eur(D.inv), pct(D.inv / D.N.pat) + ' del patrimonio') + stat('Rentabilidad', spct(D.r12), 'últimos 12 meses')) + `<div class="wrap grid">${viewBar()}
      <section class="card"><h2>Conecta tu Portfolio Performance</h2><p style="margin-top:8px">Verás cada fondo y acción: lo que vale, lo que has ganado, su rentabilidad anual y sus dividendos.</p>
        <ol class="steps"><li>En el Mac, guarda tu archivo de Portfolio Performance en iCloud Drive.</li><li>Pulsa el botón y elígelo. Vale en .xml y en .portfolio, también con contraseña.</li><li>Cuando lo cambies en el Mac, vuelve a elegirlo aquí.</li></ol>
        <button class="btn" data-act="load">Elegir archivo</button>
        <p class="small soft" style="margin-top:14px">Se lee en este dispositivo. De internet solo descarga el cambio de divisas.</p></section></div>`;
    deriveX(); const all = X.pos, open = all.filter(p => p.open), gone = all.filter(p => !p.open).sort((a, b) => b.total - a.total), { L, T } = groups(open), cost = C.sum(open.filter(p => p.s.p).map(p => p.cost)), y0 = pp.today.slice(0, 4);
    const from = `${+y0 - 1}${pp.today.slice(4)}`, div12 = C.sum(pp.tx.filter(t => t.t === 'A_DIVIDENDS' && t.d > from).map(t => t.v + (t.x || 0))), noPx = open.filter(p => !p.value);
    const noFx = pp.missing.filter(c => pp.sec.some(s => !s.idx && s.cur === c) || pp.accts.some(a => a.cur === c)); // los valores que solo sigues no cuentan
    const row = ({ p, v }) => { const nm = `<li><button class="row" data-pos="${p.i}"><span class="nm">${esc(nick(p.s))}</span>`; if (!p.s.p) return `${nm}<b>—</b><small>Sin precio</small></button></li>`;
      const g = p.gain * (p.value ? v / p.value : 0), tir = p.irr === null ? '—' : spct(p.irr), alt = set.sort === 'irr';
      return `${nm}<b>${eur(v)}</b><small>${pct(v / T)}<i class="mob"> del total</i></small><small class="g"><span class="${tone(g)}">${sgn(g)}</span><i class="mob">, ${alt ? 'TIR ' + tir : ''}</i><span${alt ? ' class="pc"' : ''}>${spct(p.gainPct)}</span></small><small class="pc">${tir}</small></button></li>`; };
    const cap4 = g => { const x = g.v - g.cost; return `<span class="pc ${tone(x)}">${sgn(x)}</span><span class="pc">${spct(g.cost ? x / g.cost : null)}</span><span class="pc"></span>`; };
    return plainHero('Cartera', day(lastPrice() || pp.today), stat('Valor', eur(T), open.length + ' posiciones') + stat('Ganancia latente', sgn(T - cost), spct(cost ? T / cost - 1 : null)) + stat('Dividendos', eur(div12), 'brutos, 12 meses') + stat('Ya realizado', sgn(C.sum(all.map(p => p.done))), 'con dividendos')) +
      `<div class="wrap grid">${viewBar()}
      ${noPx.length || noFx.length ? `<div class="notice wide" style="display:block">${[noPx.length ? `Sin precio: ${noPx.map(p => esc(p.s.n)).join(', ')}.` : '', noFx.length ? `Sin cambio de divisa: ${noFx.map(esc).join(', ')}.` : ''].filter(Boolean).join(' ')}</div>` : ''}
      <section class="card wide tabla"><h2>Tus posiciones</h2>
        <div class="pick"><label>Agrupar por<select class="sel" data-in="group"><option value="nada">Sin agrupar</option><option value="cartera" ${set.group === 'cartera' ? 'selected' : ''}>Cartera</option>${pp.tax.filter(t => t.c.some(c => c.a.length)).map(t => `<option value="t:${esc(t.n)}" ${set.group === 't:' + t.n ? 'selected' : ''}>${esc(t.n)}</option>`).join('')}</select></label>
        <label>Ordenar por<select class="sel" data-in="sort">${[['value', 'Valor'], ['gain', 'Ganancia en €'], ['gainPct', 'Ganancia en %'], ['irr', 'Rentabilidad anual']].map(([v, t]) => `<option value="${v}" ${set.sort === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
        <div class="cols pc" aria-hidden="true"><span></span><span>Valor</span><span>Peso</span><span>Ganancia</span><span>Ganancia %</span><span>TIR anual</span></div>
        ${L.map(g => (g.n ? `<div class="group"><span>${esc(g.n)}</span><span class="t"><span>${eur(g.v)}</span><i class="mob">, </i><span>${pct(g.v / T, 0)}</span></span>${cap4(g)}</div>` : '') + `<ul class="rows">${g.items.map(row).join('')}</ul>`).join('')}</section>
      ${gone.length ? `<section class="card wide"><details><summary>Ya vendidas (${gone.length})</summary><ul class="rows two">${gone.map(p => `<li><button class="row" data-pos="${p.i}"><span class="nm">${esc(nick(p.s))}</span><b class="${tone(p.total)}">${sgn(p.total)}</b><small>Resultado final</small><small>${spct(p.totalPct)}</small></button></li>`).join('')}</ul></details></section>` : ''}</div>`;
  }
  const TIPO = { BUY: 'Compra', SELL: 'Venta', DELIVERY_INBOUND: 'Entrada', DELIVERY_OUTBOUND: 'Salida', TRANSFER: 'Traspaso', A_DIVIDENDS: 'Dividendo', A_FEES: 'Comisión', A_FEES_REFUND: 'Comisión devuelta', A_TAXES: 'Impuesto', A_TAX_REFUND: 'Impuesto devuelto' };
  function openPos(i) {
    const p = deriveX().pos.find(x => x.i === i); if (!p) return; const s = p.s, T = C.sum(X.pos.map(x => x.value)), avg = p.q > 0 ? p.cost / p.q : null;
    const list = [...p.tx].reverse(), li = t => `<li><div class="row"><span>${TIPO[t.t] || t.t}</span><b>${eur(t.v)}</b><small>${day(t.d)}</small><small>${t.q && !t.t.startsWith('A_') ? (set.hide ? '••' : num(t.q)) + ' títulos' : ''}</small></div></li>`;
    openSheet(s.n, `<p class="small soft">${[s.isin, s.tic, s.cur && s.cur !== pp.base ? 'Cotiza en ' + s.cur : ''].filter(Boolean).map(esc).join(', ')}</p>
      <dl class="stats">${p.open ? (s.p ? stat('Valor', eur(p.value), pct(p.value / T) + ' de la cartera') + stat('Ganancia latente', `<span class="${tone(p.gain)}">${sgn(p.gain)}</span>`, spct(p.gainPct)) : stat('Valor', '—', 'sin precio')) : ''}
        ${p.total === null ? '' : stat('Resultado total', `<span class="${tone(p.total)}">${sgn(p.total)}</span>`, 'con ventas y dividendos')}${stat('Rentabilidad anual', p.irr === null ? '—' : spct(p.irr), 'TIR')}
        ${p.open ? stat('Títulos', set.hide ? '••' : num(p.q), avg !== null ? `a ${set.hide ? '••' : num(avg, 2)} € de media` : '') + stat('Precio', s.pc === null ? '—' : num(s.pc, 2) + ' ' + esc(s.cur || ''), s.pd ? day(s.pd) : '') : ''}
        ${p.div ? stat('Dividendos', eur(p.div), 'brutos, en total') : ''}${p.fee ? stat('Comisiones', eur(p.fee), 'anotadas') : ''}</dl>
      <div class="chart"><canvas id="c-pos" role="img" aria-label="Precio y operaciones"></canvas></div>${legend([['blue', 'Precio en euros'], ['RF', 'Compras'], ['Fijos', 'Ventas']])}
      <h3>Operaciones</h3><ul class="rows">${list.slice(0, 8).map(li).join('')}</ul>${list.length > 8 ? `<details><summary style="font-size:16px">Las ${list.length - 8} anteriores</summary><ul class="rows">${list.slice(8).map(li).join('')}</ul></details>` : ''}`);
    const f = p.tx[0].d.slice(0, 7), end = p.open ? pp.months.length - 1 : pp.months.indexOf(p.tx.at(-1).d.slice(0, 7)), a = Math.max(0, pp.months.indexOf(f)), ms = pp.months.slice(a, (end < 0 ? pp.months.length - 1 : end) + 1), px = s.h.slice(a, a + ms.length);
    if (p.open) { ms.push(pp.today.slice(0, 7)); px.push(s.p); }
    if (!px.some(v => v !== null)) { $('#c-pos').parentNode.innerHTML = '<p class="soft">Sin precios en estas fechas.</p>'; return; }
    const at = re => ms.map((m, k) => px[k] !== null && p.tx.some(t => re.test(t.t) && t.d.slice(0, 7) === m) ? px[k] : null), mark = (l, d, c) => ({ label: l, data: d, borderColor: css('--card'), backgroundColor: css(c), pointRadius: 5, pointHoverRadius: 6, pointBorderWidth: 1.5, showLine: false, noTip: true });
    const price = v => v === null ? '—' : num(v, 2) + '\u00a0€';
    chart('c-pos', 'line', ms.map(mShort), [mark('Ventas', at(/^(SELL|DELIVERY_OUTBOUND)$/), '--Fijos'), mark('Compras', at(/^(BUY|DELIVERY_INBOUND)$/), '--RF'), lineDs('Precio', px, '--blue', { spanGaps: true }), ...(avg && p.open ? [lineDs('Tu precio medio', ms.map(() => avg), '--soft', { borderDash: [5, 4], borderWidth: 1.4, pointHoverRadius: 0 })] : [])], { zero: false, fmt: price, ax: v => num(v, 2) });
  }
  /* ── Rentabilidad por cartera: el total sale del Excel y cada cartera, de Portfolio Performance ── */
  const indices = () => pp ? pp.sec.map((s, i) => ({ ...s, i })).filter(s => s.idx && realMonths(s) > 11) : [];
  const mainPort = p => { const e = Object.entries(p.by).sort((a, b) => b[1] - a[1])[0]; return e ? pp.ports[e[0]] || '' : ''; };
  const isStock = p => /accion/i.test(window.VisorParser.norm(excelRow(mainPort(p))));
  const realMonths = s => s.h.filter(v => v !== null).length;
  /** Con qué se puede comparar: índices del archivo o un fondo tuyo con historial. */
  const benches = () => pp ? [...indices(), ...X.pos.filter(p => p.open && !isStock(p) && realMonths(p.s) > 35).map(p => ({ ...p.s, i: p.i, own: true }))] : [];
  function anBench() {
    if (set.anBench === 'nada') return 'nada'; const w = mundial(); return w && w.n === set.anBench ? w : 'fijo'; // por defecto, 6, 7 y 8 %
  }
  /** Tu mayor fondo de bolsa mundial: reinvierte los dividendos, y los índices no los cuentan. Si no tienes, un índice mundial; nunca uno mixto o parcial. */
  function mundial() {
    const L = benches(), w = /world|mundial|acwi|global stock|global equity/i, no = /small|alloc|\d\d\s?\/\s?\d\d|value|emerg|mixt|balanced|bond|treasury|renta fija/i, val = s => (X.pos.find(p => p.i === s.i) || {}).value || 0, good = L.filter(s => w.test(s.n) && !no.test(s.n)).sort((a, b) => val(b) - val(a));
    return good.find(s => s.own && realMonths(s) > 23) || good.find(s => realMonths(s) > 23) || good[0] || null;
  }
  function perfCard() {
    deriveX(); const b = anBench();
    return `<section class="card wide"><h2>${pp ? 'Rentabilidad por cartera' : 'Rentabilidad de tu cartera'}</h2><p class="small soft">100 € al empezar el periodo</p>
      <label class="pick" style="grid-template-columns:minmax(0,340px)"><span style="font-size:14px;color:var(--soft)">Comparar con<select class="sel" data-in="anBench"><option value="nada">Nada</option><option value="fijo" ${b === 'fijo' ? 'selected' : ''}>6, 7 y 8 % anual</option>${(b.i === undefined ? [mundial()].filter(Boolean) : [b]).map(s => `<option value="${esc(s.n)}" ${s.i === b.i ? 'selected' : ''}>${esc(nick(s))}</option>`).join('')}</select></span></label>
      <div class="chart tall"><canvas id="c-ports" role="img" aria-label="Evolución de 100 euros en cada cartera"></canvas></div><div id="l-ports"></div></section>`;
  }
  function perfChart() {
    deriveX(); const R = ranged(), b = anBench(), e = v => v === null ? '—' : N0.format(v) + '\u00a0€', lastX = R.at(-1).ym;
    let B = pp ? X.B || (X.B = AN.build(pp)) : null; const gm = B ? B.grid.map(g => g.slice(0, 7)) : [], before = B && lastX <= gm[0]; if (before) B = null;
    // El eje va desde el cierre anterior al periodo (o desde que hay datos de Portfolio Performance) hasta el último mes de Rentabilidad, también para las carteras: así se comparan en las mismas fechas.
    const from0 = addYm(R[0].ym, -1), base = B && gm[0] > from0 ? gm[0] : from0, end = lastX, ms = [base]; while (ms.at(-1) < end) ms.push(addYm(ms.at(-1), 1));
    // Cada línea parte de 100 € en su primer mes con datos.
    const line = f => { const w = ms.slice(1).map(f), a = w.findIndex(x => x !== null); if (a < 0) return null; let z = w.length; while (w[z - 1] === null) z--; let v = 100; return { d: [...Array(a).fill(null), 100, ...w.slice(a, z).map(x => v *= 1 + (x || 0)), ...Array(w.length - z).fill(null)], from: a, to: z, ret: v / 100 - 1 }; };
    const byYm = new Map(D.SR.map(s => [s.ym, s.r])), all = line(m => byYm.get(m) ?? null), at = r => m => { const k = gm.indexOf(m); return k < 1 ? null : r[k]; }, cols = ['blue', 'RF', 'Oro', 'Cash'];
    let P = [], est = false;
    if (B) {
      X.S = X.S || pp.ports.map((n, f) => ({ n, s: AN.series(B, x => x === String(f)) })); const z = gm.indexOf(end) < 0 ? B.M : gm.indexOf(end), a = Math.max(1, gm.indexOf(ms[1]));
      P = X.S.map((p, f) => ({ ...p, f })).filter(p => p.s.V[z] > 1).sort((p, q) => q.s.V[z] - p.s.V[z]).map(({ f, ...p }) => ({ n: p.n, l: line(at(pp.dr ? pp.dr[f] : p.s.r)) })).filter(p => p.l && p.l.to - p.l.from > 1).slice(0, 4);
      est = X.S.some(p => p.s.V.slice(a, z + 1).some((v, i) => v > 1 && p.s.E[a + i] / v > .1));
    }
    const yr = k => (k === ms.length - 1 ? k - 1 + D.part : k) / 12;
    const refs = b === 'nada' ? [] : b === 'fijo' ? [.06, .07, .08].map((q, i) => ({ n: Math.round(q * 100) + ' % anual', dash: [[2, 3], [5, 4], [9, 5]][i], l: { d: ms.map((_, k) => 100 * Math.pow(1 + q, yr(k))), from: 0, to: ms.length - 1, ret: Math.pow(1 + q, yr(ms.length - 1)) - 1 } })) : B ? [{ n: nick(b), dash: [5, 4], l: line(at(AN.benchReturns(B, b.i))) }].filter(x => x.l) : [];
    chart('c-ports', 'line', ms.map(mShort), [...P.map((p, i) => lineDs(p.n, p.l.d, '--' + cols[i])), ...refs.map(x => lineDs(x.n, x.l.d, '--soft', { borderDash: x.dash, borderWidth: 1.7 })), ...(all ? [lineDs('Toda tu cartera', all.d, '--ink', { borderWidth: 3 })] : [])], { zero: false, fmt: e, ax: e });
    const tag = (n, l) => { const t = [l.from ? 'desde ' + mShort(ms[l.from]) : '', l.to < ms.length - 1 ? 'hasta ' + mShort(ms[l.to]) : ''].filter(Boolean).join(' '); const y = yr(l.to) - yr(l.from), r = y > 1.01 ? Math.pow(1 + l.ret, 1 / y) - 1 : l.ret; return / anual$/.test(n) ? n : `${n}: ${spct(r)}${y > 1.01 ? ' al año' : ''}${t ? ` (${t})` : ''}`; };
    const says = [before ? 'Sin datos de Portfolio Performance en estas fechas.' : B && base > from0 ? `Desde ${mShort(base)}.` : '', est ? 'Algunos precios antiguos son estimados.' : ''].filter(Boolean).join(' ');
    $('#l-ports').innerHTML = legend([...(all ? [['ink', tag('Toda tu cartera', all)]] : []), ...P.map((p, i) => [cols[i], tag(p.n, p.l)]), ...refs.map(x => ['soft', tag(x.n, x.l)])]) + (says ? `<p class="small soft" style="margin-top:8px">${says}</p>` : '');
  }

  /** Qué ha sumado y restado cada inversión en un año. El total es el de «Año a año»; lo que no explican las posiciones ni
   *  lo anotado en el bróker (precios de cierre distintos en el Excel) va en Ajustes. Solo salen los años que casan bien. */
  function sumYears() {
    if (!pp || !pp.months.length) return []; deriveX(); if (X.Y && X.YD === D) return X.Y; X.YD = D;
    return X.Y = D.yearsR.filter(a => a.r !== null && a.y > +pp.months[0].slice(0, 4)).map(a => {
      const R = PP.yearResult(pp, a.y, D.SR.filter(s => s.y === a.y).at(-1).ym), G = R.groups.filter(g => g.items.length).map(g => ({ n: pp.ports[g.f] || 'Otras', v: g.v, items: g.items.sort((p, q) => q.v - p.v) }));
      const adj = a.rent - C.sum(G.map(g => g.v)) - R.cash; if (Math.abs(R.cash) >= 1) G.push({ n: 'Saldo en bróker', v: R.cash, items: [] });
      return { y: a.y, total: a.rent, adj, G: G.sort((p, q) => q.v - p.v), ok: G.some(g => g.items.length) && !R.groups.some(g => g.gaps) && Math.abs(adj) <= .01 * a.inv };
    }).filter(a => a.ok).reverse();
  }
  function sumCard() {
    const Y = sumYears(); if (!Y.length) return ''; const y = Y.find(a => a.y === sumYear) || Y[0], G = [...y.G, ...(Math.abs(y.adj) >= 5 ? [{ n: 'Ajustes', v: y.adj, items: [], soft: true }] : [])];
    const neg = Math.max(0, ...G.map(g => -g.v)), T = neg + Math.max(0, ...G.map(g => g.v)) || 1, z = neg / T * 100, name = n => /^pp$/i.test(n) ? 'Planes de pensiones' : n.replace(/\bRV\b/, 'de renta variable').replace(/\bRF\b/, 'de renta fija');
    const row = g => `<span class="nm">${esc(name(g.n))}</span><b class="${tone(g.v)}">${sgn(g.v)}</b><span class="ax" style="--z:${z}%"><i style="background:var(--${g.soft ? 'soft' : g.v < 0 ? 'Fijos' : 'blue'});left:${g.v < 0 ? z + g.v / T * 100 : z}%;width:${Math.abs(g.v) / T * 100}%"></i></span>`;
    return `<section class="card wide"><div class="head mid"><h2>Qué ha sumado y restado</h2><select class="sel" data-in="sumYear" aria-label="Año">${Y.map(a => `<option ${a === y ? 'selected' : ''}>${a.y}</option>`).join('')}</select></div>
      <p class="total ${tone(y.total)}">${sgn(y.total)}</p>
      <ul class="rows sum">${G.map(g => g.items.length ? `<li><details><summary class="row">${row(g)}</summary><ul class="rows">${g.items.map(i => `<li><button class="row" data-pos="${i.s}"><span class="nm">${esc(nick(pp.sec[i.s]))}</span><b class="${tone(i.v)}">${sgn(i.v)}</b></button></li>`).join('')}</ul></details></li>` : `<li><div class="row">${row(g)}</div></li>`).join('')}</ul></section>`;
  }

  /* ── Ingresos y gastos ── */
  function flujo() {
    const ys = D.years.filter(y => y.gasCat), y = ys.find(a => a.y === catYear) || ys.at(-1), prev = ys.find(a => a.y === y.y - 1);
    const same = k => D.S.filter(s => s.y === y.y - 1 && s.m <= y.n).reduce((a, s) => a + (s.gasCat[k] || 0), 0);
    const cats = [...new Set([...Object.keys(y.gasCat), ...(prev ? Object.keys(prev.gasCat) : [])])].map(k => [k, y.gasCat[k] || 0, same(k)]).filter(c => c[1] || c[2]).sort((a, b) => b[1] - a[1]);
    const mx = Math.max(...cats.map(c => Math.max(c[1], c[2])), 1), R = ranged(), pg = C.sum(cats.map(c => c[2])), free = D.aho12 / (D.gas12 / D.k);
    const incs = Object.entries(y.ingCat).filter(c => c[1]).sort((a, b) => b[1] - a[1]);
    return plainHero('Ingresos y gastos', closedTo(), stat('Ingresos al mes', eur(D.ing12 / D.k), 'media de 12 meses') + stat('Gastos al mes', eur(D.gas12 / D.k), 'media de 12 meses') + stat('Tasa de ahorro', pct(D.aho12 / D.ing12), 'últimos 12 meses') + stat('Meses ahorrados', minus(N1.format(free)), 'de gasto, en 12 meses')) +
      `<div class="wrap grid spend">
      <div class="seg range wide" style="margin:0" role="group">${ys.slice(-4).map(a => `<button data-year="${a.y}" aria-pressed="${a.y === y.y}">${a.y}</button>`).join('')}</div>
      <section class="card sp-b"><div class="head"><h2>De dónde viene el dinero</h2><b>${eur(y.ing)}</b></div><ul class="rows">${incs.map(([k, v]) => `<li><div class="row"><span>${esc(k)}</span><b>${eur(v)}</b></div></li>`).join('')}</ul></section>
      <section class="card sp-a"><h2>En qué se va el dinero</h2>
        <p style="margin-top:8px"><b>${eur(y.gas)}</b>${prev ? ` <span class="soft">frente a ${eur(pg)} ${y.n < 12 ? y.n === 1 ? `en enero de ${y.y - 1}` : `de enero a ${MES[y.n - 1]} de ${y.y - 1}` : 'en ' + (y.y - 1)}</span>` : ''}</p>
        <ul class="rows">${cats.map(([k, v, p]) => `<li><div class="row"><span>${esc(k)}</span><b>${eur(v)}</b><small>${pct(v / y.gas, 0)} del gasto</small><small>${prev ? sgn(v - p) + ' que en ' + (y.y - 1) : ''}</small><span class="track"><i style="width:${Math.max(0, v) / mx * 100}%"></i>${prev ? `<u style="left:${Math.max(0, p) / mx * 100}%"></u>` : ''}</span></div></li>`).join('')}</ul>
        ${prev ? `<p class="small soft">La marca es ${y.y - 1}.</p>` : ''}</section>
      <section class="card sp-c"><h2>Los meses de más gasto</h2><ul class="rows">${D.S.filter(s => s.y === y.y).sort((a, b) => b.gas - a.gas).slice(0, 4).map(s => `<li><button class="row" data-month="${s.ym}"><span>${cap(mName(s, false))}</span><b>${eur(s.gas)}</b><small style="grid-column:1/-1">${note(s.notes.slice(0, 3).join(', ')) || 'Sin notas'}</small></button></li>`).join('')}</ul></section>
      ${rangeBar()}
      <section class="card wide"><h2>Ingresos y gastos, mes a mes</h2><div class="chart"><canvas id="c-flow" role="img" aria-label="Ingresos y gastos por mes"></canvas></div>${legend([['blue', 'Ingresos'], ['Fijos', 'Gastos']])}</section>
      <section class="card wide"><details><summary>Todos los meses</summary><div class="scroll"><table><thead><tr><th>Mes</th><th>Ingresos</th><th>Gastos</th><th>Ahorro</th><th>Rentab.</th><th>Invertido</th><th>Patrimonio</th></tr></thead><tbody>
        ${[...R].reverse().map(s => `<tr data-ym="${s.ym}"><td>${mShort(s.ym)}</td><td>${eur(s.ing)}</td><td>${eur(s.gas)}</td><td class="${tone(s.aho)}">${sgn(s.aho)}</td><td class="${tone(s.rent)}">${sgn(s.rent)}</td><td>${eur(s.inv)}</td><td>${eur(s.pat)}</td></tr>`).join('')}</tbody></table></div></details></section></div>`;
  }
  function flujoCharts() {
    const R = ranged(), lb = R.map(s => mShort(s.ym));
    if (R.length <= 36) chart('c-flow', 'bar', lb, [['Ingresos', 'ing', '--blue'], ['Gastos', 'gas', '--Fijos']].map(([t, k, c]) => ({ label: t, data: R.map(s => s[k]), backgroundColor: css(c), borderRadius: 3, categoryPercentage: .78, barPercentage: .92 })), { months: R, footer: i => 'Ahorro: ' + sgn(R[i[0].dataIndex].aho) });
    else chart('c-flow', 'line', lb, [lineDs('Ingresos', R.map(s => s.ing), '--blue'), lineDs('Gastos', R.map(s => s.gas), '--Fijos')], { months: R, footer: i => 'Ahorro: ' + sgn(R[i[0].dataIndex].aho) });
  }

  /* ── Rentabilidad ── */
  /** Tinta blanca u oscura, la que más contraste dé sobre un color mezclado con la tarjeta. */
  function ink(c, k) {
    const h = v => { const x = css(v).slice(1), y = x.length === 3 ? [...x].map(q => q + q).join('') : x; return [0, 2, 4].map(i => parseInt(y.slice(i, i + 2), 16)); }, A = h(c), B = h('--card'), lum = v => { const [r, g, b] = v.map(x => (x /= 255) <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
    const L = lum(A.map((x, i) => x * k + B[i] * (1 - k))); return (L + .05) / .061 >= 4.6 ? '#0D1B33' : 1.05 / (L + .05) > (L + .05) / .05 ? '#fff' : '#000';
  }
  function rentab() {
    const S = D.SR, n = S.length - 1 + D.part, t = C.twr(S), an = C.annualize(t, n), t0 = C.irr(S), tir = t0 === null ? null : Math.pow(1 + t0, S.length / n) - 1, y = D.yearsR.at(-1), last = S.at(-1), dd = S.reduce((a, b) => b.dd < a.dd ? b : a), ys = D.yearsR.filter(a => a.r !== null).reverse();
    const mx = .08, heat = r => { const a = Math.min(1, Math.abs(r) / mx), c = r >= 0 ? '--blue' : '--Fijos'; return `background:color-mix(in srgb,var(${c}) ${Math.round(8 + a * 80)}%,var(--card));color:${ink(c, .08 + a * .8)}`; };
    return plainHero('Rentabilidad', `Hasta ${mName(last)}`, stat('Rentabilidad anual', spct(an), `media desde ${S[0].y}`) + stat('TIR anual', tir === null ? '—' : spct(tir), 'con aportaciones') + stat(`En ${y.y}`, spct(y.r), sgn(y.rent)) + stat('Mayor caída', pct(dd.dd), mShort(dd.ym))) +
      `<div class="wrap grid">
      ${rangeBar()}
      ${perfCard()}
      ${sumCard()}
      <section class="card wide"><h2>Mes a mes</h2>
        <div class="scroll"><table class="heat"><thead><tr><th>Año</th><th>Total</th>${MES.map(m => `<th>${m.slice(0, 3)}</th>`).join('')}</tr></thead><tbody>
        ${ys.map(a => `<tr><td>${a.y}</td><td class="yr">${spct(a.r)}</td>${MES.map((_, i) => { const s = S.find(x => x.y === a.y && x.m === i + 1); return s ? `<td><button data-month="${s.ym}" style="${heat(s.r)}" aria-label="${mName(s)}: ${spct(s.r)}">${minus(N1.format(s.r * 100))}</button></td>` : '<td></td>'; }).join('')}</tr>`).join('')}</tbody></table></div></section>
      <section class="card wide"><h2>Caídas desde máximos</h2><div class="chart"><canvas id="c-dd" role="img" aria-label="Caídas desde máximos"></canvas></div></section></div>`;
  }
  function rentabCharts() {
    perfChart(); const R = ranged();
    chart('c-dd', 'line', R.map(s => mShort(s.ym)), [lineDs('Caída', R.map(s => s.dd), '--Fijos', { fill: 'origin', backgroundColor: css('--Fijos') + '26' })], { months: R, fmt: v => pct(v), ax: v => pct(v, 0) });
  }

  /* ── Futuro ── */
  const YEARS = 20; let mc = null, mcKey = '';
  function simulate() {
    const k = [D.inv, D.cash, D.monthly, D.real, D.vol, D.goal].join();
    if (k !== mcKey) { mc = C.monteCarlo({ ...D, years: YEARS }); mcKey = k; }
    return mc;
  }
  let rt = null, rtKey = ''; const gasYear = () => Math.round(D.gas12 / D.k * 12);
  /** Tus supuestos de retirada, o null si falta el año de nacimiento. */
  const retireIn = () => set.born && set.retAge ? { inv: D.inv, cash: D.cash, monthly: D.monthly, real: D.real, vol: D.vol, spend: set.spend ?? gasYear(), from: { y: D.N.y, m: D.N.m }, born: set.born, ret: set.retAge, stop: set.stopAge, pension: set.pension, conf: set.conf / 100 } : null;
  function retireSim() { const o = retireIn(); if (!o) return null; const k = JSON.stringify(o); if (k !== rtKey) { rt = C.retire(o); rtKey = k; } return rt; }
  const BORN = 'max="2010" placeholder="Falta"';
  function futuro() {
    simulate(); const R = retireSim(), o = retireIn(), conf = `con un ${set.conf} % de confianza`;
    const L = D.N, w = mc.median < 0 ? null : addMonths(L, mc.median), P = C.yearly({ ...D, years: YEARS, from: L, ...(o ? { flow: C.plan(o) } : {}), done: L.m < 12 ? yearMove(L.y) : undefined });
    const fld = (t, ...a) => `<label class="f">${t}${box(...a)}</label>`, plan = C.sum(Object.keys(L.assets).filter(k => /^pp\b|pension/i.test(k)).map(k => L.assets[k]));
    return plainHero('Futuro', asOf(), stat('Objetivo', eur(D.goal), pct(D.fin / D.goal, 0) + ' conseguido') + stat('Fecha estimada', mc.median === 0 ? 'Conseguido' : w ? 'Hacia ' + w.y : 'Más de 20 años', mc.median > 0 ? '50 % de probabilidad' : '') + stat('Tienes ahora', eur(D.fin), 'sin vehículos') + stat('Cubre', N1.format(D.fin / (D.gas12 / D.k * 12)) + ' años', 'de tu gasto actual')) +
      `<div class="wrap grid">
      <section class="card wide calc${R ? '' : ' solo'}"><h2>Tus supuestos</h2><div class="fields">${fld('Ahorro al mes', 'save', D.monthly, '€', 100)}${R ? `${fld('Me retiro a los', 'retAge', set.retAge, 'años', 1, 'max="80"')}${fld('Dejo de ahorrar a los', 'stopAge', Math.min(set.stopAge ?? set.retAge, set.retAge), 'años', 1, 'max="80"')}${fld('Gastaré al año', 'spend', set.spend ?? gasYear(), '€', 1000)}${fld('Pensión al año', 'pension', set.pension, '€', 1000)}<label class="f">Confianza<select class="sel" data-in="conf">${[75, 80, 90, 95].map(c => `<option value="${c}" ${c === set.conf ? 'selected' : ''}>${c} %</option>`).join('')}</select></label>` : fld('Año de nacimiento', 'born', '', '', 1, BORN)}</div></section>
      ${R ? `<section class="card wide" id="ret"><h2>Tu retirada</h2><dl class="stats">${stat('Te llega hasta los 95', pct(R.prob, 0), 'de probabilidad')}${stat('Dura al menos hasta', R.lasts ? `Los ${R.lasts}` : 'Los 95', conf)}${stat('Podrías desde', R.age ? `Los ${R.age}` : 'Pasados los 80', conf)}${stat('Tendrías al retirarte', eur(Math.round(R.start / 1e3) * 1e3), 'en euros de hoy')}</dl>
        <div class="chart"><canvas id="c-ret" role="img" aria-label="Tu dinero hasta los 95 años"></canvas></div><div id="l-ret"></div>
        <p class="small soft" style="margin-top:8px"><button class="link txt" data-page="futuro">${num(set.ret, 2)} % de rentabilidad y ${num(set.infl, 2)} % de inflación</button>, en euros de hoy y antes de impuestos. Pensión desde los 67.${plan > 0 ? ' Incluye tu plan de pensiones.' : ''}</p></section>` : ''}
      <section class="card wide" id="plan"><h2>Año a año</h2><p class="small soft">En euros de hoy, sin vehículos</p><div class="scroll"><table class="years"><thead><tr><th>Año</th><th>Ahorro</th><th>Rentabilidad</th><th>Total</th></tr></thead><tbody>${(allYears ? P : P.slice(0, 5)).map(a => `<tr><td>${a.y}</td><td class="${a.aho >= a.rent ? 'hv' : 'soft'}">${bare(eur(a.aho))}</td><td class="${a.rent > a.aho ? 'hv' : 'soft'}">${bare(eur(a.rent))}</td><td><b>${bare(eur(a.total))}</b></td></tr>`).join('')}</tbody></table></div>
        <button class="link" data-act="years" aria-expanded="${allYears}">${allYears ? 'Ver menos' : `Ver los ${P.length} años`}</button></section></div>`;
  }
  function futuroCharts() {
    const R = retireSim(); if (!R) return; const lb = R.ages.map(String), dot = R.ages.map(a => a === set.retAge || (set.pension > 0 && a === 67 && a > set.retAge) ? 5 : 0), blue = css('--blue');
    chart('c-ret', 'line', lb, [lineDs(`Al menos, con un ${set.conf} % de confianza`, R.low, '--Fijos', { borderWidth: 2.2 }), lineDs('Caso central', R.median, '--blue', { borderWidth: 3, pointRadius: dot, fill: 0, backgroundColor: blue + '1f', pointBackgroundColor: blue })], { xt: { callback(v) { const a = +this.getLabelForValue(v); return a % 5 === 0 ? a : ''; }, autoSkip: false } });
    $('#l-ret').innerHTML = legend([['blue', 'Caso central'], ['Fijos', `Al menos, con un ${set.conf} % de confianza`]]);
  }

  /* ── Hojas ── */
  const sheet = $('#sheet');
  function openSheet(title, html, back) { $('#sheet-nav')?.remove(); $('#sheet-title').classList.remove('vh'); $('#sheet-title').textContent = title; $('#sheet-back').hidden = !back; $('#sheet-body').innerHTML = html; if (!sheet.open) sheet.showModal(); $('#sheet-body').scrollTop = 0; }

  function openMonth(ym) {
    const S = D.S3, i = S.findIndex(s => s.ym === ym), s = S[i]; if (!s) return;
    const list = o => `<ul class="rows">${Object.entries(o).filter(e => e[1]).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<li><div class="row"><span>${esc(k)}</span><b>${eur(v)}</b></div></li>`).join('') || '<li><div class="row soft">Nada este mes</div></li>'}</ul>`;
    const was = sheet.open && $('#sheet-nav') ? { top: $('#sheet-body').scrollTop, id: document.activeElement && document.activeElement.dataset.nav } : null;
    openSheet(cap(mName(s)), `<dl class="stats">${stat('Patrimonio', eur(s.pat), s.delta === null ? '' : sgn(s.delta) + ' en el mes')}${stat('Rentabilidad', spct(s.r), sgn(s.rent))}${stat('Ahorro', sgn(s.aho), s.ing ? pct(s.aho / s.ing, 0) + ' de lo ingresado' : '')}${stat('Aportado a inversión', sgn(s.flow))}</dl>
      ${s.notes.length ? `<h3>Lo que apuntaste</h3><div class="chips">${s.notes.map(n => `<span>${note(n)}</span>`).join('')}</div>` : ''}
      <h3>Gastos, ${eur(s.gas)}</h3>${list(s.gasCat)}<h3>Ingresos, ${eur(s.ing)}</h3>${list(s.ingCat)}<h3>Patrimonio</h3>${list(s.assets)}`);
    // El mes y el año se eligen en la cabecera; al cambiar se sigue en el mismo punto de la ficha.
    const go = (d, x, t) => `<button class="icon" data-nav="${d}" ${x ? `data-month="${x.ym}"` : 'disabled'} aria-label="${t}">${icons.next}</button>`, opt = (v, t, on) => `<option value="${v}" ${on ? 'selected' : ''}>${t}</option>`;
    $('#sheet-title').classList.add('vh');
    $('#sheet-title').insertAdjacentHTML('afterend', `<div id="sheet-nav">${go('prev', S[i - 1], 'Mes anterior')}<select data-nav="m" aria-label="Mes">${S.filter(x => x.y === s.y).map(x => opt(x.ym, cap(mName(x, false)), x === s)).join('')}</select><select data-nav="y" aria-label="Año">${[...new Set(S.map(x => x.y))].reverse().map(y => opt(y, y, y === s.y)).join('')}</select>${go('next', S[i + 1], 'Mes siguiente')}</div>`);
    if (was) $('#sheet-body').scrollTop = was.top;
    const f = was && was.id && $(`#sheet-nav [data-nav="${was.id}"]:not(:disabled)`); (f || $('header [data-act=close]', sheet)).focus({ preventScroll: true });
  }
  function openAsset(k) {
    const R = D.S3.filter(s => s.assets[k] !== undefined), c = C.classOf(k, set.map), last = R.at(-1);
    openSheet(k, `<dl class="stats">${stat('Ahora', eur(last.assets[k]), NOMBRE[c])}${stat('Peso', pct(last.assets[k] / last.pat), 'del patrimonio')}</dl><div class="chart"><canvas id="c-asset"></canvas></div>
      <p class="small soft" style="margin-top:12px">Desde ${mShort(R[0].ym)}, con aportaciones</p>`);
    chart('c-asset', 'line', R.map(s => mShort(s.ym)), [lineDs(k, R.map(s => s.assets[k]), '--' + c, { fill: 'origin', backgroundColor: css('--' + c) + '24' })]);
  }
  function openReview() {
    const r = D.rev, { now, old, seen } = pending(), item = i => `<li><div class="row"><span>${i.t}</span><b>${eur(Math.abs(i.d.a[1] - i.d.b[1]))}</b><small style="grid-column:1/-1">${cap(mName({ y: +i.ym.slice(0, 4), m: +i.ym.slice(5) }))}. ${i.d.a[0]}: ${eur(i.d.a[1])}. ${i.d.b[0]}: ${eur(i.d.b[1])}.</small>${set.seen.includes(i.id) ? '' : `<button class="link" data-ok="${esc(i.id)}">Revisado</button>`}</div></li>`;
    openSheet('Revisión del Excel', `${D.issues.length ? `<h3>Al leer el archivo</h3><ul class="rows">${D.issues.map(i => `<li><div class="row" style="display:block">${esc(i.t)}</div></li>`).join('')}</ul><p class="small soft">Corrígelo y vuelve a cargarlo.</p>` : ''}
      ${r.unknown.length ? `<h3>Filas sin tipo claro</h3><p>No sé de qué tipo son: <b>${r.unknown.map(esc).join(', ')}</b>. De momento cuentan como ${r.unknown.map(k => `«${NOMBRE[C.classOf(k, set.map)]}»`).filter((x, i, l) => l.indexOf(x) === i).join(' y ')}.</p><button class="link" data-page="activos">Clasificarlas</button>` : ''}
      ${now.length ? `<h3>Último año</h3><ul class="rows">${now.map(item).join('')}</ul>` : ''}${old.length ? `<h3>Años anteriores</h3><ul class="rows">${old.map(item).join('')}</ul>` : ''}
      ${now.length + old.length > 1 ? '<div class="acts"><button class="btn line" data-act="okAll">Marcar todos como revisados</button></div>' : ''}${seen.length ? `<details><summary style="font-size:16px;margin-top:14px">Ya revisados (${seen.length})</summary><ul class="rows">${seen.map(item).join('')}</ul><button class="link" data-act="okNone">Volver a avisar de todos</button></details>` : ''}
      ${!now.length && !old.length && !r.unknown.length && !D.issues.length ? '<p style="margin-top:14px"><b>Todo cuadra.</b></p>' : ''}`);
  }
  let canSave = true, dl = null;
  /** Ajustes: un menú corto y una página por apartado. */
  const PAGES = {
    datos: ['Datos', () => `${syncSettings()}
      <h3>Archivos</h3><ul class="rows"><li><div class="row"><span>${esc(model.fileName || 'Cuentas.xlsx')}</span><small style="grid-column:1/-1">Excel${model.loadedAt ? `, leído el ${when(model.loadedAt)}` : ''}</small></div></li>
      ${pp ? `<li><div class="row"><span>${esc(pp.fileName)}</span><small style="grid-column:1/-1">Portfolio Performance, leído el ${when(pp.loadedAt)}${pp.local.length ? '. Divisas según tus operaciones' : ''}</small></div></li>` : ''}</ul>
      <div class="acts"><button class="btn line" data-act="review">Revisar el Excel</button><button class="btn line" data-act="load">Elegir archivos a mano</button>${pp ? '<button class="btn line" data-act="ppOff">Quitar Portfolio Performance</button>' : ''}</div>`],
    activos: ['Activos y carteras', () => {
      const all = [...new Set(model.months.flatMap(m => Object.keys(m.assets)))], has = k => D.N.assets[k] !== undefined, old = all.filter(k => !has(k));
      const row = k => `<div class="set"><span>${esc(k)}</span><select class="sel" data-map="${esc(k)}" aria-label="Tipo de ${esc(k)}">${C.CLASES.map(c => `<option value="${c}" ${C.classOf(k, set.map) === c ? 'selected' : ''}>${NOMBRE[c]}</option>`).join('')}</select></div>`;
      return `<h3>Tipo de cada activo</h3>${all.filter(has).map(row).join('')}${old.length ? `<details><summary style="font-size:16px;margin-top:6px">De otros años (${old.length})</summary>${old.map(row).join('')}</details>` : ''}
      ${pp ? `<h3>Carteras de Portfolio Performance</h3><p class="small soft">Fila del Excel que rellena cada una.</p>${pp.ports.map(n => `<div class="set"><span>${esc(n)}</span><select class="sel" data-pmap="${esc(n)}" aria-label="Fila del Excel para ${esc(n)}"><option value="">Ninguna</option>${Object.keys(D.N.assets).filter(a => a !== C.CAMINO).map(a => `<option ${excelRow(n) === a ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select></div>`).join('')}` : ''}`; }],
    liquidez: ['Colchón de liquidez', () => `<div class="set"><span>Objetivo</span><span class="in" style="margin:0">${money('liquid', set.liquid, 500, 'aria-label="Objetivo de liquidez"')}€</span></div>
      <h3>Cuentas que suman</h3>${Object.keys(D.N.accts).map(k => `<label class="check"><span>${esc(k)}</span><input type="checkbox" data-liq="${esc(k)}" ${set.noLiquid.includes(k) ? '' : 'checked'}></label>`).join('')}`],
    futuro: ['Supuestos de Futuro', () => { const row = (t, ...a) => `<label class="set"><span>${t}</span>${box(...a)}</label>`;
      return `${row('Año de nacimiento', 'born', set.born ?? '', '', 1, BORN)}${row('Rentabilidad anual', 'ret', set.ret, '%', .5, 'max="20"')}${row('Inflación', 'infl', set.infl, '%', .5, 'max="15"')}${row('Objetivo', 'goal', D.goal, '€', 10000)}
      <p class="small soft" style="margin-top:14px">Regla del 4 %: ${eur(D.goal12)} con tu gasto del último año, ${eur(D.goal36)} con el de tres.</p>`; }],
    bloqueo: ['Bloqueo', lockSettings],
    copia: ['Exportar y borrar', () => `${canSave ? `<h3>Exportar</h3><p class="small soft">La copia de ajustes no lleva saldos ni la clave del Mac. Para recuperarla, elígela como si fuera un Excel.</p><div class="acts"><button class="btn line" data-act="csv">Datos en CSV</button><button class="btn line" data-act="backup">Copia de ajustes</button></div>` : ''}
      <h3>Borrar</h3><p class="small soft">Tus archivos originales no se tocan.</p><div class="acts" id="wipe"><button class="btn danger" data-act="wipe">Borrar de este dispositivo</button></div>`]
  };
  function openSettings(page) {
    if (PAGES[page]) return openSheet(PAGES[page][0], PAGES[page][1](), true);
    const n = D.rev.unknown.length, s = set.sync, at = s && s.at ? new Date(s.at).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
    const sub = { datos: s ? (at ? `Sincronizado, ${at}` : 'Aún sin sincronizar') : 'Sin sincronizar', activos: n ? `${n} sin clasificar` : '', liquidez: eur(set.liquid), futuro: set.born ? `${num(set.ret, 2)} % de rentabilidad` : 'Falta tu año de nacimiento', bloqueo: K.on ? (K.bio ? `Código y ${K.bioName()}` : 'Código') : 'Sin código', copia: '' };
    openSheet('Ajustes', `<ul class="rows menu">${Object.keys(PAGES).map(p => `<li><button data-page="${p}"><span>${PAGES[p][0]}${sub[p] ? `<small>${sub[p]}</small>` : ''}</span>${icons.next}</button></li>`).join('')}</ul>
      <h3>Aspecto</h3><div style="margin-top:8px">${seg('theme', [['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Oscuro']])}</div>`);
  }

  /* ── Pintar ── */
  const VIEWS = { inicio: [inicio, hero], cartera: [cartera, carteraCharts], flujo: [flujo, flujoCharts], rentab: [rentab, rentabCharts], futuro: [futuro, futuroCharts] };
  function theme() {
    const root = document.documentElement, sys = root.dataset.theme || (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light');
    root.classList.toggle('dark', (set.theme === 'auto' ? sys : set.theme) === 'dark');
  }
  function render(top) {
    killCharts(); if (!model) return; D = derive();
    if (!D) return fail('He leído el archivo, pero no hay ningún mes completo con datos.');
    if (!set.goal) { set.goal = D.goal; save(); } // se fija una vez: si no, cambiaría con cada gasto extraordinario
    document.documentElement.classList.remove('unready');
    const [html, after] = VIEWS[set.tab] || VIEWS.inicio, y = scrollY;
    $('#welcome').hidden = true; $('#app').hidden = false;
    $('#main').innerHTML = html(); $$('.nav button').forEach(b => b.dataset.tab === set.tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
    after(); scrollTo(0, top ? 0 : y);
  }
  let tId; const toast = t => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(tId); tId = setTimeout(() => e.classList.remove('on'), 3200); };
  function fail(t) { if (D && !$('#app').hidden) return toast(t); blank(); $('#app').hidden = true; $('#welcome').hidden = false; const e = $('#error'); e.textContent = t; e.hidden = false; }

  /* ── Cargar Excel ── */
  const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('No se ha podido cargar el lector de Excel. Comprueba la conexión y vuelve a probar.')); document.head.append(s); });
  /** Se puede elegir el Excel, el archivo de Portfolio Performance o los dos a la vez. */
  async function load(files) {
    donePicking(); files = [...(files || [])]; if (!files.length || (K.on && !K.isOpen)) return;
    let xl = null, port = null, conf = null;
    for (const f of files) {
      let b; try { b = new Uint8Array(await f.arrayBuffer()); } catch { return fail(`No he podido abrir ${f.name}. Si está en la nube, descárgalo primero.`); }
      const c = b[0] === 0x7B && readBackup(b); if (c) { conf = c; continue; }
      const k = PP.detect(b); if (k === 'excel') xl = { f, b }; else if (k) port = { f, b, k }; else return fail(`No reconozco ${f.name}. Elige tu Excel de cuentas o el archivo de Portfolio Performance (.xml o .portfolio).`);
    }
    if (conf) { set = tidy({ ...set, ...conf }); await persist(); theme(); if (sheet.open) sheet.close(); if (model) render(); if (!xl && !port) return toast(model ? 'Ajustes recuperados' : 'Ajustes recuperados. Ahora elige tu Excel.'); }
    if (xl) { if (!await loadExcel(xl.f, xl.b, port)) return; } else if (!model) return fail('Ese es el archivo de Portfolio Performance. Elige también tu Excel de cuentas.');
    if (port) await openPort(port);
  }
  const openPort = async p => { if (p.k === 'pp-clave') askPass(p); else await loadPP(p.f, p.b); };
  function askPass(p, bad) {
    openSheet('Archivo con contraseña', `<p class="soft">${esc(p.f.name)} está protegido. ${set.sync && K.on ? 'La contraseña se guarda cifrada en este dispositivo.' : 'La contraseña no se guarda.'}</p><form id="pass-form"><input class="pass" id="pass" type="password" autocomplete="off" aria-label="Contraseña de Portfolio Performance">${bad ? '<p class="neg" role="alert">Esa contraseña no abre el archivo.</p>' : ''}<div class="acts"><button class="btn">Abrir</button></div></form>`);
    $('#pass').focus(); $('#pass-form').onsubmit = async e => { e.preventDefault(); const v = $('#pass').value; $('#pass').value = ''; if (await loadPP(p.f, p.b, v, () => { askPass(p, true); return false; }) && set.sync) { if (K.on) set.sync.pass = v; if (p.tag) set.sync.pp = p.tag; save(); } };
  }
  async function loadPP(f, b, pass, retry, quiet) {
    if (!quiet) toast('Leyendo Portfolio Performance…');
    try {
      const r = await PP.read(b, pass); let rates = {}, off = false;
      try { rates = await PP.fetchRates(PP.needs(r), r.base); } catch { off = true; }
      const m = PP.compact(r, rates); if (K.on && !K.isOpen) return;
      if (!m.tx.some(t => t.s !== undefined)) throw new Error('El archivo de Portfolio Performance no tiene operaciones.');
      m.fileName = f.name; m.loadedAt = Date.now(); pp = m; if (!quiet) { set.tab = 'cartera'; set.view = 'posiciones'; }
      const ok = await persist(); if (!model) return true; if (quiet) { render(); return ok || 'sin guardar'; } if (sheet.open) sheet.close(); render(true);
      toast(off && m.local.length ? 'Sin conexión: uso los cambios de divisa de tus operaciones' : ok ? 'Posiciones actualizadas' : 'Listo, pero no caben en este navegador: tendrás que elegir el archivo cada vez.'); return true;
    } catch (e) { if (e.message === 'clave' && retry) return retry(); console.error(e); fail(e.message); return false; }
  }
  let held = null;
  async function loadExcel(file, bytes, port, quiet) {
    if (!quiet) toast('Leyendo el Excel…');
    try {
      if (!window.XLSX) await script('xlsx.full.min.js');
      const m = window.VisorParser.parseWorkbook(window.XLSX, bytes);
      if (!C.split(m).closed.length) throw new Error('He leído el archivo, pero no hay ningún mes completo con datos.');
      if (K.on && !K.isOpen) return false; // se bloqueó mientras leía
      m.fileName = file.name; const bad = C.check(m).filter(i => i.stop); if (bad.length) { held = { m, port }; askExcel(bad); return false; }
      return await useExcel(m, quiet);
    } catch (e) { console.error(e); fail(/password|encrypt/i.test(e.message) ? 'El Excel tiene contraseña. Guárdalo sin ella y vuelve a probar.' : e.message); return false; }
  }
  /** Algo del archivo cambiaría las cifras: decide el usuario, y lo anterior sigue intacto mientras tanto. */
  function askExcel(bad) {
    toast(''); $('#toast').classList.remove('on');
    openSheet('Tu Excel tiene algo raro', `<p>${model ? 'No lo he cargado: sigues viendo los datos de antes.' : 'Todavía no lo he cargado.'} Si lo uso así, las cifras saldrían mal.</p><ul class="rows">${bad.map(i => `<li><div class="row" style="display:block">${esc(i.t)}</div></li>`).join('')}</ul>
      <div class="acts"><button class="btn" data-act="load">Elegir otro archivo</button><button class="btn line" data-act="anyway">Usarlo de todos modos</button></div>`);
  }
  async function useExcel(m, quiet) {
    try {
      m.loadedAt = Date.now(); model = m; $('#error').hidden = true;
      const ok = await persist(); if (!model) return false; if (quiet) { render(); return ok || 'sin guardar'; } if (sheet.open) sheet.close(); render(true);
      toast(ok ? `Listo: datos hasta ${mName(D.N)}` : 'Listo. Este navegador no deja guardarlos: tendrás que elegir el Excel cada vez.'); return true;
    } catch (e) { console.error(e); fail(e.message); return false; }
  }

  /** Copia de los ajustes. Lo que se abre se comprueba campo a campo antes de usarlo. */
  const backup = () => { const { tab, hide, from, to, seen, sync, ...keep } = set; return saveFile('ajustes-visor.json', JSON.stringify({ visor: 'ajustes', v: 1, set: keep }, null, 1), 'application/json'); };
  function readBackup(b) {
    let o; try { o = JSON.parse(new TextDecoder().decode(b)); } catch { return null; } if (!o || o.visor !== 'ajustes' || !o.set) return null;
    const n = {}, str = v => typeof v === 'string', obj = (v, f) => Object.fromEntries(Object.entries(v || {}).filter(([, x]) => f(x)));
    for (const k in DEF) { const v = o.set[k]; if (v === undefined || v === null || k === 'sync') continue;
      if (k === 'map') n.map = obj(v, x => C.CLASES.includes(x)); else if (k === 'ppMap') n.ppMap = obj(v, str);
      else if (Array.isArray(DEF[k])) { if (Array.isArray(v)) n[k] = v.filter(str); }
      else if (k === 'goal' || k === 'save' || typeof DEF[k] === 'number') { if (Number.isFinite(v) && v >= 0) n[k] = v; }
      else if (str(v)) n[k] = v; }
    return n;
  }
  async function csv() {
    const n = v => String(Math.round((v ?? 0) * 100) / 100).replace('.', ','), cl = C.CLASES;
    const rows = [['Mes', 'Ingresos', 'Gastos', 'Ahorro', 'Aportado', 'Rentabilidad €', 'Rentabilidad %', 'Invertido', 'Patrimonio', 'Caída %', ...cl.map(c => NOMBRE[c])], ...D.S.map(s => [s.ym, ...[s.ing, s.gas, s.aho, s.flow, s.rent, s.r * 100, s.inv, s.pat, s.dd * 100, ...cl.map(c => s.b[c])].map(n)])];
    await saveFile('visor-patrimonial.csv', '\ufeff' + rows.map(r => r.join(';')).join('\r\n'), 'text/csv');
  }
  /** En el iPhone abre «Compartir», donde está «Guardar en Archivos»; en el ordenador, lo descarga. */
  async function saveFile(filename, data, type) {
    if (dl) { try { await dl.save({ filename, data }); } catch { toast('No se ha descargado el archivo'); } return; }
    const blob = new Blob([data], { type: type + ';charset=utf-8' });
    if (matchMedia('(pointer:coarse)').matches && navigator.canShare) {
      const f = new File([blob], filename, { type }); if (navigator.canShare({ files: [f] })) { picking = Date.now(); try { await navigator.share({ files: [f] }); } catch (e) { if (e.name !== 'AbortError') toast('No se ha podido guardar el archivo'); } donePicking(); return; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  /* ── Bloqueo ── */
  const face = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M9 9v1.5M15 9v1.5M12 9v4h-1M9 15.5a4.5 4.5 0 0 0 6 0"/></svg>';
  const del = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h11v12H9l-5.5-6zM12 9.5l5 5M17 9.5l-5 5"/></svg>';
  let bioOk = false, picking = 0, hiddenAt = 0, pin = '', first = '', mode = '', then = null, busy = false, tick = 0;
  K.bioAvailable().then(v => { bioOk = v; });
  const donePicking = () => setTimeout(() => { picking = 0; }, 3000); // la vuelta desde Archivos puede avisar un poco después
  const blank = () => { document.documentElement.classList.add('unready'); $('#top-title').textContent = ''; $('#top-acts').innerHTML = ''; };

  function lockSettings() {
    if (!K.possible) return '<p class="small soft">Este navegador no permite poner un código.</p>';
    if (!K.on) return `<p class="small soft">Pide un código de 4 números${bioOk ? ` o ${K.bioName()}` : ''} al abrir la app y guarda tus datos cifrados.</p><div class="acts"><button class="btn" data-act="pinNew">Poner código</button></div>`;
    return `${bioOk || K.bio ? `<label class="check"><span>Abrir con ${K.bioName()}</span><input type="checkbox" data-bio ${K.bio ? 'checked' : ''}></label>` : ''}
      <p class="small soft" style="margin:12px 0 6px">Al salir de la app, pedirlo otra vez después de</p>
      <div class="seg" role="group">${[[0, 'Siempre'], [60, '1 minuto'], [300, '5 minutos']].map(([v, t]) => `<button data-after="${v}" aria-pressed="${K.after === v}">${t}</button>`).join('')}</div>
      <div class="acts"><button class="btn line" data-act="lockNow">Bloquear ahora</button><button class="btn line" data-act="pinChange">Cambiar código</button><button class="btn line" data-act="pinOff">Quitar código</button></div>`;
  }

  const TXT = { unlock: ['Escribe tu código', ''], check: ['Escribe tu código actual', ''], new: ['Elige un código', '4 números que recuerdes'], again: ['Repite el código', ''] };
  function lockScreen(m, next) {
    mode = m; then = next || null; pin = ''; busy = false; if (sheet.open) sheet.close();
    $('#lock').hidden = false; $('#app').inert = $('#welcome').inert = $('#top').inert = true;
    $('#lock-title').textContent = TXT[m][0]; say(TXT[m][1]);
    $('#lock-dots').hidden = false; $('#lock-keys').innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-key="${n}">${n}</button>`).join('')
      + (m === 'unlock' && K.bio ? `<button class="pl" data-key="bio" aria-label="Abrir con ${K.bioName()}">${face}</button>` : '<span></span>') + `<button data-key="0">0</button><button class="pl" data-key="del" aria-label="Borrar">${del}</button>`;
    $('#lock-more').innerHTML = m === 'unlock' ? '<button class="link" data-act="forgot">He olvidado el código</button>' : '<button class="link" data-act="lockCancel">Cancelar</button>';
    dots(); hold();
  }
  const say = (t, bad) => { const e = $('#lock-msg'); e.textContent = t; e.classList.toggle('bad', !!bad); };
  const dots = () => $$('#lock-dots i').forEach((d, i) => d.classList.toggle('on', i < pin.length));
  function hideLock() { $('#lock').hidden = true; $('#lock-keys').innerHTML = ''; $('#app').inert = $('#welcome').inert = $('#top').inert = false; mode = ''; clearInterval(tick); }
  function hold() {
    clearInterval(tick); if (mode !== 'unlock' && mode !== 'check') return;
    const f = () => { const w = K.wait(); $$('#lock-keys button').forEach(b => { if (b.dataset.key !== 'bio') b.disabled = w > 0; });
      if (w) say(`Demasiados intentos. Prueba en ${w > 90 ? Math.ceil(w / 60) + ' minutos' : w + ' segundos'}.`, true); else { clearInterval(tick); if (/^Demasiados/.test($('#lock-msg').textContent)) say(''); } };
    if (K.wait()) { f(); tick = setInterval(f, 1000); }
  }
  function wrong(t) { const d = $('#lock-dots'); d.classList.remove('bad'); void d.offsetWidth; d.classList.add('bad'); pin = ''; dots(); say(t, true); hold(); }

  async function press(k) {
    if (busy || !mode) return;
    if (k === 'bio') return byBio();
    if (k === 'del') { pin = pin.slice(0, -1); return dots(); }
    if (pin.length > 3 || ((mode === 'unlock' || mode === 'check') && K.wait())) return;
    pin += k; dots(); if (pin.length < 4) return;
    busy = true; const p = pin;
    await new Promise(r => setTimeout(r, 90));
    try {
      if (mode === 'new') { first = p; lockScreen('again', then); }
      else if (mode === 'again') {
        if (p !== first) { lockScreen('new', then); wrong('No coinciden. Elígelo otra vez.'); }
        else { first = ''; const fresh = !K.on; await K.setPin(p); if (!await persist() && fresh) { K.remove(); hideLock(); openSettings('bloqueo'); toast('No he podido guardar tus datos cifrados. El código no se ha activado.'); } else if (fresh && bioOk) offerBio(); else { hideLock(); openSettings('bloqueo'); toast('Código guardado'); } }
      } else if (await K.tryPin(p)) { const n = then; if (mode === 'unlock') await enter(); else { hideLock(); n && await n(); } }
      else wrong('Ese no es el código.');
    } catch (e) { console.error(e); wrong('No se ha podido completar. Prueba otra vez.'); }
    busy = false;
  }
  async function byBio(auto) {
    if (busy) return; busy = true;
    try { if (await K.tryBio()) await enter(); else say('Usa tu código.'); }
    catch (e) { if (!auto) say(e.name === 'NotAllowedError' ? 'Cancelado. Usa tu código o prueba otra vez.' : `No he podido usar ${K.bioName()}. Usa tu código.`); }
    busy = false;
  }
  /* ── Sincronización con el Mac ── */
  const Y = window.VisorSync, WHY = { clave: 'La clave no coincide con la del Mac', vacio: 'El Mac todavía no ha subido nada', almacen: 'El almacén de Vercel no responde', red: 'Sin conexión', formato: 'No he podido leer lo que hay en el almacén' };
  let syncing = false, lastSync = 0; const skip = {};
  /** Mira si el Mac ha subido algo nuevo. Sola, no molesta; a mano (`hand`), siempre dice qué ha pasado. */
  async function sync(hand) {
    const id = set.sync && set.sync.key; if (!id || syncing || (K.on && !K.isOpen)) return; if (!hand && (sheet.open || Date.now() - lastSync < 60000)) return;
    syncing = true; lastSync = Date.now(); if (hand) { toast('Sincronizando…'); delete skip.excel; delete skip.pp; }
    const here = () => set.sync && set.sync.key === id && (!K.on || K.isOpen), news = []; let why = '', asked = false;
    for (const k of ['excel', 'pp']) {
      if (k === 'pp' && !model) break;
      let r; try { r = await Y.pull(k, id, skip[k] || (k === 'excel' && model && !(model.r >= 47) || k === 'pp' && pp && !pp.dr ? null : set.sync[k])); } catch (e) { if (!(k === 'pp' && e.message === 'vacio')) why = WHY[e.message] || WHY.red; if (!here()) break; continue; }
      if (!here()) break; if (!r) continue;
      const f = { name: r.name }, kind = PP.detect(r.bytes); let ok = false;
      if (k === 'excel') ok = await loadExcel(f, r.bytes, null, true);
      else if (kind === 'pp-clave' && !set.sync.pass) { if (!sheet.open) { asked = true; askPass({ f, b: r.bytes, k: kind, tag: r.tag }); } }
      else if (kind) ok = await loadPP(f, r.bytes, kind === 'pp-clave' ? set.sync.pass : undefined, () => { delete set.sync.pass; if (!sheet.open) { asked = true; askPass({ f, b: r.bytes, k: kind, tag: r.tag }, true); } return false; }, true);
      if (!here()) break;
      if (ok === true) { set.sync[k] = r.tag; news.push(k === 'excel' ? 'Excel' : 'Portfolio Performance'); } else if (ok) { skip[k] = r.tag; why = 'Este dispositivo no ha podido guardar los datos nuevos'; } else { skip[k] = r.tag; if (k === 'excel' && held) { held.tag = r.tag; asked = true; } if (!asked && !sheet.open && !why) why = `No he podido leer ${r.name}`; }
    }
    syncing = false; if (!here()) return;
    if (!why) set.sync.at = Date.now(); save();
    if (hand && news.length) toast(`Actualizado: ${news.join(' y ')}`); else if (hand && !sheet.open || hand && why) toast(why || 'Todo al día');
    if (hand && sheet.open && $('#sync-at')) openSettings('datos');
    return !why;
  }
  function syncSettings() {
    if (!Y.possible || !canSave) return ''; const s = set.sync;
    return `<h3>Sincronizar con el Mac</h3>${s ? `<p id="sync-at">${s.at ? `Al día, ${new Date(s.at).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : 'Aún sin sincronizar'}</p><div class="acts"><button class="btn" data-act="refresh">Sincronizar</button><button class="btn line" data-act="syncOff">Desconectar</button></div>`
      : `<form id="sync-form"><input class="pass" id="sync-key" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Pega la clave del Mac" aria-label="Clave del Mac"><div class="acts"><button class="btn">Conectar</button></div></form>`}`;
  }
  document.addEventListener('submit', async e => {
    if (e.target.id !== 'sync-form') return; e.preventDefault(); const key = Y.clean($('#sync-key').value); $('#sync-key').value = '';
    if (!key) return toast('Esa no es la clave. Empieza por «visor-»');
    set.sync = { key }; const ok = await sync(true); if (!set.sync || set.sync.key !== key) return;
    if (!ok && !set.sync.excel && !skip.excel) { set.sync = null; save(); }
    else if (sheet.open && $('#sync-form')) { sheet.close(); }
  });

  /** Tras acertar: descifra lo guardado y pinta. Si nunca se cerró del todo, sigue donde estaba. */
  async function enter() {
    const o = read(LS_DATA);
    if (o && o.enc) { const d = await K.decrypt(o); model = d.model; pp = d.pp || null; set = tidy(d.set); }
    else if (o && o.v === 4) { model = o; await persist(); } // quedó sin cifrar por un cierre a medias
    hideLock(); theme(); if (model) render(true); else { blank(); $('#welcome').hidden = false; }
    sync();
  }
  async function lockNow() {
    await queue; killCharts(); model = pp = D = X = mc = held = null; mcKey = ''; K.close(); $('#main').innerHTML = ''; $('#sheet-body').innerHTML = ''; $('#app').hidden = $('#welcome').hidden = true; blank();
    lockScreen('unlock'); if (K.bio && !document.hidden) setTimeout(() => byBio(true), 250);
  }
  function offerBio() {
    mode = ''; $('#lock-title').textContent = `¿Abrir también con ${K.bioName()}?`; say('Así no tendrás que escribir el código. Seguirá sirviendo si falla.');
    $('#lock-dots').hidden = true; $('#lock-keys').innerHTML = ''; $('#lock-more').innerHTML = `<button class="btn mint" data-act="bioOn">Activar ${K.bioName()}</button><button class="link" data-act="bioLater">Ahora no</button>`;
  }
  async function bioOn() {
    picking = Date.now(); // el aviso del sistema no cuenta como salir de la app
    try { await K.addBio(); toast(`${K.bioName()} activado`); }
    catch (e) { toast(e.name === 'NotAllowedError' ? 'Cancelado. Puedes activarlo en Ajustes.' : e.message === 'prf' ? 'Este dispositivo no es compatible. Sigue usando el código.' : `No se ha podido activar ${K.bioName()}.`); }
    picking = 0;
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(sync, 400); });
  document.addEventListener('visibilitychange', () => {
    if (!K.on || !K.isOpen) return;
    if (document.hidden) { hiddenAt = Date.now(); $('#veil').hidden = false; return; }
    const away = Date.now() - hiddenAt, choosing = picking && Date.now() - picking < 300000;
    if (!choosing && away >= K.after * 1000) lockNow();
    $('#veil').hidden = true;
  });
  document.addEventListener('keydown', e => {
    if (!mode || e.metaKey || e.ctrlKey || e.altKey) return;
    if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('del'); else if (e.key === 'Escape' && mode !== 'unlock') ACT.lockCancel();
  });

  /* ── Eventos ── */
  const ACT = {
    pinNew: () => lockScreen('new'), pinChange: () => lockScreen('check', () => lockScreen('new')),
    pinOff: () => lockScreen('check', async () => {
      // Primero se guarda sin cifrar y solo después se tira la clave.
      await queue; const ok = (!pp || write(LS_PP, pp)) && (!model || write(LS_DATA, model)) && write(LS_SET, set); if (ok) K.remove(); else await persist();
      openSettings('bloqueo'); toast(ok ? 'Código quitado' : 'No he podido guardar los datos sin cifrar. El código sigue puesto.');
    }),
    lockNow, lockCancel: () => { first = ''; hideLock(); openSettings('bloqueo'); },
    bioOn: async () => { await bioOn(); hideLock(); openSettings('bloqueo'); }, bioLater: () => { hideLock(); openSettings('bloqueo'); toast('Código guardado'); },
    forgot: () => { mode = ''; $('#lock-title').textContent = 'Empezar de cero'; say('Sin el código no se puede leer lo guardado. Se borrará de este dispositivo y tendrás que volver a elegir tu Excel.');
      $('#lock-dots').hidden = true; $('#lock-keys').innerHTML = ''; $('#lock-more').innerHTML = '<button class="btn danger" data-act="wipe2">Borrar y empezar</button><button class="link" data-act="back">Volver</button>'; },
    back: () => lockScreen('unlock'),
    refresh: () => set.sync ? sync(true) : ACT.load(), syncOff: () => { set.sync = null; save(); openSettings('datos'); }, syncAdd: () => openSheet('Sincronizar con el Mac', syncSettings()),
    load: () => { picking = Date.now(); $('#file').click(); }, close: () => sheet.close(), settings: () => openSettings(), review: openReview, csv,
    backup,
    anyway: async () => { const h = held; held = null; if (!h || !await useExcel(h.m)) return; if (h.tag && set.sync) { set.sync.excel = h.tag; save(); } if (h.port) await openPort(h.port); },
    okAll: () => { const p = pending(); set.seen = [...set.seen, ...p.now, ...p.old].map(i => i.id || i); save(); render(); openReview(); },
    okNone: () => { set.seen = []; save(); render(); openReview(); },
    hide: () => { set.hide = !set.hide; save(); render(); },
    years: () => { allYears = !allYears; render(); const b = $('#plan .link'); if (!allYears) $('#plan').scrollIntoView({ block: 'start' }); b.focus({ preventScroll: true }); },
    ppOff: async () => { pp = X = null; try { localStorage.removeItem(LS_PP); } catch { /* sin almacenamiento */ } await persist(); render(); openSettings('datos'); toast('Portfolio Performance desvinculado'); },
    wipe: () => { $('#wipe').innerHTML = '<button class="btn danger" data-act="wipe2">Sí, borrar</button><button class="btn line" data-page="copia">Cancelar</button>'; },
    wipe2: () => { try { localStorage.removeItem(LS_DATA); localStorage.removeItem(LS_SET); localStorage.removeItem(LS_PP); K.remove(); } catch { /* sin almacenamiento */ } location.reload(); }
  };
  document.addEventListener('click', e => {
    if (e.target === sheet) return sheet.close();
    const b = e.target.closest('button,tr[data-ym]'); if (!b) return; const d = b.dataset;
    if (d.key) { press(d.key); return; }
    if (d.act) ACT[d.act]();
    else if (d.page !== undefined) openSettings(d.page);
    else if (d.after) { K.setAfter(+d.after); $$('[data-after]').forEach(x => x.setAttribute('aria-pressed', x === b)); }
    else if (d.tab) { set.tab = d.tab; save(); render(true); }
    else if (d.month || d.ym) openMonth(d.month || d.ym);
    else if (d.ok) { set.seen = [...set.seen, d.ok]; save(); render(); openReview(); }
    else if (d.asset) openAsset(d.asset);
    else if (d.pos) openPos(+d.pos);
    else if (d.year) { catYear = +d.year; render(); }
    else if (d.set) { set[d.set] = d.v; save(); theme(); render(); if (sheet.open) $$(`[data-set="${d.set}"]`, sheet).forEach(x => x.setAttribute('aria-pressed', x.dataset.v === d.v)); else { const f = $(`[data-set="${d.set}"][data-v="${d.v}"]`); f && f.focus({ preventScroll: true }); } }
  });
  document.addEventListener('change', e => {
    const t = e.target, d = t.dataset;
    if (t.id === 'file') { const fs = [...t.files]; t.value = ''; load(fs); return; }
    if (d.nav === 'm') { openMonth(t.value); return; }
    if (d.nav === 'y') { const R = D.S3.filter(s => s.y === +t.value), m = +$('#sheet-nav [data-nav=m]').value.slice(5); openMonth((R.find(s => s.m === m) || (m < R[0].m ? R[0] : R.at(-1))).ym); return; }
    if (d.bio !== undefined) { const on = t.checked; (on ? bioOn() : Promise.resolve(K.dropBio())).then(() => { t.checked = K.bio; }); return; }
    if (d.in) {
      if (d.in === 'sumYear') sumYear = +t.value;
      else if (d.in === 'anBench' || d.in === 'group' || d.in === 'sort') set[d.in] = t.value;
      else if (d.in === 'from' || d.in === 'to') { const R = ranged(); set.from = R[0].ym; set.to = R.at(-1).ym; set[d.in] = t.value; }
      else { const v = parseFloat(d.eur !== undefined ? t.value.replace(/[^\d,]/g, '').replace(',', '.') : t.value), max = +t.max || Infinity; if (isNaN(v)) { if (['save', 'goal', 'born', 'stopAge', 'spend'].includes(d.in)) set[d.in] = null; } else set[d.in] = Math.max(0, Math.min(max, v)); if (d.in === 'goal' && !set.goal) set.goal = null; if (d.in === 'born' && set.born < 1930) set.born = null; if (d.in === 'stopAge' && set.stopAge >= set.retAge) set.stopAge = null; }
    } else if (d.pmap) set.ppMap[d.pmap] = t.value;
    else if (d.map) set.map[d.map] = t.value;
    else if (d.liq) set.noLiquid = t.checked ? set.noLiquid.filter(x => x !== d.liq) : [...set.noLiquid, d.liq];
    else return;
    save(); render(); // en Ajustes la hoja no se repinta: el campo muestra lo que ha quedado guardado
    if (d.in && t.tagName === 'INPUT' && sheet.contains(t)) t.value = d.eur !== undefined ? N0.format(set[d.in]) : set[d.in] ?? '';
  });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.in input')) e.target.blur(); });
  document.addEventListener('dragover', e => e.preventDefault());
  document.addEventListener('drop', e => { e.preventDefault(); if (e.dataTransfer.files.length) load(e.dataTransfer.files); });
  $('#file').addEventListener('cancel', donePicking);
  let rw = innerWidth; addEventListener('resize', () => { if (innerWidth !== rw) { rw = innerWidth; if (model && set.tab === 'inicio') hero(); } });
  matchMedia('(prefers-color-scheme:dark)').addEventListener('change', () => { theme(); render(); });
  new MutationObserver(() => { theme(); render(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  /* ── Arranque ── */
  if (window.claude && window.claude.use) { canSave = false; window.claude.use('downloads').then(x => { dl = x; canSave = !!x; }).catch(() => {}); }
  try { ['visorPatrimonial_v37', 'visorCatMap_v2'].forEach(k => localStorage.removeItem(k)); } catch { /* datos de la versión anterior, mal calculados */ }
  theme(); blank();
  if (K.on) lockNow(); else { const saved = read(LS_DATA); if (saved && saved.v === 4) { model = saved; const q = read(LS_PP); if (q && q.v === 1) pp = q; render(true); } sync(); }
  if ('serviceWorker' in navigator && location.protocol === 'https:' && !window.claude) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
