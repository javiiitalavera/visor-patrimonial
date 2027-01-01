// Datos INVENTADOS para las pruebas: un Excel y un archivo de Portfolio Performance con la misma forma que los de verdad.
// Aquí nunca debe ir ninguna cifra real: el repositorio es público.
import { createRequire } from 'node:module';
const XLSX = createRequire(import.meta.url)('../xlsx.full.min.js');
const dos = n => String(n).padStart(2, '0'), finDeMes = (y, m) => new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);

// Una inversión por cartera: [cartera, fila del Excel, nombre, precio inicial, subida mensual, títulos al empezar, compra mensual en €]
const INV = [
  ['Fondos RV', 'Fondos RV', 'Fondo mundial inventado', 100, .008, 300, 500],
  ['Fondos RF', 'Fondos RF', 'Fondo de bonos inventado', 50, .001, 200, 0],
  ['PP', 'PP (RV)', 'Plan de pensiones inventado', 20, .006, 400, 0],
  ['Acciones', 'Acciones IB (RV)', 'Empresa inventada SA', 10, -.002, 500, 0]
];
const MESES = []; for (let y = 2025; y < 2027; y++) for (let m = 1; m < 13; m++) MESES.push([y, m]);
const precio = (i, k) => INV[i][3] * Math.pow(1 + INV[i][4], k) * (1 + (k % 5 - 2) * .004);
const titulos = (i, k) => { let q = INV[i][5]; if (INV[i][6]) for (let j = 1; j <= k; j++) q += INV[i][6] / precio(i, j); return q; };
export const valor = (i, k) => titulos(i, k) * precio(i, k);

/** Lo que vale todo en PP en diciembre de 2026 si el último precio sube un poco respecto a fin de mes. */
export const EXTRA = 1.01;
export const ppDiciembre = () => INV.map((_, i) => valor(i, 23) * EXTRA).reduce((a, b) => a + b);
export const acciones = { titulos: INV[3][5], valor: () => valor(3, 23) * EXTRA };
export const OTROS = { cuentas: 11730, coche: 9370, broker: 1000 };

/** `mas`: operaciones añadidas, [inversión, tipo, fecha, títulos, euros]. `sinPrecio`: inversión que se queda sin cotización. `solo`: solo las de `mas`. */
export function pp({ acciones = '2026-12-28', fondos = '2026-12-24', mas = [], sinPrecio = -1, solo = false } = {}) {
  const c = v => Math.round(v * 100), p8 = v => Math.round(v * 1e8);
  const secs = INV.map((s, i) => {
    const P = [['2024-12-31', s[3]], ...MESES.slice(0, 23).map(([y, m], k) => [finDeMes(y, m), precio(i, k)])];
    P.push([i === 3 ? acciones : fondos, precio(i, 23) * EXTRA]);
    return `<security><uuid>s${i}</uuid><name>${s[2]}</name><currencyCode>EUR</currencyCode><isin>XX000000000${i}</isin><prices>${(i === sinPrecio ? [] : P).map(([d, v]) => `<price t="${d}" v="${p8(v)}"/>`).join('')}</prices><attributes><map/></attributes><events/><isRetired>false</isRetired></security>`;
  });
  const ops = INV.map((s, i) => {
    const T = [['2024-12-31', s[5], s[5] * s[3]]]; if (s[6]) for (let k = 1; k < 24; k++) T.push([`${MESES[k][0]}-${dos(MESES[k][1])}-05`, s[6] / precio(i, k), s[6]]);
    if (solo) T.length = 0; mas.filter(o => o[0] === i).forEach(o => T.push([o[2], o[3], o[4], o[1]]));
    return T.map(([d, q, v, tipo = 'BUY'], n) => `<portfolio-transaction><uuid>t${i}-${n}</uuid><date>${d}T00:00</date><currencyCode>EUR</currencyCode><amount>${c(v)}</amount><security reference="../../../../../securities/security${i ? `[${i + 1}]` : ''}"/><shares>${p8(q)}</shares><units/><type>${tipo}</type></portfolio-transaction>`).join('');
  });
  return `<client><version>70</version><baseCurrency>EUR</baseCurrency><securities>${secs.join('')}</securities><watchlists/>
<accounts><account><uuid>a0</uuid><name>Efectivo</name><currencyCode>EUR</currencyCode><isRetired>false</isRetired><transactions/></account></accounts>
<portfolios>${INV.map((s, i) => `<portfolio><uuid>p${i}</uuid><name>${s[0]}</name><isRetired>false</isRetired><referenceAccount reference="../../../accounts/account"/><transactions>${ops[i]}</transactions></portfolio>`).join('')}</portfolios><plans/><taxonomies/><dashboards/><properties/></client>`;
}

/** El Excel, con diciembre de 2026 relleno. `guardado` es la fecha que Excel escribe dentro del archivo. `ene`: enero de 2027 empezado,
 *  con las inversiones igual que en diciembre: { ing, gas, flow, cuentas, ib }. */
export function excel({ guardado = '2026-12-28', ene = null } = {}) {
  const wb = XLSX.utils.book_new(); let pat0 = 0, inv0 = 0;
  for (const y of [2025, 2026, 2027]) {
    const col = m => y === 2027 ? null : (y - 2025) * 12 + m, filas = {}, pon = (n, f) => { filas[n] = Array.from({ length: 12 }, (_, m) => f(m, col(m))); };
    pon('nom', (m, k) => k === null ? 0 : 3000); pon('casa', (m, k) => k === null ? 0 : 1000); pon('viajes', (m, k) => k === null ? 0 : m === 6 ? 600 : 100);
    pon('cuentas', (m, k) => k === null ? 0 : 11730 - (23 - k) * 100); pon('coche', (m, k) => k === null ? 9370 - (m + 1) * 100 : 9370 + (23 - k) * 100); pon('ib', (m, k) => k === null ? 0 : 1000);
    INV.forEach((s, i) => pon(s[1], (m, k) => k === null ? 0 : Math.round(valor(i, k))));
    const e = y === 2027 && ene; if (e) { filas.nom[0] = e.ing; filas.casa[0] = e.gas; filas.cuentas[0] = e.cuentas; filas.ib[0] = e.ib ?? 1000; INV.forEach((s, i) => { filas[s[1]][0] = Math.round(valor(i, 23)); }); }
    const N = INV.map(s => s[1]), inv = filas.nom.map((_, m) => N.reduce((a, n) => a + filas[n][m], filas.ib[m])), pat = inv.map((v, m) => v + filas.cuentas[m] + filas.coche[m]);
    const ing = filas.nom, gas = filas.casa.map((v, m) => v + filas.viajes[m]), flow = ing.map((_, m) => e && !m ? e.flow : col(m) === null ? 0 : 500), F = (n, a) => [n, ...a];
    const rent = inv.map((v, m) => { if (col(m) === null && !(e && !m)) return ''; const r = m || inv0 ? v - (m ? inv[m - 1] : inv0) - flow[m] : 100; return r; }), bal = pat.map((v, m) => v - (m ? pat[m - 1] : pat0));
    const A = [[String(y), 'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'], ['Resumen'], F('Ingresos', ing), F('Gastos', gas), F('Ahorro', ing.map((v, m) => v - gas[m])), ['% ahorro'], F('Invertido', flow), F('Rentab inv', rent), ['% cobertura gastos'],
      F('Depreciación', ing.map(() => -100)), F('Balance', bal), F('Patrimonio', pat), [], ['Ingresos'], F('Nómina', filas.nom), F('Total', ing), [], ['Gastos'], F('Vivienda y suministros', filas.casa), F('Viajes', filas.viajes), F('Total', gas), [],
      ['Patrimonio'], F('Cuentas', filas.cuentas), F('Coche', filas.coche), F('Fondos RF', filas['Fondos RF']), F('IB (RF)', filas.ib), ...['Acciones IB (RV)', 'Fondos RV', 'PP (RV)'].map(n => F(n, filas[n])), F('Total invertido', inv), [y, ...pat], [],
      F('% cash', pat.map(() => 0)), F('% RF', pat.map(() => 0)), F('% RV', pat.map(() => 0)), [], ['', ...(y === 2026 ? ['', '', 'Billetes 300'] : [])], [], F('Banco A', filas.cuentas.map(v => v - v % 1000)), ['Banco vacío'], F('Banco B', filas.cuentas.map(v => v % 1000)), F('Total CC', filas.cuentas), [], F('Efectivo IB', filas.ib), F('Bonos IB', filas.ib.map(() => 0)), F('Total IB', filas.ib)];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(A), String(y)); if (y < 2027) { pat0 = pat[11]; inv0 = inv[11]; }
  }
  wb.Props = { ModifiedDate: new Date(guardado + 'T12:00:00') };
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}
