/* Visor Patrimonial v4.3.1 — pantallas. La lectura está en parser.js y los números en calc.js. */
(() => {
  'use strict';
  const C = window.VisorCalc, K = window.VisorLock, PP = window.VisorPP, AN = window.VisorAnalisis, $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
  const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const NOMBRE = { RV: 'Renta variable', RF: 'Renta fija', Oro: 'Oro', Cash: 'Cuentas', Fijos: 'Vehículos y otros' };
  const LS_DATA = 'visor_v4_datos', LS_SET = 'visor_v4_ajustes', LS_PP = 'visor_v4_pp';

  /* ── Estado ── */
  const DEF = { tab: 'inicio', theme: 'auto', hide: false, map: {}, noLiquid: ['Mintos'], liquid: 10000, targetRF: 15, contrib: 2000, ret: 6, infl: 2, save: null, goal: null, heroRange: '36', range: '36', from: null, to: null, roll: 12, comp: 'eur', view: 'resumen', group: 'cartera', sort: 'value', bench: 'fijo', ppMap: {}, anTab: 'avisos', anBench: null, anMonths: 12, maxStock: 10, minPos: 1, retRV: 7, retRF: 3, ter: {} };
  const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
  let set = { ...DEF, ...(read(LS_SET) || {}) }, model = null, pp = null, D = null, X = null, charts = [], catYear = null;
  /* Sin código, datos y ajustes se guardan tal cual. Con código, todo va cifrado y fuera solo queda el aspecto. */
  let queue = Promise.resolve();
  const persist = () => queue = queue.then(async () => {
    if (!K.on) return write(LS_SET, set) && (!model || write(LS_DATA, model)) && (!pp || write(LS_PP, pp));
    if (!K.isOpen) return true;
    const e = await K.encrypt({ model, set, pp }); try { localStorage.removeItem(LS_PP); } catch { /* sin almacenamiento */ } return write(LS_DATA, e) && write(LS_SET, { theme: set.theme });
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
  const dot = c => `<i class="dot" style="background:var(--${c})"></i>`;
  const seg = (key, opts, cls = '') => `<div class="seg ${cls}" role="group">${opts.map(([v, t]) => `<button data-set="${key}" data-v="${v}" aria-pressed="${String(set[key]) === String(v)}">${t}</button>`).join('')}</div>`;

  /* ── Datos derivados ── */
  function derive() {
    const { closed, open } = C.split(model);
    if (!closed.length) return null;
    const S = C.series(closed, model, set.map), L = S.at(-1), l12 = S.slice(-12), k = l12.length;
    const gas12 = C.sum(l12.map(s => s.gas)), aho12 = C.sum(l12.map(s => s.aho)), ing12 = C.sum(l12.map(s => s.ing));
    const inv = C.invested(L.b), cash = L.b.Cash, fin = inv + cash;
    const goal = set.goal || Math.round(gas12 / k * 12 * 25), monthly = set.save ?? Math.round(aho12 / k);
    const real = (1 + set.ret / 100) / (1 + set.infl / 100) - 1;
    const acc = Object.entries(L.accts), noLiq = C.sum(acc.filter(([n]) => set.noLiquid.includes(n)).map(([, v]) => v));
    return { S, L, open, l12, k, gas12, aho12, ing12, inv, cash, fin, goal, monthly, real, vol: C.vol(S), years: C.byYear(S, model), liquid: cash - noLiq, noLiq,
      rent12: C.sum(l12.map(s => s.rent)), r12: C.twr(l12), rev: C.review(model, closed, open, set.map) };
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
          x: { stacked: !!o.stacked, grid: { display: false }, border: { color: line }, ticks: { color: soft, maxRotation: 0, autoSkipPadding: 18, ...(o.xt || {}) } },
          y: { stacked: !!o.stacked, beginAtZero: o.zero !== false, grid: { color: line }, border: { display: false }, ticks: { color: soft, maxTicksLimit: 6, callback: v => (o.ax || axis)(v) }, ...(o.y || {}) }
        }
      }
    });
    charts.push(ch); return ch;
  }
  const lineDs = (label, data, color, x = {}) => ({ label, data, borderColor: css(color), backgroundColor: css(color), borderWidth: 2.2, pointRadius: 0, pointHoverRadius: 5, tension: .15, ...x });
  const legend = a => `<div class="legend">${a.map(([c, t]) => `<span><i style="background:var(--${c})"></i>${esc(t)}</span>`).join('')}</div>`;

  function ranged() {
    const S = D.S; if (set.range === 'all') return S;
    if (set.range === 'custom') {
      let a = S.findIndex(s => s.ym === set.from), b = S.findIndex(s => s.ym === set.to);
      if (a < 0) a = Math.max(0, S.length - 24); if (b < 0) b = S.length - 1; if (a > b) [a, b] = [b, a];
      return S.slice(a, b + 1);
    }
    return S.slice(-set.range);
  }
  function rangeBar() {
    const R = ranged(), opt = v => D.S.map(s => `<option value="${s.ym}" ${s.ym === v ? 'selected' : ''}>${mShort(s.ym)}</option>`).join('');
    return `<div class="wide">${seg('range', [['12', '1 año'], ['36', '3 años'], ['60', '5 años'], ['all', 'Todo'], ['custom', 'Elegir']], 'range')}
      ${set.range === 'custom' ? `<div class="custom"><label>Desde<select class="sel" data-in="from">${opt(R[0].ym)}</select></label><label>Hasta<select class="sel" data-in="to">${opt(R.at(-1).ym)}</select></label></div>` : ''}</div>`;
  }

  /* ── Cabeceras ── */
  const icons = {
    eye: '<svg viewBox="0 0 24 24"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/></svg>',
    off: '<svg viewBox="0 0 24 24"><path d="M4 4l16 16M9.5 5.9A9 9 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-3 3.7M6 7.6A16 16 0 0 0 2.5 12S6 18.5 12 18.5a9 9 0 0 0 4-.9"/></svg>',
    up: '<svg viewBox="0 0 24 24"><path d="M12 16V4m-5 5 5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg>',
    gear: '<svg viewBox="0 0 24 24"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>',
    next: '<svg viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg>'
  };
  const bar = t => { $('#top-title').textContent = t; $('#top-acts').innerHTML = `
    <button class="icon" data-act="hide" aria-pressed="${set.hide}" aria-label="${set.hide ? 'Mostrar importes' : 'Ocultar importes'}">${set.hide ? icons.off : icons.eye}</button>
    <button class="icon" data-act="load" aria-label="Actualizar los archivos">${icons.up}</button>
    <button class="icon" data-act="settings" aria-label="Ajustes">${icons.gear}</button>`; return ''; };
  const stat = (t, v, s = '') => `<div><dt>${t}</dt><dd>${v}${s ? `<small>${s}</small>` : ''}</dd></div>`;
  const plainHero = (t, stats) => `<header class="hero plain"><div class="wrap">${bar(t)}<dl class="stats">${stats}</dl></div></header>`;

  /* ── Inicio ── */
  function inicio() {
    const { L, S, open } = D, y = D.years.at(-1), nRev = D.rev.items.filter(i => i.ym >= addYm(L.ym, -11)).length + D.rev.unknown.length;
    const parts = [['Ahorro', L.aho, 'RF'], ['Inversiones', L.rent, 'blue'], ['Depreciación', L.dep, 'Fijos']].filter(p => p[1]);
    const rest = L.delta === null ? 0 : L.delta - C.sum(parts.map(p => p[1])); if (Math.abs(rest) >= 5) parts.push(['Ajustes', rest, 'soft']);
    const neg = Math.max(0, ...parts.map(p => -p[1]), -(L.delta || 0)), pos = Math.max(0, ...parts.map(p => p[1]), L.delta || 0), T = neg + pos || 1, z = neg / T * 100;
    const mv = (t, v, c, tot) => `<span class="${tot ? 'tot' : ''}">${t}</span><span class="ax" style="--z:${z}%"><i style="background:var(--${c});left:${v < 0 ? z + v / T * 100 : z}%;width:${Math.abs(v) / T * 100}%"></i></span><b class="${tot ? 'tot' : ''}">${sgn(v)}</b>`;
    const g = Math.min(1, D.fin / D.goal), t = simulate().median, when = t < 0 ? null : addMonths(L, t);
    const liq = set.liquid ? D.liquid / set.liquid : 1, o = open[0];
    const ing = open.length ? open.at(-1) : null;
    return `<header class="hero"><div class="wrap">${bar('Mi patrimonio')}
        <p class="date" id="h-date"></p><p class="big" id="h-val"></p><div class="pills" id="h-pills"></div></div>
        <svg class="curve" id="curve" role="img" aria-label="Evolución del patrimonio. Desliza para ver cada mes."></svg>
        <div class="wrap">${seg('heroRange', [['12', '1 año'], ['36', '3 años'], ['60', '5 años'], ['all', 'Todo']])}</div></header>
      <div class="wrap grid">
        ${nRev ? `<button class="notice wide" data-act="review"><span>${nRev === 1 ? 'Hay 1 dato' : `Hay ${nRev} datos`} de tu Excel que no ${nRev === 1 ? 'cuadra' : 'cuadran'} del todo</span>${icons.next}</button>` : ''}
        <section class="card"><h2>Qué movió tu patrimonio en ${mName(L, false)}</h2>
          <div class="move">${parts.map(p => mv(...p)).join('')}${mv('Total', L.delta || 0, 'ink', true)}</div>
          <button class="link" data-month="${L.ym}">Ver el mes completo</button></section>
        <section class="card"><div class="head"><h2>Objetivo de ${eur(D.goal)}</h2><b>${pct(g, 0)}</b></div>
          <div class="track"><i style="width:${g * 100}%"></i></div>
          <p>${t === 0 ? 'Ya has llegado.' : when ? `Fecha estimada a este ritmo: <b>${mName(when)}</b>.` : 'A este ritmo harían falta más de 20 años.'}</p>
          <p class="small soft">${set.goal ? 'Objetivo elegido por ti' : '25 veces tus gastos del último año'}. Cuenta inversiones y cuentas, sin vehículos: ${eur(D.fin)}.</p>
          <button class="link" data-tab="futuro">Ver la proyección</button></section>
        <section class="card"><div class="head"><h2>Colchón de liquidez</h2><span class="tag ${liq >= .9 ? '' : 'warn'}">${liq >= 1 ? 'Completo' : pct(liq, 0) + ' del objetivo'}</span></div>
          <div class="track"><i style="width:${Math.max(0, Math.min(1, liq)) * 100}%"></i></div>
          <p><b>${eur(D.liquid)}</b> <span class="soft">de ${eur(set.liquid)}</span></p>
          <p class="small soft">Da para ${N1.format(D.liquid / (D.gas12 / D.k))} meses de gasto.${D.noLiq ? ` No cuenta ${esc(set.noLiquid.filter(n => L.accts[n]).join(', '))} (${eur(D.noLiq)}).` : ''}</p></section>
        <section class="card"><h2>Últimos 12 meses</h2><dl class="stats">
          ${stat('Ahorro al mes', eur(D.aho12 / D.k))}${stat('Tasa de ahorro', pct(D.aho12 / D.ing12))}
          ${stat('Gasto al mes', eur(D.gas12 / D.k))}${stat('Rentabilidad', spct(D.r12), sgn(D.rent12))}</dl></section>
        ${ing ? `<section class="card${model.budgets[L.y] ? '' : ' wide'}"><div class="head"><h2>${cap(mName(ing, false))}, en curso</h2><span class="tag warn">Provisional</span></div>
          <dl class="stats">${stat('Patrimonio', eur(ing.pat))}${stat('Ahorro', sgn(ing.aho))}</dl>
          <p class="small soft" style="margin-top:12px">${o.rent === null ? 'Aún no has anotado la rentabilidad, así que no entra' : 'No entra'} en el resto de la app hasta que se cierre.</p></section>` : ''}
        ${budgetCard()}
        <section class="card wide"><h2>Año a año</h2><div class="scroll"><table><thead><tr><th>Año</th><th>Patrimonio</th><th>Variación</th><th>Ahorro</th><th>Rentab.</th><th>Rentab. %</th></tr></thead><tbody>
          ${[...D.years].reverse().map(a => `<tr><td>${a.y}</td><td>${eur(a.pat)}</td><td class="${tone(a.delta || 0)}">${a.delta === null ? '—' : sgn(a.delta)}</td><td>${eur(a.aho)}</td><td class="${tone(a.rent || 0)}">${a.rent === null ? '—' : sgn(a.rent)}</td><td>${a.r === null ? '—' : spct(a.r)}</td></tr>`).join('')}</tbody></table></div>
          ${y.n < 12 ? `<p class="small soft" style="margin-top:10px">${y.y} llega hasta ${mName(L, false)}.</p>` : ''}</section>
      </div>`;
  }
  const addYm = (ym, n) => { const a = addMonths({ y: +ym.slice(0, 4), m: +ym.slice(5) }, n); return `${a.y}-${String(a.m).padStart(2, '0')}`; };

  function budgetCard() {
    const b = model.budgets[D.L.y], y = D.years.at(-1); if (!b || !b.gas) return '';
    const f = y.n / 12, line = (t, v, tot) => `<li><div class="row"><span>${t}</span><b>${eur(v)}</b><small>Previsto a estas alturas: ${eur(tot * f)}</small><small>${eur(tot)} al año</small><span class="track"><i style="width:${Math.max(0, Math.min(100, v / tot * 100))}%"></i><u style="left:${f * 100}%"></u></span></div></li>`;
    return `<section class="card"><h2>Presupuesto de ${y.y}</h2><ul class="rows">${line('Gastos', y.gas, b.gas)}${b.ing ? line('Ingresos', y.ing, b.ing) : ''}${b.flow ? line('Invertido', y.flow, b.flow) : ''}</ul></section>`;
  }

  function hero() {
    const svg = $('#curve'), S = set.heroRange === 'all' ? D.S : D.S.slice(-set.heroRange), n = S.length, W = svg.clientWidth, H = svg.clientHeight; if (!W) return;
    const lo = Math.min(...S.map(s => s.pat)), hi = Math.max(...S.map(s => s.pat)), X = i => n < 2 ? W : i / (n - 1) * W, Y = v => H - 34 - (v - lo) / (hi - lo || 1) * (H - 58);
    const pts = S.map((s, i) => `${X(i).toFixed(1)} ${Y(s.pat).toFixed(1)}`).join('L');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = `<path class="f" d="M0 ${H}L${pts}L${W} ${H}Z"/><path class="l" d="M${pts}"/><g id="cur" hidden><path class="v"/><circle class="d" r="7"/></g>`;
    const cur = $('#cur'), L = D.L, y = D.years.at(-1), pill = (v, t) => `<span class="pill ${Math.round(v) < 0 ? 'down' : Math.round(v) ? '' : 'flat'}">${sgn(v)} ${t}</span>`;
    const show = i => {
      const s = i === null ? L : S[i], p = i === null ? null : S[0];
      $('#h-date').textContent = cap(mName(s)); $('#h-val').textContent = eur(s.pat);
      $('#h-pills').innerHTML = (s.delta === null ? '' : pill(s.delta, 'en el mes')) + (p ? (i ? pill(s.pat - p.pat, 'desde ' + mShort(p.ym)) : '') : y.delta === null ? '' : pill(y.delta, 'en ' + y.y));
      if (i === null) cur.setAttribute('hidden', ''); else { cur.removeAttribute('hidden'); $('.v', cur).setAttribute('d', `M${X(i)} 0V${H}`); $('.d', cur).setAttribute('cx', Math.min(W - 9, Math.max(9, X(i)))); $('.d', cur).setAttribute('cy', Y(s.pat)); }
    };
    const at = e => show(Math.max(0, Math.min(n - 1, Math.round((e.clientX - svg.getBoundingClientRect().left) / W * (n - 1)))));
    svg.onpointerdown = svg.onpointermove = at; svg.onpointerleave = svg.onpointercancel = () => show(null);
    svg.onpointerup = e => { if (e.pointerType !== 'mouse') show(null); };
    show(null);
  }

  /* ── Cartera ── */
  const viewBar = () => `<div class="wide">${seg('view', [['resumen', 'Resumen'], ['posiciones', 'Posiciones'], ['analisis', 'Análisis']], 'view')}</div>`;
  function cartera() {
    if (set.view === 'posiciones' || (set.view === 'analisis' && !pp)) return posiciones();
    if (set.view === 'analisis') return analisis();
    const { L, S } = D, p1 = S.at(-2), p12 = S.at(-13), tot = L.pat, cls = C.CLASES.filter(c => L.b[c]);
    const prevA = (p, k) => p ? p.assets[k] ?? 0 : 0, dec = S.filter(s => s.y < L.y).at(-1);
    const sc = C.splitContribution(L.b, set.contrib, set.targetRF / 100), diff = sc.now - set.targetRF / 100;
    const months = set.contrib > 0 && sc.gap > 1 ? Math.ceil(sc.gap / (set.contrib * (1 - set.targetRF / 100))) + 1 : 1;
    const acc = Object.entries(L.accts).filter(([, v]) => v);
    return plainHero('Cartera', stat('Invertido', eur(D.inv), pct(D.inv / tot) + ' del patrimonio') + stat('Renta fija', pct(sc.now), 'de lo invertido') + stat('Variación del mes', sgn(L.inv - (p1 ? p1.inv : 0)), 'incluye aportaciones') + stat('En cuentas', eur(L.b.Cash), pct(L.b.Cash / tot) + ' del patrimonio')) +
      `<div class="wrap grid">${viewBar()}
      <section class="card"><h2>En qué está tu patrimonio</h2>
        <div class="stack" aria-hidden="true">${cls.map(c => `<i style="background:var(--${c});flex:${Math.max(0, L.b[c])}"></i>`).join('')}</div>
        ${cls.map(c => `<div class="group"><span>${dot(c)}${NOMBRE[c]}</span><span>${eur(L.b[c])}, ${pct(L.b[c] / tot, 0)}</span></div>
          <ul class="rows">${Object.keys(L.assets).filter(k => C.classOf(k, set.map) === c).map(k => { const d = dec ? L.assets[k] - prevA(dec, k) : 0; return `<li><button class="row" data-asset="${esc(k)}"><span>${esc(k)}</span><b>${eur(L.assets[k])}</b><small>${sgn(L.assets[k] - prevA(p1, k))} en el mes</small><small>${sgn(d)} en ${L.y}</small></button></li>`; }).join('')}</ul>`).join('')}
        <p class="small soft" style="margin-top:8px">Las variaciones incluyen lo que aportas o retiras. Toca una fila para ver su historia.</p></section>
      <div style="display:grid;gap:inherit;align-content:start">
      <section class="card"><h2>Dónde aportar este mes</h2><p class="small soft">Reparte tu aportación para acercarte a tu porcentaje de renta fija, sin vender nada.</p>
        <div class="fields"><label class="f">Aportación<span class="in"><input inputmode="numeric" type="number" min="0" step="100" data-in="contrib" value="${set.contrib}">€</span></label>
        <label class="f">Objetivo de renta fija<span class="in"><input inputmode="decimal" type="number" min="0" max="100" step="1" data-in="targetRF" value="${set.targetRF}">%</span></label></div>
        <div class="split"><div><span>Renta fija</span><b>${eur(sc.rf)}</b></div><div><span>Renta variable</span><b>${eur(sc.rv)}</b></div></div>
        <p>La renta fija pasaría del ${pct(sc.now)} al ${pct(sc.after)} de lo invertido.</p>
        <p class="small soft">${Math.abs(diff) < .005 ? 'Ya estás en tu objetivo.' : diff < 0 ? (sc.gap > 1 ? `Aún faltarían ${eur(sc.gap)}. Aportando así cada mes, llegarías en unos ${months} meses.` : 'Con esta aportación llegas al objetivo.') : sc.rf ? 'Con esta aportación vuelves al objetivo.' : 'Estás por encima del objetivo, así que todo va a renta variable.'}</p></section>
      ${acc.length ? `<section class="card"><h2>Cuentas, por banco</h2><ul class="rows">${acc.map(([k, v]) => `<li><div class="row"><span>${esc(k)}</span><b>${eur(v)}</b>${set.noLiquid.includes(k) ? '<small>No cuenta como liquidez</small>' : ''}</div></li>`).join('')}</ul></section>` : ''}</div>
      ${rangeBar()}
      <section class="card wide"><h2>Cómo ha cambiado el reparto</h2><div style="margin-top:12px">${seg('comp', [['eur', 'En euros'], ['pct', 'En porcentaje']], 'range')}</div>
        <div class="chart tall"><canvas id="c-comp" role="img" aria-label="Evolución del patrimonio por clase de activo"></canvas></div>${legend(C.CLASES.filter(c => ranged().some(s => s.b[c])).map(c => [c, NOMBRE[c]]))}</section></div>`;
  }
  function carteraCharts() {
    if (set.view === 'analisis' && pp) return analisisCharts();
    if (set.view !== 'resumen') return;
    const R = ranged(), isP = set.comp === 'pct', cls = C.CLASES.filter(c => R.some(s => s.b[c]));
    chart('c-comp', 'line', R.map(s => mShort(s.ym)), cls.map((c, i) => lineDs(NOMBRE[c], R.map(s => isP ? s.b[c] / s.sum : s.b[c]), '--' + c, { fill: i ? '-1' : 'origin', borderColor: css('--card'), borderWidth: 1.5, tension: 0 })),
      { stacked: true, months: R, fmt: isP ? v => pct(v) : eur, ax: isP ? v => pct(v, 0) : axis, y: isP ? { max: 1 } : {}, footer: isP ? undefined : i => 'Total: ' + eur(C.sum(i.map(x => x.parsed.y))) });
  }

  /* ── Posiciones (Portfolio Performance) ── */
  const when = t => new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
  const day = d => `${+d.slice(8, 10)} ${MES[+d.slice(5, 7) - 1].slice(0, 3)} ${d.slice(0, 4)}`;
  const num = (v, d = 4) => new Intl.NumberFormat('es-ES', { maximumFractionDigits: d, useGrouping: 'always' }).format(v);
  /** Fila del Excel con la que se compara cada cartera de valores: por nombre, o la que elijas en Ajustes. */
  function excelRow(name) {
    if (set.ppMap[name] !== undefined) return set.ppMap[name];
    const k = s => window.VisorParser.norm(s).replace(/\(r[vf]\)|\bib\b/g, '').trim(), A = Object.keys(D.L.assets), n = k(name);
    return A.find(a => k(a) === n) || (/broker|interactive|accion|\bib\b|ibkr/.test(window.VisorParser.norm(name)) ? A.find(a => /accion/.test(k(a))) : '') || '';
  }
  function groups(pos) {
    const T = pos.reduce((a, p) => a + p.value, 0), G = new Map(), put = (n, p, v) => { if (v < .005) return; const g = G.get(n) || { n, v: 0, cost: 0, items: [] }; g.v += v; g.cost += p.cost * (p.value ? v / p.value : 0); g.items.push({ p, v }); G.set(n, g); };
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
    if (!pp) return plainHero('Cartera', stat('Invertido', eur(D.inv), 'según tu Excel') + stat('Rentabilidad', spct(D.r12), 'últimos 12 meses')) + `<div class="wrap grid">${viewBar()}
      <section class="card"><h2>Conecta tu Portfolio Performance</h2><p style="margin-top:8px">Verás cada fondo y acción: lo que vale, lo que has ganado, su rentabilidad anual y sus dividendos.</p>
        <ol class="steps"><li>En el Mac, guarda tu archivo de Portfolio Performance en iCloud Drive.</li><li>Pulsa el botón y elígelo. Vale en .xml y en .portfolio, también con contraseña.</li><li>Cuando lo cambies en el Mac, vuelve a elegirlo aquí.</li></ol>
        <button class="btn" data-act="load">Elegir archivo</button>
        <p class="small soft" style="margin-top:14px">Se lee en este dispositivo. Si tienes valores en otra divisa, la app descarga los cambios oficiales del BCE: solo pide divisas y fechas, nunca tus datos.</p></section></div>`;
    deriveX(); const all = X.pos, open = all.filter(p => p.open), gone = all.filter(p => !p.open).sort((a, b) => b.total - a.total), { L, T } = groups(open), cost = C.sum(open.map(p => p.cost)), y0 = pp.today.slice(0, 4);
    const years = {}; pp.tx.forEach(t => { const y = t.d.slice(0, 4), o = years[y] || (years[y] = { div: 0, fee: 0, tax: 0 }); if (t.t === 'A_DIVIDENDS') o.div += t.v + (t.x || 0); o.fee += (t.c || 0) + (t.t === 'A_FEES' ? t.v : t.t === 'A_FEES_REFUND' ? -t.v : 0); o.tax += (t.x || 0) + (t.t === 'A_TAXES' ? t.v : t.t === 'A_TAX_REFUND' ? -t.v : 0); });
    const from = `${+y0 - 1}${pp.today.slice(4)}`, div12 = C.sum(pp.tx.filter(t => t.t === 'A_DIVIDENDS' && t.d > from).map(t => t.v + (t.x || 0))), noPx = open.filter(p => !p.value), short = all.filter(p => p.short);
    const old = open.filter(p => p.s.pd && (Date.parse(pp.today) - Date.parse(p.s.pd)) / 864e5 > 10), ter = open.filter(p => terOf(p.s)), terV = C.sum(ter.map(p => p.value)), terE = C.sum(ter.map(p => p.value * terOf(p.s)));
    const row = ({ p, v }) => { const g = p.gain * (p.value ? v / p.value : 0); return `<li><button class="row" data-pos="${p.i}"><span class="nm">${esc(nick(p.s))}</span><b>${eur(v)}</b><small>${pct(v / T)} del total</small><small><span class="${tone(g)}">${sgn(g)}</span>, ${set.sort === 'irr' ? (p.irr === null ? 'TIR —' : 'TIR ' + spct(p.irr)) : spct(p.gainPct)}</small></button></li>`; };
    const ys = Object.keys(years).sort().reverse().filter(y => years[y].div || years[y].fee || years[y].tax), mxG = Math.max(...L.map(g => g.v), 1);
    return plainHero('Cartera', stat('Valor hoy', eur(T), `${open.length} posiciones`) + stat('Ganancia latente', sgn(T - cost), spct(cost ? T / cost - 1 : null) + ' sobre lo que costaron') + stat('Dividendos', eur(div12), 'últimos 12 meses, brutos') + stat('Ya realizado', sgn(C.sum(all.map(p => p.total)) - (T - cost)), 'ventas, dividendos y gastos')) +
      `<div class="wrap grid">${viewBar()}
      ${noPx.length || short.length || pp.missing.length ? `<div class="notice wide" style="display:block">${[noPx.length ? `Sin precio: ${noPx.map(p => esc(p.s.n)).join(', ')}.` : '', short.length ? `Más títulos vendidos que comprados: ${short.map(p => esc(p.s.n)).join(', ')}.` : '', pp.missing.length ? `Sin cambio de divisa: ${pp.missing.map(esc).join(', ')}.` : ''].filter(Boolean).join(' ')}</div>` : ''}
      <section class="card"><h2>Tus posiciones</h2><p class="small soft">${esc(pp.fileName)}, leído el ${when(pp.loadedAt)}.${old.length ? ` ${old.length === 1 ? 'Una posición tiene' : old.length + ' posiciones tienen'} el precio de hace más de 10 días.` : ''}</p>
        <div class="pick"><label>Agrupar por<select class="sel" data-in="group"><option value="nada">Sin agrupar</option><option value="cartera" ${set.group === 'cartera' ? 'selected' : ''}>Cartera</option>${pp.tax.filter(t => t.c.some(c => c.a.length)).map(t => `<option value="t:${esc(t.n)}" ${set.group === 't:' + t.n ? 'selected' : ''}>${esc(t.n)}</option>`).join('')}</select></label>
        <label>Ordenar por<select class="sel" data-in="sort">${[['value', 'Valor'], ['gain', 'Ganancia en €'], ['gainPct', 'Ganancia en %'], ['irr', 'Rentabilidad anual']].map(([v, t]) => `<option value="${v}" ${set.sort === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
        ${L.map(g => (g.n ? `<div class="group"><span>${esc(g.n)}</span><span>${eur(g.v)}</span></div>` : '') + `<ul class="rows">${g.items.map(row).join('')}</ul>`).join('')}</section>
      <div style="display:grid;gap:inherit;align-content:start">
      ${L.length > 1 ? `<section class="card"><h2>Reparto</h2><ul class="rows">${L.map(g => `<li><div class="row"><span>${esc(g.n)}</span><b>${pct(g.v / T)}</b><small>${eur(g.v)}</small><small class="${tone(g.v - g.cost)}">${sgn(g.v - g.cost)}</small><span class="track"><i style="width:${g.v / mxG * 100}%"></i></span></div></li>`).join('')}</ul></section>` : ''}
      ${compareCard()}
      <section class="card"><h2>Dividendos y gastos, por año</h2><div class="scroll"><table class="fit"><thead><tr><th>Año</th><th>Dividendos</th><th>Comisiones</th><th>Impuestos</th></tr></thead><tbody>${ys.map(y => `<tr><td>${y}</td><td>${eur(years[y].div)}</td><td>${eur(years[y].fee)}</td><td>${eur(years[y].tax)}</td></tr>`).join('') || '<tr><td>Nada anotado</td></tr>'}</tbody></table></div>
        <p class="small soft" style="margin-top:10px">Comisiones de compraventa e impuestos que has anotado.${terV ? ` Además, los gastos corrientes (TER) de ${ter.length} fondos suman unos ${eur(terE)} al año.` : ''}</p></section>
      ${gone.length ? `<section class="card"><details><summary>Ya vendidas (${gone.length})</summary><ul class="rows">${gone.map(p => `<li><button class="row" data-pos="${p.i}"><span class="nm">${esc(nick(p.s))}</span><b class="${tone(p.total)}">${sgn(p.total)}</b><small>Resultado final</small><small>${spct(p.totalPct)}</small></button></li>`).join('')}</ul></details></section>` : ''}</div></div>`;
  }
  /** Mismo mes en los dos sitios: lo que valía cada cartera en Portfolio Performance y lo que anotaste. */
  function compareCard() {
    const v = PP.portfolioValues(pp, D.L.ym); if (!v) return ''; const by = {}; pp.ports.forEach((n, i) => { const r = excelRow(n); if (r && Math.abs(v[i]) >= 1) by[r] = (by[r] || 0) + v[i]; });
    const L = Object.entries(by).filter(([k]) => D.L.assets[k] !== undefined); if (!L.length) return '';
    return `<section class="card"><h2>¿Cuadra con tu Excel?</h2><p class="small soft">A cierre de ${mName(D.L)}. Los fondos publican su valor con unos días de retraso, así que doy por buena una diferencia de hasta el 2 %.</p><ul class="rows">${L.map(([k, x]) => { const d = D.L.assets[k] - x, ok = Math.abs(d) <= Math.max(50, Math.abs(x) * .02); return `<li><div class="row"><span>${esc(k)}</span><span class="tag ${ok ? '' : 'warn'}">${ok ? 'Cuadra' : eur(Math.abs(d)) + (d > 0 ? ' más' : ' menos') + ' en el Excel'}</span><small>Excel: ${eur(D.L.assets[k])}</small><small>Portfolio: ${eur(x)}</small></div></li>`; }).join('')}</ul></section>`;
  }
  const TIPO = { BUY: 'Compra', SELL: 'Venta', DELIVERY_INBOUND: 'Entrada', DELIVERY_OUTBOUND: 'Salida', TRANSFER: 'Traspaso', A_DIVIDENDS: 'Dividendo', A_FEES: 'Comisión', A_FEES_REFUND: 'Comisión devuelta', A_TAXES: 'Impuesto', A_TAX_REFUND: 'Impuesto devuelto' };
  function openPos(i) {
    const p = deriveX().pos.find(x => x.i === i); if (!p) return; const s = p.s, T = C.sum(X.pos.map(x => x.value)), avg = p.q > 0 ? p.cost / p.q : null;
    const list = [...p.tx].reverse(), li = t => `<li><div class="row"><span>${TIPO[t.t] || t.t}</span><b>${eur(t.v)}</b><small>${day(t.d)}</small><small>${t.q && !t.t.startsWith('A_') ? num(t.q) + ' títulos' : ''}</small></div></li>`;
    openSheet(s.n, `<p class="small soft">${[s.isin, s.tic, s.cur && s.cur !== pp.base ? 'Cotiza en ' + s.cur : ''].filter(Boolean).map(esc).join(', ')}</p>
      <dl class="stats">${p.open ? stat('Valor', eur(p.value), pct(p.value / T) + ' de la cartera') + stat('Ganancia latente', `<span class="${tone(p.gain)}">${sgn(p.gain)}</span>`, spct(p.gainPct)) : ''}
        ${stat('Resultado total', `<span class="${tone(p.total)}">${sgn(p.total)}</span>`, 'con ventas y dividendos')}${stat('Rentabilidad anual', p.irr === null ? '—' : spct(p.irr), 'TIR desde la primera compra')}
        ${p.open ? stat('Títulos', num(p.q), avg !== null ? `a ${set.hide ? '••' : num(avg, 2)} € de media` : '') + stat('Precio', s.pc === null ? '—' : num(s.pc, 2) + ' ' + esc(s.cur || ''), s.pd ? day(s.pd) : '') : ''}
        ${p.div ? stat('Dividendos', eur(p.div), 'brutos, en total') : ''}${p.fee ? stat('Comisiones', eur(p.fee), 'anotadas') : ''}</dl>
      <div class="chart"><canvas id="c-pos" role="img" aria-label="Precio y operaciones"></canvas></div>${legend([['blue', 'Precio en euros'], ['RF', 'Compras'], ['Fijos', 'Ventas']])}
      ${p.open ? `<div class="set" style="margin-top:14px"><span>Gastos corrientes al año (TER)</span><span class="in" style="margin:0"><input type="number" inputmode="decimal" min="0" max="10" step="0.01" data-ter="${esc(terKey(s))}" value="${terOf(s) ? +(terOf(s) * 100).toFixed(3) : ''}" placeholder="—" aria-label="TER de ${esc(s.n)}">%</span></div>` : ''}
      <h3>Operaciones</h3><ul class="rows">${list.slice(0, 8).map(li).join('')}</ul>${list.length > 8 ? `<details><summary style="font-size:16px">Las ${list.length - 8} anteriores</summary><ul class="rows">${list.slice(8).map(li).join('')}</ul></details>` : ''}`);
    const f = p.tx[0].d.slice(0, 7), end = p.open ? pp.months.length - 1 : pp.months.indexOf(p.tx.at(-1).d.slice(0, 7)), a = Math.max(0, pp.months.indexOf(f)), ms = pp.months.slice(a, (end < 0 ? pp.months.length - 1 : end) + 1), px = s.h.slice(a, a + ms.length);
    if (p.open) { ms.push(pp.today.slice(0, 7)); px.push(s.p); }
    if (!px.some(v => v !== null)) { $('#c-pos').parentNode.innerHTML = '<p class="soft">Portfolio Performance no tiene precios de este valor en estas fechas.</p>'; return; }
    const at = re => ms.map((m, k) => px[k] !== null && p.tx.some(t => re.test(t.t) && t.d.slice(0, 7) === m) ? px[k] : null), mark = (l, d, c) => ({ label: l, data: d, borderColor: css('--card'), backgroundColor: css(c), pointRadius: 5, pointHoverRadius: 6, pointBorderWidth: 1.5, showLine: false, noTip: true });
    const price = v => v === null ? '—' : num(v, 2) + '\u00a0€';
    chart('c-pos', 'line', ms.map(mShort), [mark('Ventas', at(/^(SELL|DELIVERY_OUTBOUND)$/), '--Fijos'), mark('Compras', at(/^(BUY|DELIVERY_INBOUND)$/), '--RF'), lineDs('Precio', px, '--blue', { spanGaps: true }), ...(avg && p.open ? [lineDs('Tu precio medio', ms.map(() => avg), '--soft', { borderDash: [5, 4], borderWidth: 1.4, pointHoverRadius: 0 })] : [])], { zero: false, fmt: price, ax: v => num(v, 2) });
  }
  function ppSettings() {
    if (!pp) return '<p class="small soft">Sin conectar. Hazlo desde Cartera, en Posiciones.</p>';
    return `<p>${esc(pp.fileName)} <span class="soft">leído el ${when(pp.loadedAt)}, con ${X || deriveX() ? X.pos.filter(p => p.open).length : 0} posiciones${pp.local.length ? '. Divisas según tus operaciones' : ''}</span></p>
      ${pp.ports.map(n => `<div class="set"><span>${esc(n)} se compara con</span><select class="sel" data-pmap="${esc(n)}" aria-label="Fila del Excel para ${esc(n)}"><option value="">Nada</option>${Object.keys(D.L.assets).map(a => `<option ${excelRow(n) === a ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select></div>`).join('')}
      <div class="acts"><button class="btn line" data-act="ppOff">Desvincular</button></div>`;
  }

  /* ── Análisis (Portfolio Performance) ── */
  const terKey = s => s.isin || s.n, terOf = s => { const v = set.ter[terKey(s)] ?? s.ter ?? 0; return v > .15 ? v / 100 : v; };
  const mainPort = p => { const e = Object.entries(p.by).sort((a, b) => b[1] - a[1])[0]; return e ? pp.ports[e[0]] || '' : ''; };
  const kindOf = p => { const n = mainPort(p), r = excelRow(n); return r ? C.classOf(r, set.map) : window.VisorParser.autoClass(n) === 'RF' ? 'RF' : 'RV'; };
  const isRF = p => kindOf(p) === 'RF', isStock = p => /accion/i.test(window.VisorParser.norm(excelRow(mainPort(p))));
  const realMonths = i => { const s = pp.sec[i]; return s.h.filter(v => v !== null).length; };
  /** Con qué se puede comparar: índices del archivo o un fondo tuyo con historial. */
  const benches = () => [...indices().filter(s => realMonths(s.i) > 23), ...X.pos.filter(p => p.open && !isStock(p) && realMonths(p.i) > 35).map(p => ({ ...p.s, i: p.i, own: true }))];
  /** Por defecto: un índice mundial del archivo; si no hay, tu mayor fondo de bolsa mundial. Nunca uno mixto o parcial. */
  function anBench() {
    const L = benches(), w = /world|mundial|acwi|global stock|global equity/i, no = /small|alloc|\d\d\s?\/\s?\d\d|value|emerg|mixt|balanced|bond|treasury|renta fija/i, val = s => (X.pos.find(p => p.i === s.i) || {}).value || 0, big = a => a.sort((x, y) => val(y) - val(x))[0], good = L.filter(s => w.test(s.n) && !no.test(s.n));
    return L.find(s => s.n === set.anBench) || good.find(s => !s.own) || big(good) || L.find(s => !s.own) || big(L.filter(s => !no.test(s.n) && !isRF(X.pos.find(p => p.i === s.i)))) || L[0] || null;
  }
  const refName = b => b.own ? nick(b) : 'el índice';
  function calcAn() {
    deriveX(); const b = anBench(), key = (b ? b.i : '') + JSON.stringify(set.ppMap) + JSON.stringify(set.map);
    if (X.an && X.an.key === key) return X.an;
    const B = X.B || (X.B = AN.build(pp)), open = X.pos.filter(p => p.open && p.value > 0), T = C.sum(open.map(p => p.value)), all = AN.series(B, () => true);
    const ports = pp.ports.map((n, f) => ({ n, f, s: AN.series(B, x => x === String(f)) })).filter(x => x.s.V[B.M] > 1).sort((a, c) => c.s.V[B.M] - a.s.V[B.M]);
    return X.an = { key, b, B, open, T, all, ports, br: b ? AN.benchReturns(B, b.i) : null, vs: b ? AN.versus(B, X.pos, b.i, PP.irr) : [], risk: AN.risk(B, open), crises: AN.crises(B, open), mix: AN.mix(B, open, isRF) };
  }
  // Enlace de verdad y no botón: Safari trata un botón como un bloque y descuadra los nombres de varias líneas.
  const link = p => `<a class="lk" href="#" role="button" data-pos="${p.i}">${esc(nick(p.s))}</a>`;

  /** Avisos a partir de tus límites y tus datos. Describen, no dicen qué comprar o vender. */
  function watch(A) {
    const o = [], said = new Set(), add = (t, d) => o.push({ t, d }), rf = C.splitContribution(D.L.b, set.contrib, set.targetRF / 100), dif = rf.now - set.targetRF / 100, R = A.risk;
    if (Math.abs(dif) >= .02) add(`Renta fija en el ${pct(rf.now)}, con objetivo del ${set.targetRF} %`, dif < 0 ? `Faltan ${eur(-dif * D.inv)} para llegar. En Resumen tienes el reparto de la próxima aportación.` : `Sobran ${eur(dif * D.inv)}. Se corrige solo si las próximas aportaciones van a renta variable.`);
    A.open.filter(p => isStock(p) && p.value / A.T > set.maxStock / 100).forEach(p => add(`${link(p)} pesa un ${pct(p.value / A.T)}`, `Tu límite por acción es el ${num(set.maxStock)} %.`));
    if (R) R.L.filter(x => x.share > .1 && x.share > x.w * 1.8).slice(0, 2).forEach(x => add(`${link(x.p)} pone más riesgo del que parece`, `Es el ${pct(x.w)} de la cartera, pero causa el ${pct(x.share)} de sus subidas y bajadas.`));
    A.open.filter(p => p.gainPct !== null && p.gainPct < -.3).slice(0, 3).forEach(p => said.add(p.i) && add(`${link(p)} está un ${pct(-p.gainPct, 0)} por debajo de lo que te costó`, '¿Sigue en pie el motivo por el que la compraste? Eso pesa más que la caída.'));
    A.vs.filter(v => v.ok && v.q.open && !said.has(v.q.i) && !isRF(v.q) && v.years >= 3 && v.mine !== null && v.theirs !== null && v.theirs - v.mine > .02).sort((a, b) => a.diff - b.diff).slice(0, 3).forEach(v => add(`${link(v.q)} ha rendido menos que ${esc(refName(A.b))} en ${N0.format(v.years)} años`, `Te ha dado un ${pct(v.mine)} anual. Con el mismo dinero y las mismas fechas, la referencia habría dado un ${pct(v.theirs)}.`));
    if (R) R.pairs.filter(x => x.c >= .985).slice(0, 2).forEach(x => add(`${link(x.a.p)} y ${link(x.b.p)} se mueven igual`, 'Entre los dos no diversifican. Si los tienes repetidos a propósito, no hay nada que hacer.'));
    const small = A.open.filter(p => p.value / A.T < set.minPos / 100); if (small.length > 2) add(`${small.length} posiciones pesan menos del ${num(set.minPos)} %`, `Suman un ${pct(C.sum(small.map(p => p.value)) / A.T)}. Aunque una se duplique, apenas moverá el total.`);
    const noTer = A.open.filter(p => !isStock(p) && !terOf(p.s)); if (noTer.length) add(`${noTer.length === 1 ? 'Hay 1 fondo' : `Hay ${noTer.length} fondos`} sin gastos anotados`, `Toca cada uno y pon su TER para ver lo que te cuesta: ${noTer.slice(0, 4).map(p => link(p)).join(', ')}${noTer.length > 4 ? '…' : ''}.`);
    return o;
  }

  function analisis() {
    const A = calcAn(), { B, b, risk: R } = A, n = +set.anMonths, short = s => esc(s.length > 34 ? s.slice(0, 32) + '…' : s);
    const vs = A.vs.filter(v => v.ok), vo = vs.filter(v => v.q.open), dT = C.sum(vs.map(v => v.diff)), bad = A.vs.filter(v => !v.ok).length;
    const row = (name, val, l, r, w, cls, mark) => `<li><div class="row"><span class="nm">${name}</span><b>${val}</b><small>${l}</small><small>${r}</small>${w === null ? '' : `<span class="track"><i class="${cls || ''}" style="width:${Math.max(0, Math.min(100, w))}%"></i>${mark === undefined ? '' : `<u style="left:${Math.min(100, mark)}%"></u>`}</span>`}</div></li>`;
    const mxV = Math.max(1, ...vo.map(v => Math.abs(v.diff))), vrow = v => row(link(v.q), `<span class="${tone(v.diff)}">${sgn(v.diff)}</span>`, `Tú: ${v.mine === null ? '—' : spct(v.mine)} anual`, `Referencia: ${v.theirs === null ? '—' : spct(v.theirs)}`, Math.abs(v.diff) / mxV * 100, v.diff < 0 ? 'down' : '');
    const more = (L, f, a, t) => L.slice(0, a).map(f).join('') + (L.length > a ? `</ul><details><summary style="font-size:16px">${t || 'Ver las demás'} (${L.length - a})</summary><ul class="rows">${L.slice(a).map(f).join('')}</ul></details><ul class="rows">` : '');
    const vsort = [...vo].sort((x, y) => Math.abs(y.diff) - Math.abs(x.diff));
    const con = AN.contribution(B, n), mxC = Math.max(1, ...con.map(c => Math.abs(c.v))), up = con.filter(c => c.v > 0), dn = con.filter(c => c.v < 0).reverse(), pos = i => X.pos.find(p => p.i === i), crow = c => { const p = pos(c.s); return p ? row(link(p), `<span class="${tone(c.v)}">${sgn(c.v)}</span>`, '', '', Math.abs(c.v) / mxC * 100, c.v < 0 ? 'down' : '') : ''; };
    const tr = r => [12, 36, 60].map(k => { const v = AN.trailing(B, r, k); return `<td>${v === null ? '—' : spct(v)}</td>`; }).join(''), estd = k => { const a = AN.start(B, k), s = A.all; return s.V.slice(a).some((v, i) => v && s.E[a + i] / v > .1); };
    const y1 = AN.trailing(B, A.all.r, 12), mxR = R ? Math.max(...R.L.map(x => Math.max(x.share, x.w))) : 1;
    const calm = R ? R.L.filter(x => x.rho !== null && x.w > .01).sort((x, y) => x.rho - y.rho).slice(0, 4) : [], pairs = R ? R.pairs.filter(x => x.a.w > .01 && x.b.w > .01).slice(0, 4) : [];
    const ter = A.open.filter(p => terOf(p.s)), terE = C.sum(ter.map(p => p.value * terOf(p.s))), terV = C.sum(ter.map(p => p.value)), g = set.ret / 100, cost20 = C.sum(ter.map(p => p.value * (Math.pow(1 + g, 20) - Math.pow(1 + g - terOf(p.s), 20)))), terS = [...ter].sort((x, y) => y.value * terOf(y.s) - x.value * terOf(x.s));
    const ws = A.open.map(p => p.value / A.T).sort((x, y) => y - x), eff = 1 / C.sum(ws.map(w => w * w)), cur = {}; A.open.filter(isStock).forEach(p => { const c = p.s.cur || '?'; cur[c] = (cur[c] || 0) + p.value; }); const curL = Object.entries(cur).sort((x, y) => y[1] - x[1]);
    const w = watch(A), M = A.mix;
    return plainHero('Cartera', stat('Último año', y1 === null ? '—' : spct(y1), 'con precios de mercado') + stat('Frente a la referencia', b ? sgn(dT) : '—', b ? short(nick(b)) : 'sin índice en el archivo') + stat('Volatilidad', R ? pct(R.vol) : '—', 'anual, con tus pesos de hoy') + stat('Mayor caída', R ? pct(R.dd) : '—', R ? `en los últimos ${R.months} meses` : '')) +
      `<div class="wrap grid">${viewBar()}<div class="wide" style="margin-top:-4px">${seg('anTab', [['avisos', 'Avisos'], ['resultados', 'Resultados'], ['riesgo', 'Riesgo'], ['plan', 'Plan']], 'view')}</div>${({
      avisos: () => `<section class="card wide"><h2>Cosas a mirar</h2>${w.length ? `<ul class="watch">${w.map(x => `<li><b>${x.t}</b><p>${x.d}</p></li>`).join('')}</ul>` : '<p class="lead">Nada fuera de tus límites.</p>'}
        <details><summary style="font-size:16px">Cambiar mis límites</summary><div class="fields" style="margin-top:4px"><label class="f">Peso máximo de una acción<span class="in"><input type="number" inputmode="decimal" min="1" max="100" step="1" data-in="maxStock" value="${set.maxStock}">%</span></label><label class="f">Posición pequeña, menos de<span class="in"><input type="number" inputmode="decimal" min="0" max="20" step="0.5" data-in="minPos" value="${set.minPos}">%</span></label></div></details>
        <p class="small soft" style="margin-top:10px">Son avisos según tus límites y tus datos. No son recomendaciones de comprar o vender.</p></section>
      <section class="card"><h2>Coméntalo con Claude</h2><p style="margin-top:8px">Copia un resumen de este análisis para pegarlo en una conversación. Lleva nombres y porcentajes, sin ningún importe.</p><div class="acts"><button class="btn" data-act="copy">Copiar resumen</button></div></section>
      <section class="card"><h2>Concentración</h2><dl class="stats">${stat('Las 5 mayores', pct(C.sum(ws.slice(0, 5)), 0), 'de lo invertido')}${stat('Equivale a', N1.format(eff), `posiciones iguales, de ${ws.length}`)}</dl>
        ${curL.length ? `<div class="group"><span>Divisa de tus acciones</span></div><ul class="rows">${curL.map(([c, v]) => row(esc(c), pct(v / C.sum(curL.map(x => x[1])), 0), '', '', v / curL[0][1] * 100)).join('')}</ul><p class="small soft">Es la divisa en que cotizan. Los fondos en euros también invierten en dólares y otras divisas.</p>` : ''}</section>`,
      resultados: () => `<section class="card"><h2>${b && b.own ? '¿Y si lo hubieras puesto todo en un solo fondo?' : '¿Y si lo hubieras puesto todo en el índice?'}</h2>${b ? `<label class="pick" style="grid-template-columns:1fr"><span style="font-size:14px;color:var(--soft)">Comparar con<select class="sel" data-in="anBench">${benches().map(s => `<option value="${esc(s.n)}" ${s.i === b.i ? 'selected' : ''}>${esc(nick(s))}${s.own ? ' (lo tienes)' : ''}</option>`).join('')}</select></span></label>
        <p class="lead">El mismo dinero, en las mismas fechas, valdría hoy <b>${eur(Math.abs(dT))} ${dT > 0 ? 'menos' : 'más'}</b>.</p>
        <ul class="rows">${more(vsort, vrow, 6)}</ul>
        <p class="small soft" style="margin-top:8px">El total incluye lo que ya vendiste. ${b.own ? 'No hay ningún índice en tu archivo: si añades el MSCI World en Portfolio Performance, se usará ese. ' : 'Si el índice no suma dividendos, sale un poco peor de lo real. '}Tu renta fija también se compara, aunque su papel sea otro.${bad ? ` ${bad === 1 ? 'Una posición queda' : bad + ' posiciones quedan'} fuera: la referencia no tiene precios tan antiguos.` : ''}</p>` : '<p class="small soft" style="margin-top:8px">Añade un índice, como el MSCI World, en Portfolio Performance, descarga sus precios y vuelve a elegir el archivo.</p>'}</section>
      <section class="card"><h2>Qué ha sumado y qué ha restado</h2><div style="margin-top:12px">${seg('anMonths', [[1, '1 mes'], [12, '1 año'], [36, '3 años'], [999, 'Todo']])}</div>
        <p><b class="${tone(C.sum(con.map(c => c.v)))}">${sgn(C.sum(con.map(c => c.v)))}</b> <span class="soft">en total, sin contar aportaciones</span></p>
        <ul class="rows">${more(up, crow, 4, 'Ver las demás que suman')}</ul>${dn.length ? `<div class="group"><span>Restan</span></div><ul class="rows">${more(dn, crow, 4, 'Ver las demás que restan')}</ul>` : ''}</section>
      <section class="card wide"><h2>Rentabilidad por cartera</h2><div class="chart tall"><canvas id="c-ports" role="img" aria-label="Evolución de cada cartera frente al índice"></canvas></div><div id="l-ports"></div>
        <div class="scroll"><table class="fit"><thead><tr><th>Cartera</th><th>1 año</th><th>3 años</th><th>5 años</th></tr></thead><tbody>${A.ports.map(p => `<tr><td>${esc(p.n)}</td>${tr(p.s.r)}</tr>`).join('')}<tr class="on"><td>Total</td>${tr(A.all.r)}</tr>${b ? `<tr><td>${short(nick(b))}</td>${tr(A.br)}</tr>` : ''}</tbody></table></div>
        <p class="small soft" style="margin-top:10px">Anual y sin que influyan las aportaciones. No cuenta el dinero sin invertir.${estd(60) ? ' En parte de estos años no había precios y uso los de tus operaciones.' : ''}</p></section>
      <section class="card"><h2>Lo que cuestan tus fondos</h2>${ter.length ? `<p class="lead"><b>${eur(terE)}</b> al año, un ${pct(terE / terV, 2)} de media.</p><p class="small soft">Ya está descontado de su valor: no lo ves como un cargo. En 20 años, sin aportar más y al ${num(set.ret)} % anual, serían unos ${eur(cost20)} menos.</p>
        <ul class="rows">${more(terS, p => row(link(p), eur(p.value * terOf(p.s)), `${pct(terOf(p.s), 2)} al año`, '', p.value * terOf(p.s) / (terS[0].value * terOf(terS[0].s)) * 100), 6)}</ul>` : '<p class="small soft" style="margin-top:8px">Ningún fondo tiene los gastos anotados. Toca un fondo en Posiciones y escribe su TER, que viene en su ficha.</p>'}</section>`,
      riesgo: () => `${R ? `<section class="card"><h2>Quién pone el riesgo</h2><p class="small soft">La barra es la parte de las subidas y bajadas que causa cada posición. La marca, lo que pesa.</p>
        <ul class="rows">${more(R.L, x => row(link(x.p), pct(x.share), `Pesa un ${pct(x.w)}`, `Volatilidad ${pct(x.vol, 0)}`, x.share / mxR * 100, '', x.w / mxR * 100), 7)}</ul>${R.out.length ? `<p class="small soft">Sin historial suficiente: ${R.out.map(x => esc(nick(x.p.s))).join(', ')}.</p>` : ''}</section>
      <section class="card"><h2>Qué amortigua y qué se repite</h2><p class="small soft">De −1 a 1. Cerca de 1, se mueve igual que el resto; cerca de 0 o por debajo, compensa.</p>
        <div class="group"><span>Lo que menos se parece al resto</span></div><ul class="rows">${calm.map(x => row(link(x.p), minus(N2.format(x.rho)), `Pesa un ${pct(x.w)}`, '', null)).join('')}</ul>
        ${pairs.length ? `<div class="group"><span>Los más parecidos entre sí</span></div><ul class="rows">${pairs.map(x => row(`${link(x.a.p)} y ${link(x.b.p)}`, minus(N2.format(x.c)), `Juntos pesan un ${pct(x.a.w + x.b.w)}`, '', null)).join('')}</ul>` : ''}</section>` : `<section class="card"><h2>Riesgo</h2><p class="small soft">Hace falta al menos un año de precios en Portfolio Performance para calcularlo.</p></section>`}
      ${A.crises.length ? `<section class="card"><h2>Si se repitiera una crisis</h2><p class="small soft">Lo que le habría pasado a tu cartera de hoy, con los precios de entonces.</p><ul class="rows">${A.crises.map(c => `<li><div class="row"><span class="nm">${c.n}</span><b class="${tone(c.eur)}">${sgn(c.eur)}</b><small>${c.low ? `Lo peor: ${esc(nick(c.low.p.s))}, ${spct(c.low.r, 0)}` : ''}</small><small>${spct(c.r)}</small><small style="grid-column:1/-1">Lo que mejor aguantó: ${esc(nick(c.high.p.s))}, ${spct(c.high.r, 0)}.${c.cover < .95 ? ` Hay precios del ${pct(c.cover, 0)} de la cartera; el resto se estima.` : ''}</small></div></li>`).join('')}</ul><p class="small soft">No incluye coberturas con opciones ni el efectivo.</p></section>` : ''}`,
      plan: () => `${M ? mixCard(A, M) : '<section class="card wide"><h2>Proyección</h2><p class="small soft">Hacen falta dos años de precios de al menos un fondo de renta fija y otro de renta variable.</p></section>'}
      ${targetCard(A)}`
      }[set.anTab] || (() => ''))()}</div>`;
  }

  /** Proyección a 10 años según cuánta renta fija haya, con la volatilidad real de tus posiciones. */
  const mixReal = s => (1 + ((1 - s) * set.retRV + s * set.retRF) / 100) / (1 + set.infl / 100) - 1;
  const mixRun = (A, s) => { const k = [A.T, s, set.contrib, set.retRV, set.retRF, set.infl].join(), c = X.mc || (X.mc = {}); return c[k] || (c[k] = C.monteCarlo({ inv: A.T, cash: 0, monthly: set.contrib, real: mixReal(s), vol: A.mix.at(s).vol / Math.sqrt(12), years: 10, goal: Infinity })); };
  function mixCard(A, M) {
    const now = C.sum(A.open.filter(isRF).map(p => p.value)) / A.T, L = [...new Set([0, .15, .3, .45, set.targetRF / 100])].sort((a, b) => a - b), fld = (t, k, v, u, st) => `<label class="f">${t}<span class="in"><input type="number" inputmode="decimal" min="0" step="${st}" data-in="${k}" value="${v}" ${u === '%' ? 'max="20"' : ''}>${u}</span></label>`;
    return `<section class="card wide"><h2>Tu cartera dentro de 10 años, con más o menos renta fija</h2><p class="small soft">En euros de hoy. La rentabilidad la pones tú; las subidas y bajadas son las de tus fondos y acciones en los últimos ${M.months} meses.</p>
      <div class="fields">${fld('Renta variable, al año', 'retRV', set.retRV, '%', .5)}${fld('Renta fija, al año', 'retRF', set.retRF, '%', .5)}${fld('Aportas al mes', 'contrib', set.contrib, '€', 100)}${fld('Inflación', 'infl', set.infl, '%', .5)}</div>
      <div class="chart tall"><canvas id="c-mix" role="img" aria-label="Proyección a 10 años"></canvas></div><p class="small soft" style="margin-top:8px">Con el ${pct(now)} de renta fija que tienes ahora en Portfolio Performance.</p>
      <div class="scroll"><table class="fit"><thead><tr><th>Renta fija</th><th>Peor caída</th><th>Si va mal</th><th>Mediana</th><th>Si va bien</th></tr></thead><tbody>${L.map(s => { const m = M.at(s), r = mixRun(A, s), z = i => set.hide ? '••••' : N0.format(r.bands[i].at(-1) / 1000) + '\u00a0k€'; return `<tr class="${Math.abs(s - set.targetRF / 100) < .001 ? 'on' : ''}"><td>${pct(s, 0)}</td><td>${pct(m.dd)}</td><td>${z(0)}</td><td><b>${z(2)}</b></td><td>${z(4)}</td></tr>`; }).join('')}</tbody></table></div>
      <p class="small soft" style="margin-top:10px">La fila marcada es tu objetivo. «Peor caída» es la que habría tenido esa mezcla en estos ${M.months} meses, no la peor posible. ${M.rho > .4 ? 'En este periodo tu renta fija se ha movido bastante a la vez que la bolsa, así que ha amortiguado poco.' : M.rho < 0 ? 'En este periodo tu renta fija ha tendido a subir cuando la bolsa bajaba.' : 'En este periodo tu renta fija se ha movido poco a la vez que la bolsa.'} k€ son miles de euros. No es una predicción.</p></section>`;
  }
  /** Solo si en Portfolio Performance has puesto porcentajes objetivo a las clases de una clasificación. */
  function targetCard(A) {
    const out = pp.tax.map(t => {
      const root = t.c.findIndex(c => c.p === null || c.p === -1), top = t.c.map((c, i) => ({ c, i })).filter(x => x.c.p === root && x.i !== root); if (top.filter(x => x.c.g > 0).length < 2 || Math.abs(C.sum(top.map(x => x.c.g || 0)) - 1) > .01) return '';
      const up = i => { let k = i; while (t.c[k] && t.c[k].p !== root && t.c[k].p >= 0 && t.c[k].p !== null) k = t.c[k].p; return k; }, v = {}; t.c.forEach((c, i) => c.a.forEach(([s, x]) => { const p = A.open.find(q => q.i === s); if (p && i !== root) v[up(i)] = (v[up(i)] || 0) + p.value * x; }));
      const T = C.sum(Object.values(v)); if (!T) return ''; const L = AN.toTarget(top.map(x => ({ n: x.c.n, v: v[x.i] || 0, t: x.c.g })), set.contrib), mx = Math.max(...L.map(l => Math.max(l.v / T, l.t)));
      return `<section class="card"><h2>${esc(t.n)}: tu reparto y tu objetivo</h2><p class="small soft">Con los porcentajes que pusiste en Portfolio Performance. La marca es el objetivo.</p><ul class="rows">${L.map(l => `<li><div class="row"><span>${esc(l.n)}</span><b>${pct(l.v / T)}</b><small>Objetivo: ${pct(l.t, 0)}</small><small>${l.add >= 1 ? `Aportar ${eur(l.add)}` : 'Sin aportar este mes'}</small><span class="track"><i style="width:${l.v / T / mx * 100}%"></i><u style="left:${l.t / mx * 100}%"></u></span></div></li>`).join('')}</ul><p class="small soft">Reparte ${eur(set.contrib)} para acercarte al objetivo sin vender.</p></section>`;
    }).filter(Boolean); return out.join('');
  }
  function analisisCharts() {
    const A = X.an, { B, b } = A; if (set.anTab === 'plan') return mixChart(A); if (set.anTab !== 'resultados') return;
    const a = Math.max(1, AN.start(B, 36)), lab = ['', ...B.grid.slice(a)].map((g, i) => mShort((i ? g : B.grid[a - 1]).slice(0, 7)));
    const idx = r => { let v = 100, on = false; return [100, ...r.slice(a).map(x => { if (x === null) return on ? v : null; on = true; return v *= 1 + x; })]; }, cols = ['blue', 'RF', 'Oro', 'Cash'], P = A.ports.filter(p => p.s.r.slice(a).filter(x => x !== null).length > 5 && p.s.r[a] !== null).slice(0, 4), e = v => v === null ? '—' : N0.format(v) + '\u00a0€';
    chart('c-ports', 'line', lab, [...P.map((p, i) => lineDs(p.n, idx(p.s.r), '--' + cols[i])), ...(b ? [lineDs(nick(b), idx(A.br), '--ink', { borderDash: [5, 4], borderWidth: 1.6 })] : [])], { zero: false, fmt: e, ax: e });
    $('#l-ports').innerHTML = `<p class="small soft" style="margin-top:10px">100 € puestos en cada cartera hace tres años.</p>` + legend([...P.map((p, i) => [cols[i], p.n]), ...(b ? [['ink', nick(b)]] : [])]);
  }
  function mixChart(A) {
    if (A.mix) {
      const now = C.sum(A.open.filter(isRF).map(p => p.value)) / A.T, r = mixRun(A, now), k = r.bands[0].map((_, i) => i).filter(i => i % 3 === 0), pick = j => k.map(i => r.bands[j][i]), blue = css('--blue'), area = (t, j, fill, al) => lineDs(t, pick(j), '--blue', { borderWidth: 0, fill, backgroundColor: blue + al, pointHoverRadius: 0 });
      chart('c-mix', 'line', k.map(i => { const m = addMonths({ y: +pp.today.slice(0, 4), m: +pp.today.slice(5, 7) }, i); return MES[m.m - 1].slice(0, 3) + ' ' + m.y; }), [lineDs('Mediana', pick(2), '--blue', { borderWidth: 3 }), area('5 % mejor', 4, false, '1f'), area('1 de cada 4 va mejor', 3, 1, '1f'), area('1 de cada 4 va peor', 1, 2, '47'), area('5 % peor', 0, 3, '1f')], { xt: { autoSkip: false, callback(v) { return v % 8 === 0 ? this.getLabelForValue(v).split(' ')[1] : ''; } } });
    }
  }
  async function copySummary() {
    const A = calcAn(), R = A.risk, b = A.b, f = v => v === null || v === undefined ? 's/d' : pct(v), L = [];
    L.push(`Resumen de mi cartera a ${when(Date.parse(pp.today))} (sin importes).`, `Objetivo de renta fija: ${set.targetRF} %. Ahora: ${pct(C.splitContribution(D.L.b, 0, 0).now)}. Límite por acción: ${num(set.maxStock)} %.`, '');
    L.push('Posiciones (peso | ganancia latente | TIR anual | TIR de la referencia con los mismos flujos | parte del riesgo | TER):');
    A.open.forEach(p => { const v = A.vs.find(x => x.q.i === p.i), r = R && R.L.find(x => x.p.i === p.i); L.push(`- ${p.s.n} [${mainPort(p)}]: ${f(p.value / A.T)} | ${f(p.gainPct)} | ${f(p.irr)} | ${v && v.ok ? f(v.theirs) : 's/d'} | ${r ? f(r.share) : 's/d'} | ${terOf(p.s) ? pct(terOf(p.s), 2) : 's/d'}`); });
    L.push('', b ? `Referencia usada: ${b.n}${b.own ? ' (un fondo mío, no un índice)' : ''}.` : 'Sin referencia.', 'Rentabilidad anual a 1, 3 y 5 años:'); [...A.ports.map(p => [p.n, p.s.r]), ['Total', A.all.r], ...(b ? [[b.n, A.br]] : [])].forEach(([n, r]) => L.push(`- ${n}: ${[12, 36, 60].map(k => f(AN.trailing(A.B, r, k))).join(' | ')}`));
    if (R) { L.push('', `Volatilidad anual: ${pct(R.vol)}. Mayor caída en ${R.months} meses: ${pct(R.dd)}.`); if (R.pairs.length) L.push('Pares más correlacionados: ' + R.pairs.slice(0, 4).map(x => `${x.a.p.s.n} / ${x.b.p.s.n} (${N2.format(x.c)})`).join('; ') + '.'); }
    A.crises.forEach(c => L.push(`${c.n}: ${spct(c.r)} con la cartera de hoy.`));
    const w = document.createElement('div'); L.push('', 'Avisos de la app:'); watch(A).forEach(x => { w.innerHTML = x.t + '. ' + x.d; const t = w.textContent; L.push('- ' + (/€/.test(t) ? t.replace(/[\d.•]+\s€/g, '(importe)') : t)); });
    L.push('', 'Ayúdame a pensar en esta cartera: qué puntos débiles ves, qué preguntas debería hacerme y qué datos faltan antes de decidir.');
    const txt = L.join('\n'); try { await navigator.clipboard.writeText(txt); toast('Resumen copiado'); } catch { openSheet('Resumen', `<p class="soft">Mantén pulsado el texto para copiarlo.</p><textarea class="pass" style="height:50vh;padding:12px;font-size:14px" readonly>${esc(txt)}</textarea>`); }
  }

  /* ── Ingresos y gastos ── */
  function flujo() {
    const ys = D.years.filter(y => y.gasCat), y = ys.find(a => a.y === catYear) || ys.at(-1), prev = ys.find(a => a.y === y.y - 1);
    const same = k => D.S.filter(s => s.y === y.y - 1 && s.m <= y.n).reduce((a, s) => a + (s.gasCat[k] || 0), 0);
    const cats = [...new Set([...Object.keys(y.gasCat), ...(prev ? Object.keys(prev.gasCat) : [])])].map(k => [k, y.gasCat[k] || 0, same(k)]).filter(c => c[1] || c[2]).sort((a, b) => b[1] - a[1]);
    const mx = Math.max(...cats.map(c => Math.max(c[1], c[2])), 1), R = ranged(), pg = C.sum(cats.map(c => c[2])), free = C.sum(D.l12.map(s => s.aho)) / (D.gas12 / D.k / 30.4);
    const incs = Object.entries(y.ingCat).filter(c => c[1]).sort((a, b) => b[1] - a[1]);
    return plainHero('Ingresos y gastos', stat('Ingresos al mes', eur(D.ing12 / D.k), 'media de 12 meses') + stat('Gastos al mes', eur(D.gas12 / D.k), 'media de 12 meses') + stat('Tasa de ahorro', pct(D.aho12 / D.ing12), 'últimos 12 meses') + stat('Vida comprada', N0.format(free) + ' días', 'con lo ahorrado en 12 meses')) +
      `<div class="wrap grid">
      <section class="card"><h2>En qué se va el dinero</h2>
        <div class="seg" style="margin-top:12px" role="group">${ys.slice(-4).map(a => `<button data-year="${a.y}" aria-pressed="${a.y === y.y}">${a.y}</button>`).join('')}</div>
        <p><b>${eur(y.gas)}</b>${prev ? ` <span class="soft">frente a ${eur(pg)} ${y.n < 12 ? `de enero a ${MES[y.n - 1]} de ${y.y - 1}` : 'en ' + (y.y - 1)}</span>` : ''}</p>
        <ul class="rows">${cats.map(([k, v, p]) => `<li><div class="row"><span>${esc(k)}</span><b>${eur(v)}</b><small>${pct(v / y.gas, 0)} del gasto</small><small>${prev ? sgn(v - p) + ' que en ' + (y.y - 1) : ''}</small><span class="track"><i style="width:${Math.max(0, v) / mx * 100}%"></i>${prev ? `<u style="left:${Math.max(0, p) / mx * 100}%"></u>` : ''}</span></div></li>`).join('')}</ul>
        ${prev ? `<p class="small soft">La marca vertical es lo que llevabas en ${y.y - 1}.</p>` : ''}</section>
      <div style="display:grid;gap:inherit;align-content:start">
      <section class="card"><h2>De dónde viene, ${y.y}</h2><ul class="rows">${incs.map(([k, v]) => `<li><div class="row"><span>${esc(k)}</span><b>${eur(v)}</b></div></li>`).join('')}</ul></section>
      <section class="card"><h2>Los meses de más gasto</h2><p class="small soft">En ${y.y}, con lo que apuntaste en el Excel.</p><ul class="rows">${D.S.filter(s => s.y === y.y).sort((a, b) => b.gas - a.gas).slice(0, 4).map(s => `<li><button class="row" data-month="${s.ym}"><span>${cap(mName(s, false))}</span><b>${eur(s.gas)}</b><small style="grid-column:1/-1">${esc(s.notes.slice(0, 3).join(', ')) || 'Sin notas'}</small></button></li>`).join('')}</ul></section></div>
      ${rangeBar()}
      <section class="card wide"><h2>Ingresos y gastos, mes a mes</h2><div class="chart"><canvas id="c-flow" role="img" aria-label="Ingresos y gastos por mes"></canvas></div>${legend([['blue', 'Ingresos'], ['Fijos', 'Gastos']])}</section>
      <section class="card wide"><h2>Días de vida comprados cada mes</h2><p class="small soft">Ahorro del mes dividido entre tu gasto diario medio de los 12 meses anteriores.</p><div class="chart"><canvas id="c-days" role="img" aria-label="Días de vida comprados por mes"></canvas></div></section>
      <section class="card wide"><h2>Todos los meses</h2><div class="scroll"><table><thead><tr><th>Mes</th><th>Ingresos</th><th>Gastos</th><th>Ahorro</th><th>Rentab.</th><th>Invertido</th><th>Patrimonio</th></tr></thead><tbody>
        ${[...R].reverse().map(s => `<tr data-ym="${s.ym}"><td>${mShort(s.ym)}</td><td>${eur(s.ing)}</td><td>${eur(s.gas)}</td><td class="${tone(s.aho)}">${sgn(s.aho)}</td><td class="${tone(s.rent)}">${sgn(s.rent)}</td><td>${eur(s.inv)}</td><td>${eur(s.pat)}</td></tr>`).join('')}</tbody></table></div></section></div>`;
  }
  function flujoCharts() {
    const R = ranged(), lb = R.map(s => mShort(s.ym));
    if (R.length <= 36) chart('c-flow', 'bar', lb, [['Ingresos', 'ing', '--blue'], ['Gastos', 'gas', '--Fijos']].map(([t, k, c]) => ({ label: t, data: R.map(s => s[k]), backgroundColor: css(c), borderRadius: 3, categoryPercentage: .78, barPercentage: .92 })), { months: R, footer: i => 'Ahorro: ' + sgn(R[i[0].dataIndex].aho) });
    else chart('c-flow', 'line', lb, [lineDs('Ingresos', R.map(s => s.ing), '--blue'), lineDs('Gastos', R.map(s => s.gas), '--Fijos')], { months: R, footer: i => 'Ahorro: ' + sgn(R[i[0].dataIndex].aho) });
    const days = R.map(s => { const w = D.S.slice(Math.max(0, s.i - 11), s.i + 1); return s.aho / (C.sum(w.map(x => x.gas)) / w.length / 30.4); });
    chart('c-days', 'bar', lb, [{ label: 'Días', data: days, backgroundColor: days.map(v => css(v < 0 ? '--neg' : '--blue')), borderRadius: 3 }], { months: R, fmt: v => minus(N0.format(v)) + ' días', ax: v => minus(N0.format(v)) });
  }

  /* ── Rentabilidad ── */
  function rentab() {
    const S = D.S, t = C.twr(S), an = C.annualize(t, S.length), tir = C.irr(S), y = D.years.at(-1), dd = S.reduce((a, b) => b.dd < a.dd ? b : a), ys = D.years.filter(a => a.r !== null).reverse();
    const mx = .08, heat = r => { const a = Math.min(1, Math.abs(r) / mx), c = r >= 0 ? '--blue' : '--Fijos'; return `background:color-mix(in srgb,var(${c}) ${Math.round(8 + a * 80)}%,var(--card));color:${a > .8 ? '#fff' : 'var(--ink)'}`; };
    const cov = D.rent12 / D.gas12;
    return plainHero('Rentabilidad', stat('Anual desde ' + S[0].y, spct(an), 'sin contar aportaciones') + stat('Anual de tu dinero', tir === null ? '—' : spct(tir), 'TIR, según cuándo aportaste') + stat(String(y.y), spct(y.r), sgn(y.rent)) + stat('Mayor caída', pct(dd.dd), mShort(dd.ym))) +
      `<div class="wrap grid">
      <section class="card wide"><h2>Mes a mes</h2><p class="small soft">Azul si subió, naranja si bajó. Toca un mes para ver el detalle.</p>
        <div class="scroll"><table class="heat"><thead><tr><th>Año</th><th>Total</th>${MES.map(m => `<th>${m.slice(0, 3)}</th>`).join('')}</tr></thead><tbody>
        ${ys.map(a => `<tr><td>${a.y}</td><td class="yr">${spct(a.r)}</td>${MES.map((_, i) => { const s = S.find(x => x.y === a.y && x.m === i + 1); return s ? `<td><button data-month="${s.ym}" style="${heat(s.r)}" aria-label="${mName(s)}: ${spct(s.r)}">${minus(N1.format(s.r * 100))}</button></td>` : '<td></td>'; }).join('')}</tr>`).join('')}</tbody></table></div></section>
      ${rangeBar()}
      <section class="card wide"><h2>100 € invertidos en tu cartera</h2>${benchBar()}<div class="chart tall"><canvas id="c-idx" role="img" aria-label="Crecimiento de 100 euros"></canvas></div><div id="l-idx"></div></section>
      <section class="card"><h2>Ganado o perdido cada mes</h2><div class="chart"><canvas id="c-eur" role="img" aria-label="Rentabilidad mensual en euros"></canvas></div></section>
      <section class="card"><h2>Caídas desde máximos</h2><p class="small soft">De la cartera, sin que influyan aportaciones ni retiradas.</p><div class="chart"><canvas id="c-dd" role="img" aria-label="Caídas desde máximos"></canvas></div></section>
      <section class="card"><h2>Rentabilidad móvil</h2><div style="margin-top:12px">${seg('roll', [[6, '6 meses'], [12, '1 año'], [24, '2 años'], [36, '3 años']])}</div><div class="chart"><canvas id="c-roll" role="img" aria-label="Rentabilidad móvil"></canvas></div></section>
      <section class="card"><div class="head"><h2>Lo que gana tu cartera frente a lo que gastas</h2><b>${pct(cov, 0)}</b></div><div class="track"><i style="width:${Math.max(0, Math.min(1, cov)) * 100}%"></i></div>
        <p>En 12 meses la cartera ha dado ${sgn(D.rent12)} y has gastado ${eur(D.gas12)}.</p><p class="small soft">Es la rentabilidad total, con subidas de precio incluidas. No son rentas que cobres.</p></section></div>`;
  }
  const indices = () => pp ? pp.sec.map((s, i) => ({ ...s, i })).filter(s => s.idx && s.h.filter(v => v !== null).length > 11) : [];
  const bench = () => indices().find(s => s.n === set.bench) || null;
  function benchBar() {
    const L = indices(); if (!L.length) return '<p class="small soft">Frente a crecer un 6, un 7 o un 8 % anual fijo durante el mismo tiempo.</p>';
    return `<label class="pick" style="grid-template-columns:minmax(0,340px)"><span style="font-size:14px;color:var(--soft)">Comparar con<select class="sel" data-in="bench"><option value="fijo">6, 7 y 8 % anual</option>${L.map(s => `<option value="${esc(s.n)}" ${s.n === set.bench ? 'selected' : ''}>${esc(s.n)}</option>`).join('')}</select></span></label>`;
  }
  function rentabCharts() {
    const R = ranged(), lb = R.map(s => mShort(s.ym)), b0 = R[0].idx / (1 + R[0].r), e = v => N0.format(v) + '\u00a0€', my = [100, ...R.map(s => s.idx / b0 * 100)], bm = q => my.map((_, i) => 100 * Math.pow(1 + q, i / 12));
    const bx = bench();
    if (bx) {
      const k0 = pp.months.indexOf(addYm(R[0].ym, -1)), a = [k0, ...R.map(s => pp.months.indexOf(s.ym))].map(k => k < 0 ? null : bx.h[k]), z = a.findIndex(v => v !== null), t = a.findIndex((v, i) => v !== null && i > z), ok = z >= 0 && t > 0;
      const idx = a.map(v => v === null || !ok ? null : v / a[z] * my[z]), end = idx.at(-1), dif = end ? my.at(-1) / my[z] - end / my[z] : null;
      chart('c-idx', 'line', [mShort(addYm(R[0].ym, -1)), ...lb], [lineDs('Tu cartera', my, '--blue', { borderWidth: 3 }), lineDs(bx.n, idx, '--Fijos')], { zero: false, fmt: v => v === null ? '—' : e(v), ax: e });
      $('#l-idx').innerHTML = legend([['blue', 'Tu cartera'], ['Fijos', bx.n]]) + (dif === null ? '<p class="small soft" style="margin-top:10px">Portfolio Performance no tiene precios de este índice en estas fechas.</p>' : `<p style="margin-top:12px">Tu cartera va un <b>${pct(Math.abs(dif))}</b> por ${dif >= 0 ? 'delante' : 'detrás'} del índice${z ? ` desde ${mShort(addYm(R[0].ym, z - 1))}` : ''}.</p><p class="small soft">Tu cartera incluye la renta fija. El índice va en euros, y solo cuenta dividendos si es de rentabilidad total.</p>`);
    } else {
    chart('c-idx', 'line', [mShort(addYm(R[0].ym, -1)), ...lb], [lineDs('Tu cartera', my, '--blue', { borderWidth: 3 }), ...[.08, .07, .06].map((q, i) => lineDs(q * 100 + ' % anual', bm(q), '--soft', { borderWidth: 1.4, borderDash: [[8, 5], [5, 4], [2, 3]][i] }))], { zero: false, fmt: e, ax: e });
    $('#l-idx').innerHTML = `<p style="margin-top:12px">Al final: <b>${e(my.at(-1))}</b> en tu cartera. <span class="soft">Al 6 %, ${e(bm(.06).at(-1))}; al 7 %, ${e(bm(.07).at(-1))}; al 8 %, ${e(bm(.08).at(-1))}.</span></p>`;
    }
    chart('c-eur', 'bar', lb, [{ label: 'Rentabilidad', data: R.map(s => s.rent), backgroundColor: R.map(s => css(s.rent < 0 ? '--Fijos' : '--blue')), borderRadius: 3 }], { months: R, fmt: sgn });
    chart('c-dd', 'line', lb, [lineDs('Caída', R.map(s => s.dd), '--Fijos', { fill: 'origin', backgroundColor: css('--Fijos') + '26' })], { months: R, fmt: v => pct(v), ax: v => pct(v, 0) });
    const w = +set.roll;
    chart('c-roll', 'line', lb, [lineDs('Rentabilidad', R.map(s => s.i < w - 1 ? null : C.twr(D.S.slice(s.i - w + 1, s.i + 1))), '--blue')], { months: R, fmt: v => v === null ? '—' : spct(v), ax: v => pct(v, 0) });
  }

  /* ── Futuro ── */
  const YEARS = 20; let mc = null, mcKey = '';
  function simulate() {
    const k = [D.inv, D.cash, D.monthly, D.real, D.vol, D.goal].join();
    if (k !== mcKey) { mc = C.monteCarlo({ ...D, years: YEARS }); mcKey = k; }
    return mc;
  }
  function futuro() {
    simulate();
    const L = D.L, w = mc.median < 0 ? null : addMonths(L, mc.median), b = Object.entries(model.budgets).map(([y, v]) => ({ y: +y, ...v })).filter(v => v.fin && v.y > L.y);
    const fld = (t, k, v, u, step, x = '') => `<label class="f">${t}<span class="in"><input type="number" inputmode="decimal" min="0" step="${step}" data-in="${k}" value="${v}" ${x}>${u}</span></label>`;
    return plainHero('Futuro', stat('Objetivo', eur(D.goal), set.goal ? 'elegido por ti' : '25 veces tu gasto anual') + stat('Fecha estimada', mc.median === 0 ? 'Conseguido' : w ? cap(mName(w, false)) + ' ' + w.y : 'Más de 20 años', mc.median > 0 ? 'la mitad de las simulaciones ya ha llegado' : '') + stat('Tienes ahora', eur(D.fin), 'sin vehículos') + stat('Cubre', N1.format(D.fin / (D.gas12 / D.k * 12)) + ' años', 'de tu gasto actual')) +
      `<div class="wrap grid">
      <section class="card"><h2>Tus supuestos</h2><div class="fields">${fld('Rentabilidad anual', 'ret', set.ret, '%', .5, 'max="20"')}${fld('Inflación', 'infl', set.infl, '%', .5, 'max="15"')}${fld('Ahorro al mes', 'save', D.monthly, '€', 100)}${fld('Objetivo', 'goal', D.goal, '€', 10000)}</div>
        ${set.save !== null || set.goal ? '<button class="link" data-act="auto">Volver a calcularlos con mis datos</button>' : '<p class="small soft" style="margin-top:12px">El ahorro es tu media de 12 meses y el objetivo, 25 veces tu gasto anual (regla del 4 %).</p>'}</section>
      <section class="card"><h2>Probabilidad de haber llegado</h2><ul class="rows">${[5, 10, 15, 20].map(n => `<li><div class="row"><span>En ${n} años <span class="soft">(${L.y + n})</span></span><b>${pct(mc.prob[n * 12], 0)}</b><span class="track"><i style="width:${mc.prob[n * 12] * 100}%"></i></span></div></li>`).join('')}</ul></section>
      <section class="card wide"><h2>Cómo puede evolucionar en 20 años</h2><p class="small soft">2.000 simulaciones en euros de hoy, con las subidas y bajadas que ha tenido tu cartera desde ${D.S[0].y} (${pct(D.vol * Math.sqrt(12))} de volatilidad anual).</p>
        <div class="chart tall"><canvas id="c-mc" role="img" aria-label="Abanico de proyecciones a 20 años"></canvas></div>
        <div class="scroll"><table class="fit"><thead><tr><th>Dentro de</th><th>Si va mal</th><th>Mediana</th><th>Si va bien</th></tr></thead><tbody>${[5, 10, 20].map(n => `<tr><td>${n} años</td><td>${eur(mc.bands[0][n * 12])}</td><td><b>${eur(mc.bands[2][n * 12])}</b></td><td>${eur(mc.bands[4][n * 12])}</td></tr>`).join('')}</tbody></table></div>
        <p class="small soft" style="margin-top:10px">«Si va mal» y «si va bien» dejan fuera el 5 % peor y el 5 % mejor. Supone que inviertes todo lo que ahorras y que las cuentas mantienen su valor. No es una predicción ni un consejo de inversión.</p></section>
      ${b.length ? `<section class="card wide"><h2>El plan de tu Excel</h2><p class="small soft">Lo que has presupuestado en cada hoja. Aquí sí entran los vehículos y son euros de cada año.</p><div class="scroll"><table><thead><tr><th>Año</th><th>Patrimonio</th><th>Aumento</th><th>Ahorro</th><th>Rentab.</th><th>Deprec.</th></tr></thead><tbody>${b.map(v => `<tr><td>${v.y}</td><td><b>${eur(v.fin)}</b></td><td>${sgn(v.fin - v.ini)}</td><td>${eur(v.aho)}</td><td>${eur(v.rent)}</td><td>${eur(v.dep)}</td></tr>`).join('')}</tbody></table></div></section>` : ''}</div>`;
  }
  function futuroCharts() {
    const B = mc.bands, pick = a => a.filter((_, i) => i % 3 === 0), n = pick(B[0]).length, lb = Array.from({ length: n }, (_, i) => { const m = addMonths(D.L, i * 3); return MES[m.m - 1].slice(0, 3) + ' ' + m.y; }), blue = css('--blue');
    const area = (t, j, fill, a) => lineDs(t, pick(B[j]), '--blue', { borderWidth: 0, fill, backgroundColor: blue + a, pointHoverRadius: 0 });
    chart('c-mc', 'line', lb, [lineDs('Mediana', pick(B[2]), '--blue', { borderWidth: 3 }), area('5 % mejor', 4, false, '1f'), area('1 de cada 4 va mejor', 3, 1, '1f'), area('1 de cada 4 va peor', 1, 2, '47'), area('5 % peor', 0, 3, '1f'),
      lineDs('Objetivo', Array(n).fill(D.goal), '--Fijos', { borderDash: [6, 5], borderWidth: 1.8, pointHoverRadius: 0 })], { xt: { callback(v) { return v % 20 === 0 ? this.getLabelForValue(v).split(' ')[1] : ''; }, autoSkip: false }, y: { suggestedMax: D.goal * 1.1 } });
  }

  /* ── Hojas ── */
  const sheet = $('#sheet');
  function openSheet(title, html) { $('#sheet-title').textContent = title; $('#sheet-body').innerHTML = html; if (!sheet.open) sheet.showModal(); $('#sheet-body').scrollTop = 0; }

  function openMonth(ym) {
    const i = D.S.findIndex(s => s.ym === ym), s = D.S[i]; if (!s) return;
    const list = o => `<ul class="rows">${Object.entries(o).filter(e => e[1]).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<li><div class="row"><span>${esc(k)}</span><b>${eur(v)}</b></div></li>`).join('') || '<li><div class="row soft">Nada este mes</div></li>'}</ul>`;
    openSheet(cap(mName(s)), `<dl class="stats">${stat('Patrimonio', eur(s.pat), s.delta === null ? '' : sgn(s.delta) + ' en el mes')}${stat('Rentabilidad', spct(s.r), sgn(s.rent))}${stat('Ahorro', sgn(s.aho), s.ing ? pct(s.aho / s.ing, 0) + ' de lo ingresado' : '')}${stat('Aportado a inversión', sgn(s.flow))}</dl>
      ${s.notes.length ? `<h3>Lo que apuntaste</h3><div class="chips">${s.notes.map(n => `<span>${esc(n)}</span>`).join('')}</div>` : ''}
      <h3>Gastos, ${eur(s.gas)}</h3>${list(s.gasCat)}<h3>Ingresos, ${eur(s.ing)}</h3>${list(s.ingCat)}<h3>Patrimonio</h3>${list(s.assets)}
      <div class="acts">${i ? `<button class="btn line" data-month="${D.S[i - 1].ym}">${cap(mName(D.S[i - 1], false))}</button>` : ''}${D.S[i + 1] ? `<button class="btn line" data-month="${D.S[i + 1].ym}">${cap(mName(D.S[i + 1], false))}</button>` : ''}</div>`);
  }
  function openAsset(k) {
    const R = D.S.filter(s => s.assets[k] !== undefined), c = C.classOf(k, set.map), last = R.at(-1);
    openSheet(k, `<dl class="stats">${stat('Ahora', eur(last.assets[k]), NOMBRE[c])}${stat('Peso', pct(last.assets[k] / last.pat), 'del patrimonio')}</dl><div class="chart"><canvas id="c-asset"></canvas></div>
      <p class="small soft" style="margin-top:12px">Saldo a fin de cada mes desde ${mShort(R[0].ym)}. Incluye aportaciones y retiradas, así que no mide la rentabilidad.</p>`);
    chart('c-asset', 'line', R.map(s => mShort(s.ym)), [lineDs(k, R.map(s => s.assets[k]), '--' + c, { fill: 'origin', backgroundColor: css('--' + c) + '24' })]);
  }
  function openReview() {
    const r = D.rev, lim = addYm(D.L.ym, -11), item = i => `<li><div class="row"><span>${i.t}</span><b>${eur(Math.abs(i.d.a[1] - i.d.b[1]))}</b><small style="grid-column:1/-1">${cap(mName({ y: +i.ym.slice(0, 4), m: +i.ym.slice(5) }))}. ${i.d.a[0]}: ${eur(i.d.a[1])}. ${i.d.b[0]}: ${eur(i.d.b[1])}.</small></div></li>`;
    const now = r.items.filter(i => i.ym >= lim), old = r.items.filter(i => i.ym < lim);
    openSheet('Revisión del Excel', `<p class="soft">Compara unas celdas de tu Excel con otras. Nada de esto cambia tus datos. Si es un ajuste que hiciste a propósito, puedes ignorarlo.</p>
      ${r.unknown.length ? `<h3>Filas nuevas sin clasificar</h3><p>No sé de qué tipo son: <b>${r.unknown.map(esc).join(', ')}</b>. De momento cuentan como «${NOMBRE.Fijos}».</p><button class="link" data-act="settings">Clasificarlas en Ajustes</button>` : ''}
      ${now.length ? `<h3>Último año</h3><ul class="rows">${now.map(item).join('')}</ul>` : ''}${old.length ? `<h3>Años anteriores</h3><ul class="rows">${old.map(item).join('')}</ul>` : ''}
      ${!r.items.length && !r.unknown.length ? '<p style="margin-top:14px"><b>Todo cuadra.</b></p>' : ''}${model.warnings.length ? `<h3>Al leer el archivo</h3><ul class="rows">${model.warnings.map(w => `<li><div class="row">${esc(w)}</div></li>`).join('')}</ul>` : ''}`);
  }
  let canSave = true, dl = null;
  function openSettings() {
    const labels = [...new Set(model.months.flatMap(m => Object.keys(m.assets)))], when = model.loadedAt ? new Date(model.loadedAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
    openSheet('Ajustes', `<h3>Tu Excel</h3><p>${esc(model.fileName || 'Cuentas.xlsx')} <span class="soft">cargado el ${when}, con datos hasta ${mName(D.L)}</span></p>
      <div class="acts"><button class="btn" data-act="load">Actualizar archivos</button><button class="btn line" data-act="review">Revisar datos</button>${canSave ? '<button class="btn line" data-act="csv">Descargar CSV</button>' : ''}</div>
      <h3>Portfolio Performance</h3>${ppSettings()}
      <h3>Aspecto</h3><div style="margin-top:8px">${seg('theme', [['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Oscuro']])}</div>
      <h3>Bloqueo</h3>${lockSettings()}
      <h3>Colchón de liquidez</h3><div class="set"><span>Objetivo</span><span class="in" style="margin:0"><input type="number" inputmode="numeric" min="0" step="500" data-in="liquid" value="${set.liquid}" aria-label="Objetivo de liquidez">€</span></div>
      ${Object.keys(D.L.accts).map(k => `<label class="check"><span>${esc(k)} cuenta como liquidez</span><input type="checkbox" data-liq="${esc(k)}" ${set.noLiquid.includes(k) ? '' : 'checked'}></label>`).join('')}
      <h3>Tipo de cada activo</h3><p class="small soft">Se deduce del nombre de la fila. Cámbialo si alguno no es correcto.</p>
      ${labels.map(k => `<div class="set"><span>${esc(k)}</span><select class="sel" data-map="${esc(k)}" aria-label="Tipo de ${esc(k)}">${C.CLASES.map(c => `<option value="${c}" ${C.classOf(k, set.map) === c ? 'selected' : ''}>${NOMBRE[c]}</option>`).join('')}</select></div>`).join('')}
      <h3>Borrar datos</h3><p class="small soft">Quita de este dispositivo lo leído de tus archivos y tus ajustes. Los originales no se tocan.</p>
      <div class="acts" id="wipe"><button class="btn danger" data-act="wipe">Borrar de este dispositivo</button></div>`);
  }

  /* ── Pintar ── */
  const VIEWS = { inicio: [inicio, hero], cartera: [cartera, carteraCharts], flujo: [flujo, flujoCharts], rentab: [rentab, rentabCharts], futuro: [futuro, futuroCharts] };
  function theme() {
    const root = document.documentElement, sys = root.dataset.theme || (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light');
    root.classList.toggle('dark', (set.theme === 'auto' ? sys : set.theme) === 'dark');
  }
  function render(top) {
    killCharts(); if (!model) return; D = derive();
    if (!D) return fail('He leído el archivo, pero no hay ningún mes cerrado con datos.');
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
    let xl = null, port = null;
    for (const f of files) {
      let b; try { b = new Uint8Array(await f.arrayBuffer()); } catch { return fail(`No he podido abrir ${f.name}. Si está en la nube, descárgalo primero.`); }
      const k = PP.detect(b); if (k === 'excel') xl = { f, b }; else if (k) port = { f, b, k }; else return fail(`No reconozco ${f.name}. Elige tu Excel de cuentas o el archivo de Portfolio Performance (.xml o .portfolio).`);
    }
    if (xl) { if (!await loadExcel(xl.f, xl.b)) return; } else if (!model) return fail('Ese es el archivo de Portfolio Performance. Elige también tu Excel de cuentas.');
    if (port) { if (port.k === 'pp-clave') askPass(port); else await loadPP(port.f, port.b); }
  }
  function askPass(p, bad) {
    openSheet('Archivo con contraseña', `<p class="soft">${esc(p.f.name)} está protegido. La contraseña solo se usa ahora para abrirlo y no se guarda.</p><form id="pass-form"><input class="pass" id="pass" type="password" autocomplete="off" aria-label="Contraseña de Portfolio Performance">${bad ? '<p class="neg" role="alert">Esa contraseña no abre el archivo.</p>' : ''}<div class="acts"><button class="btn">Abrir</button></div></form>`);
    $('#pass').focus(); $('#pass-form').onsubmit = async e => { e.preventDefault(); const v = $('#pass').value; $('#pass').value = ''; await loadPP(p.f, p.b, v, () => askPass(p, true)); };
  }
  async function loadPP(f, b, pass, retry) {
    toast('Leyendo Portfolio Performance…');
    try {
      const r = await PP.read(b, pass); let rates = {}, off = false;
      try { rates = await PP.fetchRates(PP.needs(r), r.base); } catch { off = true; }
      const m = PP.compact(r, rates); if (K.on && !K.isOpen) return;
      if (!m.tx.some(t => t.s !== undefined)) throw new Error('El archivo de Portfolio Performance no tiene operaciones.');
      m.fileName = f.name; m.loadedAt = Date.now(); pp = m; set.tab = 'cartera'; set.view = 'posiciones';
      const ok = await persist(); if (!model) return; if (sheet.open) sheet.close(); render(true);
      toast(off && m.local.length ? 'Sin conexión: uso los cambios de divisa de tus operaciones' : ok ? 'Posiciones actualizadas' : 'Listo, pero no caben en este navegador: tendrás que elegir el archivo cada vez.');
    } catch (e) { if (e.message === 'clave' && retry) return retry(); console.error(e); fail(e.message); }
  }
  async function loadExcel(file, bytes) {
    toast('Leyendo el Excel…');
    try {
      if (!window.XLSX) await script('xlsx.full.min.js');
      const m = window.VisorParser.parseWorkbook(window.XLSX, bytes);
      if (!C.split(m).closed.length) throw new Error('He leído el archivo, pero no hay ningún mes cerrado con datos.');
      if (K.on && !K.isOpen) return false; // se bloqueó mientras leía
      m.fileName = file.name; m.loadedAt = Date.now(); model = m; $('#error').hidden = true;
      const ok = await persist(); if (!model) return false; if (sheet.open) sheet.close(); render(true);
      toast(ok ? `Listo: datos hasta ${mName(D.L)}` : 'Listo. Este navegador no deja guardarlos: tendrás que elegir el Excel cada vez.'); return true;
    } catch (e) { console.error(e); fail(/password|encrypt/i.test(e.message) ? 'El Excel tiene contraseña. Guárdalo sin ella y vuelve a probar.' : e.message); return false; }
  }

  async function csv() {
    const n = v => String(Math.round((v ?? 0) * 100) / 100).replace('.', ','), cl = C.CLASES;
    const rows = [['Mes', 'Ingresos', 'Gastos', 'Ahorro', 'Aportado', 'Rentabilidad €', 'Rentabilidad %', 'Invertido', 'Patrimonio', 'Caída %', ...cl.map(c => NOMBRE[c])], ...D.S.map(s => [s.ym, ...[s.ing, s.gas, s.aho, s.flow, s.rent, s.r * 100, s.inv, s.pat, s.dd * 100, ...cl.map(c => s.b[c])].map(n)])];
    const data = '\ufeff' + rows.map(r => r.join(';')).join('\r\n'), filename = 'visor-patrimonial.csv';
    if (dl) { try { await dl.save({ filename, data }); } catch { toast('No se ha descargado el archivo'); } return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'text/csv;charset=utf-8' })); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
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
        else { first = ''; const fresh = !K.on; await K.setPin(p); await persist(); if (fresh && bioOk) offerBio(); else { hideLock(); openSettings(); toast('Código guardado'); } }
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
  /** Tras acertar: descifra lo guardado y pinta. Si nunca se cerró del todo, sigue donde estaba. */
  async function enter() {
    const o = read(LS_DATA);
    if (o && o.enc) { const d = await K.decrypt(o); model = d.model; pp = d.pp || null; set = { ...DEF, ...d.set }; }
    else if (o && o.v === 4) { model = o; await persist(); } // quedó sin cifrar por un cierre a medias
    hideLock(); theme(); if (model) render(true); else { blank(); $('#welcome').hidden = false; }
  }
  async function lockNow() {
    await queue; killCharts(); model = pp = D = X = mc = null; mcKey = ''; K.close(); $('#main').innerHTML = ''; $('#sheet-body').innerHTML = ''; $('#app').hidden = $('#welcome').hidden = true; blank();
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
    pinOff: () => lockScreen('check', async () => { K.remove(); await persist(); openSettings(); toast('Código quitado'); }),
    lockNow, lockCancel: () => { first = ''; hideLock(); openSettings(); },
    bioOn: async () => { await bioOn(); hideLock(); openSettings(); }, bioLater: () => { hideLock(); openSettings(); toast('Código guardado'); },
    forgot: () => { mode = ''; $('#lock-title').textContent = 'Empezar de cero'; say('Sin el código no se puede leer lo guardado. Se borrará de este dispositivo y tendrás que volver a elegir tu Excel.');
      $('#lock-dots').hidden = true; $('#lock-keys').innerHTML = ''; $('#lock-more').innerHTML = '<button class="btn danger" data-act="wipe2">Borrar y empezar</button><button class="link" data-act="back">Volver</button>'; },
    back: () => lockScreen('unlock'),
    load: () => { picking = Date.now(); $('#file').click(); }, close: () => sheet.close(), settings: openSettings, review: openReview, csv,
    hide: () => { set.hide = !set.hide; save(); render(); },
    auto: () => { set.save = null; set.goal = null; save(); render(); },
    copy: copySummary,
    ppOff: async () => { pp = X = null; try { localStorage.removeItem(LS_PP); } catch { /* sin almacenamiento */ } await persist(); render(); openSettings(); toast('Portfolio Performance desvinculado'); },
    wipe: () => { $('#wipe').innerHTML = '<button class="btn danger" data-act="wipe2">Sí, borrar</button><button class="btn line" data-act="settings">Cancelar</button>'; },
    wipe2: () => { try { localStorage.removeItem(LS_DATA); localStorage.removeItem(LS_SET); localStorage.removeItem(LS_PP); K.remove(); } catch { /* sin almacenamiento */ } location.reload(); }
  };
  document.addEventListener('click', e => {
    if (e.target === sheet) return sheet.close();
    const b = e.target.closest('button,a[data-pos],tr[data-ym]'); if (!b) return; if (b.tagName === 'A') e.preventDefault(); const d = b.dataset;
    if (d.key) { press(d.key); return; }
    if (d.act) ACT[d.act]();
    else if (d.after) { K.setAfter(+d.after); $$('[data-after]').forEach(x => x.setAttribute('aria-pressed', x === b)); }
    else if (d.tab) { set.tab = d.tab; save(); render(true); }
    else if (d.month || d.ym) openMonth(d.month || d.ym);
    else if (d.asset) openAsset(d.asset);
    else if (d.pos) openPos(+d.pos);
    else if (d.year) { catYear = +d.year; render(); }
    else if (d.set) { set[d.set] = d.v; save(); theme(); render(); if (sheet.open) $$(`[data-set="${d.set}"]`, sheet).forEach(x => x.setAttribute('aria-pressed', x.dataset.v === d.v)); else { const f = $(`[data-set="${d.set}"][data-v="${d.v}"]`); f && f.focus({ preventScroll: true }); } }
  });
  document.addEventListener('change', e => {
    const t = e.target, d = t.dataset;
    if (t.id === 'file') { const fs = [...t.files]; t.value = ''; load(fs); return; }
    if (d.ter !== undefined) { const v = parseFloat(t.value); if (isNaN(v)) delete set.ter[d.ter]; else set.ter[d.ter] = Math.min(10, Math.max(0, v)) / 100; save(); render(); return toast('Guardado'); }
    if (d.bio !== undefined) { const on = t.checked; (on ? bioOn() : Promise.resolve(K.dropBio())).then(() => { t.checked = K.bio; }); return; }
    if (d.in) {
      if (d.in === 'bench' || d.in === 'anBench' || d.in === 'group' || d.in === 'sort') set[d.in] = t.value;
      else if (d.in === 'from' || d.in === 'to') { const R = ranged(); set.from = R[0].ym; set.to = R.at(-1).ym; set[d.in] = t.value; }
      else { const v = parseFloat(t.value), max = +t.max || Infinity; if (isNaN(v)) { if (d.in === 'save' || d.in === 'goal') set[d.in] = null; } else set[d.in] = Math.max(0, Math.min(max, v)); if (d.in === 'goal' && !set.goal) set.goal = null; }
    } else if (d.pmap) set.ppMap[d.pmap] = t.value;
    else if (d.map) set.map[d.map] = t.value;
    else if (d.liq) set.noLiquid = t.checked ? set.noLiquid.filter(x => x !== d.liq) : [...set.noLiquid, d.liq];
    else return;
    save(); render();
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
  if (K.on) lockNow(); else { const saved = read(LS_DATA); if (saved && saved.v === 4) { model = saved; const q = read(LS_PP); if (q && q.v === 1) pp = q; render(true); } }
  if ('serviceWorker' in navigator && location.protocol === 'https:' && !window.claude) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
