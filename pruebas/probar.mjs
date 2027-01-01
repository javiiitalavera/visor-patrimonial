// Pruebas del visor con datos inventados.   node pruebas/probar.mjs
// La primera parte solo necesita Node. La segunda abre la app en un navegador: hace falta Playwright (npm i playwright en cualquier
// carpeta y PLAYWRIGHT=/esa/carpeta/node_modules/playwright) y, si no lo encuentra, se la salta.
import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import * as X from './datos.mjs';
const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), require = createRequire(import.meta.url);
let mal = 0; const ok = (t, bien, ver = '') => { if (!bien) mal++; console.log(`${bien ? 'OK ' : 'MAL'} ${t}${bien ? '' : '  → ' + ver}`); };

/* 1. Lectura del Excel y meses cerrados */
const XLSX = require('../xlsx.full.min.js'); require('../parser.js'); require('../calc.js');
const P = globalThis.VisorParser, C = globalThis.VisorCalc, lee = g => P.parseWorkbook(XLSX, new Uint8Array(X.excel({ guardado: g })));
{
  const m = lee('2026-12-28'), dic = m.months.find(x => x.ym === '2026-12');
  ok('lee 36 meses', m.months.length === 36, m.months.length); ok('sabe cuándo se guardó', m.saved === '2026-12-28', m.saved);
  ok('los activos suman el patrimonio', m.months.every(x => !C.hasData(x) || Math.abs(x.sum - x.pat) < 1)); ok('los bancos suman las cuentas', dic.acctTotal === dic.assets.Cuentas, dic.acctTotal);
  for (const [hoy, guardado, espera] of [['2026-12-28', '2026-12-28', '2026-11'], ['2026-12-31', '2026-12-28', '2026-11'], ['2026-12-31', '2026-12-31', '2026-12'], ['2027-01-02', '2026-12-28', '2026-11'], ['2027-01-02', '2027-01-02', '2026-12']]) {
    const c = C.split(lee(guardado), new Date(hoy + 'T12:00:00')).closed.at(-1).ym; ok(`el ${hoy} con el Excel del ${guardado}, el último mes completo es ${espera}`, c === espera, c);
  }
}

/* Resultado de un año por inversión */
{
  require('../pp.js'); const R = globalThis.VisorPP.yearResult, m = { months: ['2025-11', '2025-12', '2026-01'], ports: ['A', 'B'], sec: [{ h: [9, 10, 11], p: 13 }, { h: [5, 5, 5], p: 4 }],
    tx: [{ d: '2025-11-03', t: 'BUY', s: 0, f: 0, q: 10, v: 90 }, { d: '2026-01-10', t: 'BUY', s: 0, f: 0, q: 5, v: 55 }, { d: '2026-02-01', t: 'SELL', s: 0, f: 0, q: 3, v: 36 }, { d: '2026-02-02', t: 'A_DIVIDENDS', s: 0, v: 7 },
      { d: '2026-01-15', t: 'BUY', s: 1, f: 0, q: 10, v: 50 }, { d: '2026-02-03', t: 'TRANSFER', s: 1, f: 1, o: 0, q: 10, v: 50 }, { d: '2026-02-04', t: 'A_INTEREST', a: 0, v: 20 }, { d: '2026-02-05', t: 'A_FEES', a: 0, v: 2 }] };
  const r = R(m, 2026), g = f => r.groups.find(x => x.f === f), v = (f, s) => g(f).items.find(x => x.s === s).v;
  ok('ganancia del año con compras, ventas y dividendos', v(0, 0) === 12 * 13 - 100 - 55 + 36 + 7, v(0, 0)); ok('un traspaso no crea ganancia', !g(0).items.some(x => x.s === 1) && v(1, 1) === -10, v(1, 1));
  ok('lo anotado en el bróker', r.cash === 18, r.cash); const e = R(m, 2026, '2026-01'); ok('corta en el mes pedido', e.groups[0].items[0].v === 15 * 11 - 100 - 55 && e.cash === 0, JSON.stringify(e));
}

/* Proyección año a año */
{
  const Y = C.yearly({ inv: 1000, cash: 50, monthly: 10, real: 0, years: 2, from: { y: 2026, m: 12 } }); ok('sin rentabilidad solo suma el ahorro', Y.length === 2 && Y[0].y === 2027 && Y[0].aho === 120 && Y[1].total === 1290, JSON.stringify(Y));
  const Z = C.yearly({ inv: 1000, cash: 0, monthly: 0, real: .04, years: 20, from: { y: 2027, m: 3 }, done: { aho: 30, rent: 5 } }); ok('a mitad de año cuenta lo ya hecho y acaba en diciembre', Z[0].y === 2027 && Z[0].aho === 30 && Math.abs(Z[0].rent - 5 - (1000 * 1.04 ** .75 - 1000)) < 1e-6 && Math.abs(Z[1].total / Z[0].total - 1.04) < 1e-9, JSON.stringify(Z.slice(0, 2)));
}

/* Rentabilidad de cada cartera y posiciones sin precio */
{
  require('../analisis.js'); const A = globalThis.VisorAnalisis, m = { base: 'EUR', today: '2026-02-10', months: ['2025-12', '2026-01'], ports: ['A', 'B'], sec: [{ h: [10, 11], p: 11 }], tx: [{ d: '2025-12-03', t: 'BUY', s: 0, f: 0, q: 100, v: 1000 }, { d: '2026-01-02', t: 'BUY', s: 0, f: 1, q: 10, v: 100 }, { d: '2026-01-20', t: 'A_DIVIDENDS', s: 0, v: 30 }] };
  const B = A.build(m), b = A.series(B, f => f === '1').r; ok('el primer mes de una cartera no se duplica', Math.abs(b[1] - .1) < 1e-9, b.join(' '));
  const g = globalThis.VisorPP.yearResult(m, 2026, '2026-01').groups, d = f => g.find(x => x.f === f).items[0].v; ok('el dividendo va a la cartera que más títulos tiene', d(0) === 130 && d(1) === 10, `${d(0)} ${d(1)}`);
  const E8 = 1e8, buy = (date, sec, sh, eur) => ({ date, type: 'BUY', pf: 0, sec, shares: sh * E8, amount: eur * 100, cur: 'EUR', units: [] }), v = (name, prices, latest = null) => ({ name, cur: 'EUR', isin: null, tic: null, prices: prices.map(([d, p]) => [d, p * E8]), latest: latest && [latest[0], latest[1] * E8] });
  const c = globalThis.VisorPP.compact({ base: 'EUR', accounts: [], portfolios: [{ name: 'P' }], taxonomies: [], securities: [v('A', [['2026-01-10', 10], ['2026-01-20', 12], ['2026-02-10', 9]]), v('B', [], ['2026-03-15', 50])], tx: [buy('2026-01-10', 0, 100, 1000), buy('2026-01-20', 0, 100, 1200)] }, {}, '2026-03-20');
  ok('la rentabilidad se encadena día a día', Math.abs(c.dr[0][0] - 1 / 11) < 1e-6 && Math.abs(c.dr[0][1] + .25) < 1e-6 && c.dr[0][2] === 0, JSON.stringify(c.dr));
  const c2 = globalThis.VisorPP.compact({ base: 'EUR', accounts: [], portfolios: [{ name: 'P' }], taxonomies: [], securities: [v('B', [], ['2026-03-15', 50])], tx: [buy('2026-01-10', 0, 10, 100)] }, {}, '2026-03-20');
  ok('la última cotización no se usa para meses anteriores', c2.sec[0].h[0] === null && c2.sec[0].h[1] === null && c2.sec[0].p === 50, JSON.stringify(c2.sec[0]));
  const q = globalThis.VisorPP.positions({ ...m, sec: [{ h: [null, null], p: null }] })[0]; ok('sin precio no hay ganancia ni pérdida', q.gain === null && q.total === null && q.done === 30, JSON.stringify(q));
}

/* Retirada */
{
  const C = globalThis.VisorCalc, b = { inv: 100000, cash: 0, monthly: 1000, real: 0, vol: 0, spend: 12000, born: 1980, from: { y: 2026, m: 12 }, ret: 50, stop: 48, pension: 6000, conf: .9 }, f = C.plan(b), t = (y, m) => (y - 2026) * 12 - 12 + m;
  ok('ahorra, para, gasta y cobra la pensión cuando toca', f(t(2028, 6)) === 1000 && f(t(2028, 7)) === 0 && f(t(2030, 6)) === 0 && f(t(2030, 7)) === -1000 && f(t(2047, 6)) === -1000 && f(t(2047, 7)) === -500, [f(t(2028, 6)), f(t(2028, 7)), f(t(2030, 7)), f(t(2047, 7))].join());
  const r = C.retire(b), fin = 100000 + 18 * 1000; ok('sin azar, el dinero dura lo que da la división', r.prob === 0 && r.lasts === 50 + Math.floor((fin - 6000) / 12000), `${r.lasts} ${r.prob}`);
  ok('con pensión que cubre el gasto, no se acaba', C.retire({ ...b, ret: 67, stop: null, pension: 12000 }).prob === 1); const p = c => C.retire({ ...b, inv: 250000, real: .04, vol: .035, stop: null, conf: c }).age; ok('más confianza, más tarde', p(.95) >= p(.75) && p(.75) > 46, `${p(.75)} ${p(.95)}`);
}

/* 2. La app en el navegador */
let pw = null; for (const r of [process.env.PLAYWRIGHT, 'playwright']) if (r && !pw) try { pw = require(r); } catch {}
if (!pw) console.log('--  Sin Playwright: no se prueban las pantallas.');
else {
  const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/json' };
  const srv = http.createServer((q, r) => { const u = q.url.split('?')[0], f = path.join(raiz, u === '/' ? 'index.html' : path.normalize(u)); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(e ? '' : d); }); }).listen(0);
  const url = `http://localhost:${srv.address().port}/`, br = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const abre = async (hoy, exc, inv, op = {}) => {
    const c = await br.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, timezoneId: 'Europe/Madrid', locale: 'es-ES', ...op }), p = await c.newPage(); p.fallos = []; p.on('pageerror', e => p.fallos.push(e.message));
    await p.clock.setFixedTime(new Date(hoy)); await p.route(/^https:/, r => r.abort()); await p.goto(url);
    const F = [{ name: 'Inventado.xlsx', mimeType: 'application/vnd.ms-excel', buffer: Buffer.from(X.excel(exc)) }]; if (inv) F.push({ name: 'Inventada.xml', mimeType: 'text/xml', buffer: Buffer.from(X.pp(inv)) });
    await p.setInputFiles('#file', F); await p.waitForTimeout(1500); await p.click('.nav [data-tab=inicio]'); await p.waitForTimeout(300); return p;
  };
  const n = t => +t.replace(/−/g, '-').replace(/[^\d-]/g, ''), tx = (p, s) => p.innerText(s), dicPP = Math.round(X.ppDiciembre() + X.OTROS.cuentas + X.OTROS.coche + X.OTROS.broker);
  const dicExcel = lee('2026-12-28').months.find(x => x.ym === '2026-12').pat;
  { const c = lee('2026-12-28').months.find(x => x.ym === '2026-12').accts; ok('un banco vacío no corta la lista', c['Banco A'] + c['Banco B'] === X.OTROS.cuentas, JSON.stringify(c)); }
  for (const [t, hoy, exc, inv, fecha, total] of [
    ['28 dic, inversiones de PP', '2026-12-28T12:00:00', { guardado: '2026-12-26' }, {}, '28 dic 2026', dicPP],
    ['31 dic sin actualizar el Excel', '2026-12-31T12:00:00', { guardado: '2026-12-28' }, { acciones: '2026-12-31', fondos: '2026-12-30' }, '31 dic 2026', dicPP],
    ['31 dic con el Excel guardado', '2026-12-31T20:00:00', { guardado: '2026-12-31' }, { acciones: '2026-12-31', fondos: '2026-12-30' }, '31 dic 2026', dicExcel],
    ['2 ene sin actualizar el Excel', '2027-01-02T12:00:00', { guardado: '2026-12-28' }, { acciones: '2026-12-31', fondos: '2026-12-30' }, '31 dic 2026', dicPP],
    ['28 dic sin Portfolio Performance', '2026-12-28T12:00:00', { guardado: '2026-12-26' }, null, '26 dic 2026', dicExcel]]) {
    const p = await abre(hoy, exc, inv), v = n(await tx(p, '#h-val')), d = await tx(p, '#h-date');
    ok(`${t}: total`, Math.abs(v - total) <= 2, `${v}, esperaba ${total}`); ok(`${t}: fecha`, d === fecha, d);
    const b = (await p.locator('.move b').allInnerTexts()).map(n); ok(`${t}: las partes del año suman el total`, Math.abs(b.slice(0, -1).reduce((a, x) => a + x, 0) - b.at(-1)) <= 5, b.join(' '));
    ok(`${t}: sin errores`, !p.fallos.length, p.fallos.join('; ')); await p.context().close();
  }
  for (const [t, hoy, exc, inv] of [['28 dic', '2026-12-28T12:00:00', { guardado: '2026-12-26' }, {}], ['5 ene', '2027-01-05T12:00:00', { guardado: '2026-12-31' }, { acciones: '2027-01-05', fondos: '2026-12-30' }]]) {
    const p = await abre(hoy, exc, inv); await p.click('.nav [data-tab=rentab]'); await p.waitForTimeout(400); const hay = await p.locator('.sum').count();
    if (!hay) { ok(`${t}: qué ha sumado y restado`, !p.fallos.length, p.fallos.join('; ')); console.log('--  Sin años que casen con estos datos.'); await p.context().close(); continue; }
    for (const y of await p.locator('[data-in=sumYear] option').allInnerTexts()) {
      await p.selectOption('[data-in=sumYear]', y); const tot = n(await tx(p, '.total')), v = (await p.locator('.sum > li').evaluateAll(L => L.map(l => l.querySelector('b').innerText))).map(n);
      ok(`${t}: lo que suma y resta en ${y} da el total`, Math.abs(v.reduce((a, x) => a + x, 0) - tot) <= v.length, `${v.join(' ')} / ${tot}`);
    }
    ok(`${t}: sin errores en Rentabilidad`, !p.fallos.length, p.fallos.join('; ')); await p.context().close();
  }
  { const p = await abre('2027-01-05T12:00:00', { guardado: '2026-12-31' }, { acciones: '2027-01-05', fondos: '2026-12-30' }); ok('en enero aparece el año nuevo', (await tx(p, '.years tbody tr')).startsWith('2027'), await tx(p, '.years tbody tr')); await p.context().close(); }
  for (const [w, h, op] of [[320, 640], [393, 852], [430, 932, { colorScheme: 'dark' }], [1280, 900, { isMobile: false, hasTouch: false }]]) {
    const p = await abre('2026-12-28T12:00:00', {}, {}, { viewport: { width: w, height: h }, ...op }), F = [];
    for (const t of ['inicio', 'cartera', 'flujo', 'rentab', 'futuro']) {
      await p.click(`.nav [data-tab=${t}]`); await p.waitForTimeout(500);
      const f = await p.evaluate(() => { const W = document.documentElement.clientWidth, o = document.documentElement.scrollWidth > W ? ['la página'] : []; document.querySelectorAll('main .card *').forEach(x => { if (!x.offsetParent || x.closest('.scroll,svg')) return; const r = x.getBoundingClientRect(), k = x.closest('.card').getBoundingClientRect(); if (r.width && (r.right > k.right + 1 || r.left < k.left - 1)) o.push(x.innerText.slice(0, 30)); }); return o; }); if (f.length) F.push(t + ': ' + f[0]);
    }
    ok(`a ${w} px nada se sale`, !F.length && !p.fallos.length, [...F, ...p.fallos].join('; '));
    if (w === 393) {
      await p.click('.nav [data-tab=futuro]'); await p.click('#plan .link'); await p.waitForTimeout(300);
      const T = await p.evaluate(() => [...document.querySelectorAll('#plan tbody tr')].map(r => { const R = r.getBoundingClientRect(); return [...r.cells].every(c => { const q = c.getBoundingClientRect(); return q.top >= R.top - 1 && q.bottom <= R.bottom + 1 && q.width > 10; }); }));
      ok('la tabla de Futuro se despliega y cada cifra está en su fila', T.length === 20 && T.every(Boolean), T.join(' '));
      await p.click('.nav [data-tab=inicio]'); await p.click('main [data-month="2026-12"]'); await p.selectOption('#sheet-nav [data-nav=y]', '2025'); ok('la ficha salta de año y conserva el mes', await p.textContent('#sheet-title') === 'Diciembre de 2025', await p.textContent('#sheet-title'));
      await p.click('#sheet-nav [data-nav=prev]'); ok('la flecha va al mes anterior', await p.textContent('#sheet-title') === 'Noviembre de 2025', await p.textContent('#sheet-title'));
    }
    await p.context().close();
  }
  { // Enero sin saldos en el Excel: lo comprado sale del colchón, y una cartera vendida entera no se arrastra
    const ene = { acciones: '2027-01-05', fondos: '2027-01-05' }, exc = { guardado: '2026-12-31' }, V = Math.round(X.acciones.valor()), col = async p => n((await p.locator('.card', { hasText: 'Colchón' }).locator('p b').innerText()));
    const a = await abre('2027-01-05T12:00:00', exc, ene), c0 = await col(a), p0 = n(await tx(a, '#h-val')); await a.context().close();
    const b = await abre('2027-01-05T12:00:00', exc, { ...ene, mas: [[1, 'BUY', '2027-01-04', 20, 1000]] }), c1 = await col(b); ok('lo que inviertes sale del colchón', c0 - c1 === 1000, `${c0} ${c1}`); await b.context().close();
    const v = await abre('2027-01-05T12:00:00', exc, { ...ene, mas: [[3, 'SELL', '2027-01-04', X.acciones.titulos, V]] }), p1 = n(await tx(v, '#h-val')); ok('vender una cartera entera no cambia el patrimonio', Math.abs(p1 - p0) <= 2, `${p0} ${p1}`);
    await v.click('.nav [data-tab=cartera]'); await v.click('[data-v=resumen]'); const f = v.locator('[data-asset="Acciones IB (RV)"] b'); ok('ni deja su valor antiguo', !await f.count() || n(await f.innerText()) === 0, await f.count() && await f.innerText()); ok('venta: sin errores', !v.fallos.length, v.fallos.join('; ')); await v.context().close();
  }
  { // Enero recién empezado: lo aportado que aún no está comprado no es una pérdida
    const E = (x = {}) => ({ guardado: '2027-01-01', ene: { ing: 4000, gas: 1200, flow: 2000, cuentas: X.OTROS.cuentas - 2000, ...x } }), dic = { acciones: '2026-12-31', fondos: '2026-12-30' }, nue = { acciones: '2027-01-05', fondos: '2027-01-05' }, hoyExcel = dicExcel - 100, hoyPP = dicPP - 100;
    for (const [t, hoy, exc, inv, total, fila] of [
      ['precios de diciembre', '2027-01-01T10:00:00', E(), dic, hoyExcel, true], ['sin Portfolio Performance', '2027-01-01T10:00:00', E(), null, hoyExcel, true],
      ['precios de enero, sin la compra', '2027-01-05T12:00:00', E(), nue, hoyPP, true], ['con la compra', '2027-01-05T12:00:00', E(), { ...nue, mas: [[1, 'BUY', '2027-01-04', 2000 / (50 * Math.pow(1.001, 23) * 1.004 * X.EXTRA), 2000]] }, hoyPP, false],
      ['enviado al bróker', '2027-01-05T12:00:00', E({ ib: 3000 }), nue, hoyPP, false], ['solo prevista', '2027-01-01T10:00:00', E({ cuentas: X.OTROS.cuentas }), dic, hoyExcel, false]]) {
      const p = await abre(hoy, exc, inv), v = n(await tx(p, '#h-val')), c = await p.innerText('.move'), r = /Inversiones\s*([−+\d.]+)/.exec(c); ok(`enero, ${t}: total`, Math.abs(v - total) <= 15, `${v}, esperaba ${total}`);
      ok(`enero, ${t}: sin pérdida falsa`, !r || n(r[1]) > -50, c); await p.click('main [data-month="2027-01"]'); const f = await p.innerText('dialog'); ok(`enero, ${t}: fila «En camino»`, /En camino\s*2\.000/.test(f) === fila && /En camino/.test(f) === fila, f); await p.click('dialog header [data-act=close]');
      if (fila) { await p.click('.nav [data-tab=cartera]'); if (inv) await p.click('[data-v=resumen]'); await p.click('[data-asset="En camino"]'); await p.click('dialog header [data-act=close]'); for (const x of ['flujo', 'rentab', 'futuro']) await p.click(`.nav [data-tab=${x}]`); await p.click('[data-act=settings]'); await p.click('dialog [data-page=activos]'); ok(`enero, ${t}: no se puede elegir en Ajustes`, !/En camino/.test(await p.innerText('dialog'))); }
      ok(`enero, ${t}: sin errores`, !p.fallos.length, p.fallos.join('; ')); await p.context().close();
    }
  }
  { // Una posición sin precio no es una pérdida del 100 %
    const p = await abre('2026-12-28T12:00:00', {}, { sinPrecio: 3 }); await p.click('.nav [data-tab=cartera]'); await p.click('[data-v=posiciones]'); const t = await p.innerText('main');
    ok('sin precio no sale como pérdida', !/−100/.test(t) && await p.locator('[data-pos]', { hasText: 'Empresa inventada' }).count() === 1, t.slice(0, 300)); await p.locator('[data-pos]', { hasText: 'Empresa inventada' }).click(); ok('sin precio, la ficha se abre', !p.fallos.length && !/−100|NaN/.test(await p.innerText('dialog')), p.fallos.join('; ')); await p.context().close();
  }
  { const p = await abre('2026-12-28T12:00:00', {}, { solo: true, mas: [[0, 'BUY', '2026-12-10', 5, 500]] }); for (const t of ['cartera', 'rentab', 'futuro']) { await p.click(`.nav [data-tab=${t}]`); await p.waitForTimeout(300); } ok('un archivo que empieza este mes no rompe nada', !p.fallos.length, p.fallos.join('; ')); await p.context().close(); }
  for (const w of [1100, 1288, 1700]) { // En PC las posiciones son una tabla: cada cifra bajo su título y sin cortar
    const p = await abre('2026-12-28T12:00:00', {}, { sinPrecio: 3 }, { viewport: { width: w, height: 900 }, isMobile: false, hasTouch: false }); await p.click('.nav [data-tab=cartera]'); await p.click('[data-v=posiciones]'); await p.waitForTimeout(300);
    const f = await p.evaluate(() => { const R = e => Math.round(e.getBoundingClientRect().right), C = [...document.querySelectorAll('.tabla .cols>span')].slice(1).map(R), cel = r => [...r.querySelectorAll('b,small,span')].filter(e => !e.matches('.nm') && e.offsetParent && !e.querySelector('span') && getComputedStyle(e).display !== 'contents' && e.textContent.trim());
      const F = [...document.querySelectorAll('.tabla .row')].filter(r => !/Sin precio/.test(r.innerText)); return { n: F.length, mal: F.map(r => cel(r).map(R)).filter(x => x.join() !== C.join()), C, ancho: document.documentElement.scrollWidth <= innerWidth }; });
    ok(`a ${w} px la tabla de posiciones cuadra`, f.n === 3 && !f.mal.length && f.ancho && !p.fallos.length, JSON.stringify(f) + p.fallos.join('; ')); await p.context().close();
  }
  { const p = await abre('2026-12-28T12:00:00', { guardado: '2026-12-26' }, {}); await p.click('.nav [data-tab=rentab]'); const o = await p.locator('[data-in=anBench] option').allTextContents(); ok('como mucho tres opciones para comparar', o.length <= 3, o.join('/')); ok('por defecto, 6, 7 y 8 %', await p.locator('[data-in=anBench]').inputValue() === 'fijo');
    const L = async t => { await p.getByRole('button', { name: t, exact: true }).first().click(); await p.waitForTimeout(400); return p.innerText('#l-ports'); }, a1 = await L('1 año'), a3 = await L('3 años'); ok('a más de un año, rentabilidad anual', !/al año/.test(a1) && /Toda tu cartera: [+−]\d+,\d\s%\sal año/.test(a3), a1 + ' // ' + a3);
    for (const x of ['fijo', 'nada', ...o.slice(2)]) { await p.selectOption('[data-in=anBench]', x === o[2] ? { label: x } : x); await p.waitForTimeout(300); ok(`comparar con ${x}`, await p.locator('[data-in=anBench] option').count() === o.length && (await p.locator('[data-in=anBench]').inputValue()) !== '' && (x === 'nada' || (await p.innerText('#l-ports')).replace(/\s/g, ' ').includes(x === 'fijo' ? '7 % anual' : x)), await p.innerText('#l-ports')); } ok('comparar: sin errores', !p.fallos.length, p.fallos.join('; ')); await p.context().close(); }
  for (const [w, cols] of [[375, 2], [393, 2], [920, 3], [1288, 6], [1600, 6]]) { // La pestaña Futuro, sin huecos en ningún ancho
    const p = await abre('2026-12-28T12:00:00', { guardado: '2026-12-26' }, {}, { viewport: { width: w, height: 900 }, isMobile: w < 900, hasTouch: w < 900 }); await p.click('.nav [data-tab=futuro]'); ok('sin año de nacimiento se ve qué falta', !await p.locator('#ret').count() && await p.getAttribute('[data-in=born]', 'placeholder') === 'Falta');
    const pon = async (k, v) => { await p.fill(`[data-in=${k}]`, v); await p.locator(`[data-in=${k}]`).blur(); await p.waitForTimeout(200); }; await pon('born', '83'); ok('un año imposible no cuenta', await p.inputValue('[data-in=born]') === ''); await pon('born', '1980'); await pon('retAge', '50');
    const g = await p.evaluate(() => { const filas = s => { const r = {}; document.querySelectorAll(s).forEach(e => { const y = Math.round(e.getBoundingClientRect().top); r[y] = (r[y] || 0) + 1; }); return Object.values(r); }, y = s => document.querySelector(s).getBoundingClientRect(); return { f: filas('.calc .fields>* .in,.calc .fields .sel'), s: filas('#ret .stats>*'), antes: y('.calc').bottom < y('#ret').top, lleno: ['.calc', '#ret'].every(s => Math.abs(y(s).width - y('#plan').width) < 1), ancho: document.documentElement.scrollWidth <= innerWidth }; });
    ok(`Futuro a ${w} px: filas completas`, g.f.every(n => n === cols) && new Set(g.s).size === 1 && g.antes && g.lleno && g.ancho, JSON.stringify(g)); ok('dejar de ahorrar sigue al retiro', await p.inputValue('[data-in=stopAge]') === '50');
    if (w === 393) { await p.click('#plan .link'); const t = await p.innerText('#plan'); ok('al retirarte, año a año descuenta lo que gastas', /−\d/.test(t.split('2031')[1] || '') && !/−\d/.test(t.split('2030')[0]), t.slice(0, 400)); await p.click('[data-act=hide]'); ok('ocultar tapa también la retirada', !/\d\.\d{3}/.test(await p.innerText('.calc') + await p.innerText('#ret')) && await p.locator('.calc input[value="••••"]').count() === 3, await p.innerText('.calc')); await p.click('[data-act=hide]'); await pon('save', '1.234'); ok('los importes se leen y se escriben con puntos', await p.inputValue('[data-in=save]') === '1.234' && /14\.808/.test(await p.innerText('#plan')), await p.inputValue('[data-in=save]')); await pon('save', ''); ok('vacío, vuelve al ahorro medio', /^\d/.test(await p.inputValue('[data-in=save]')) && await p.inputValue('[data-in=save]') !== '1.234');
      await p.click('#ret [data-page=futuro]'); const aj = async (k, v) => { const l = p.locator(`dialog [data-in=${k}]`); await l.fill(v); await l.blur(); await p.waitForTimeout(200); return l.inputValue(); }, r0 = await p.innerText('#ret .stats'); ok('Ajustes: los supuestos se guardan y se escriben bien', await aj('goal', '900000') === '900.000' && await aj('ret', '4.5') === '4.5' && await aj('born', '83') === '' && await aj('born', '1980') === '1980');
      ok('Ajustes: Futuro cambia con ellos', /900\.000/.test(await p.innerText('.hero')) && /4,5 % de rentabilidad/.test(await p.innerText('#ret')) && await p.innerText('#ret .stats') !== r0, await p.innerText('#ret')); await p.click('dialog header [data-act=close]'); }
    ok('Futuro: sin errores', !p.fallos.length, p.fallos.join('; ')); await p.context().close();
  }
  { // Si el móvil no puede guardar, la sincronización no se da por hecha
    const p = await abre('2026-12-28T12:00:00', { guardado: '2026-12-26' }, {}), B = Buffer.from(X.excel({ guardado: '2026-12-27' })).toString('base64'), clave = 'a'.repeat(64);
    await p.evaluate(([b, k]) => { const s = window.VisorSync, u = Uint8Array.from(atob(b), c => c.charCodeAt(0)); s.pull = async f => { if (f === 'pp') return null; return { name: 'Cuentas.xlsx', bytes: u, tag: 'nuevo' }; }; const g = Storage.prototype.setItem; window.lleno = true; Storage.prototype.setItem = function (c, v) { if (window.lleno && v.length > 3000) throw new Error('lleno'); return g.call(this, c, v); }; }, [B, clave]);
    await p.click('[data-act=settings]'); await p.locator('dialog button', { hasText: 'Datos' }).first().click(); await p.fill('#sync-key', clave); await p.click('#sync-form button'); await p.waitForTimeout(1500);
    const g = await p.evaluate(() => JSON.stringify(localStorage)); ok('si no cabe, no lo da por sincronizado', !/nuevo\\*"/.test(g) && !/\\*"at\\*":\d/.test(g.slice(g.indexOf('sync'))), g.slice(g.indexOf('sync'), g.indexOf('sync') + 200)); ok('y lo dice', /no ha podido guardar/.test(await p.innerText('body')), ''); await p.context().close();
  }
  await br.close(); srv.close();
}
console.log(mal ? `\n${mal} pruebas mal` : '\nTodo bien'); process.exit(mal ? 1 : 0);
