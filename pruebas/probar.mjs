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
  await br.close(); srv.close();
}
console.log(mal ? `\n${mal} pruebas mal` : '\nTodo bien'); process.exit(mal ? 1 : 0);
