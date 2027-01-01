/* Visor Patrimonial v4.6 — lector del Excel.
 * Lee cada hoja de año por BLOQUES (Resumen, Ingresos, Gastos, Patrimonio), no por
 * etiquetas sueltas: así «Caixa» (detalle de cuentas) no se suma dos veces y una fila
 * nueva dentro de Patrimonio se detecta sola. */
(function (root) {
  'use strict';

  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const norm = s => String(s ?? '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');

  // Nombres que han cambiado con los años y son el mismo activo o la misma categoría.
  const ALIAS = {
    'acciones': 'Acciones IB (RV)', 'acciones (rv)': 'Acciones IB (RV)',
    'pp': 'PP (RV)'
  };
  const ALIAS_CAT = { 'otros': 'Otros y ajustes', 'estudios': 'Estudios y NRL', 'otros nrl': 'Estudios y NRL' };

  // Devuelve número o null si la celda está vacía (importa: vacío no es lo mismo que 0).
  function num(v) {
    if (typeof v === 'number') return isFinite(v) ? v : null;
    let s = String(v ?? '').trim();
    if (!s || s === '-' || s.startsWith('#')) return null;
    if (!/^[-+(]?[\d.,\s]+\)?\s*(€|%)?$/.test(s)) return null;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^-?\d{1,3}(\.\d{3})+(\D|$)/.test(s)) s = s.replace(/\./g, '');
    const n = parseFloat(s.replace(/[^-0-9.]/g, ''));
    return isNaN(n) ? null : n;
  }

  /** Clase automática de un activo según su etiqueta. null = no reconocida. */
  function autoClass(label) {
    const l = norm(label);
    if (/^(cuentas|efectivo|cash|liquidez)\b/.test(l)) return 'Cash';
    if (/\boro\b|\bgold\b/.test(l)) return 'Oro';
    if (/^(ib|ibkr|interactive|broker)\b.*\brf\b/.test(l)) return 'Broker'; // efectivo, opciones y bonos juntos
    if (/\brf\b/.test(l)) return 'RF';
    if (/\brv\b|^acciones|^pp\b|^fondos\b/.test(l)) return 'RV';
    if (/^x3$|ocean|coche|vehiculo|moto|vivienda|piso|garaje/.test(l)) return 'Fijos';
    return null;
  }

  /** ¿El nombre dice claramente de qué tipo es? «Fondos defensivos» no: se cuenta como renta variable, pero se pregunta. */
  const sure = label => !!autoClass(label) && !(/^fondos? \S/.test(norm(label)) && !/\br[fv]\b|\boro\b/.test(norm(label)));

  function parseYear(aoa, year, warnings) {
    const lab = r => norm(aoa[r] && aoa[r][0]);
    const find = (names, from = 0, to = aoa.length) => {
      for (let r = from; r < to; r++) if (names.includes(lab(r))) return r;
      return -1;
    };
    // Columnas de cada mes según la cabecera (Ene…Dic), no por posición fija.
    const cols = Array(12).fill(-1);
    for (let r = 0; r < Math.min(5, aoa.length); r++) {
      (aoa[r] || []).forEach((v, c) => { const i = MESES.indexOf(norm(v).slice(0, 3)); if (i >= 0 && cols[i] < 0) cols[i] = c; });
      if (cols.every(c => c >= 0)) break;
    }
    if (cols.some(c => c < 0)) { warnings.push(`Hoja ${year}: no encuentro la cabecera con los doce meses.`); return null; }

    const rIng = find(['ingresos']), rGas = find(['gastos']), rAho = find(['ahorro']);
    if (rIng < 0 || rGas < 0) { warnings.push(`Hoja ${year}: faltan las filas Ingresos o Gastos.`); return null; }
    const bIng = find(['ingresos'], rIng + 1), eIng = bIng < 0 ? -1 : find(['total'], bIng + 1);
    const bGas = find(['gastos'], Math.max(rGas + 1, eIng)), eGas = bGas < 0 ? -1 : find(['total'], bGas + 1);
    const bPat = find(['patrimonio'], Math.max(eGas, eIng, rGas) + 1);
    const eInv = bPat < 0 ? -1 : find(['total invertido', 'invertido total'], bPat + 1);
    let rSum = -1;
    for (let r = Math.max(bPat, 0); r < aoa.length; r++) if (lab(r) === String(year)) { rSum = r; break; }
    if (bPat < 0 || eInv < 0) { warnings.push(`Hoja ${year}: no encuentro el bloque Patrimonio … Total invertido.`); return null; }

    const top = bIng > 0 ? bIng : bPat;
    const R = {
      flow: find(['invertido'], 0, top),
      rent: find(['rentab inv', 'rentabilidad inv', 'rentab. inv', 'rentabilidad inversiones', 'rend inv'], 0, top),
      dep: find(['depreciacion'], 0, top), bal: find(['balance'], 0, top), pat: find(['patrimonio'], 0, top),
      pRF: find(['% rf'], eInv)
    };
    const assets = [];
    for (let r = bPat + 1; r < eInv; r++) if (lab(r)) assets.push(r);
    const cats = (b, e) => { const o = []; if (b >= 0 && e > b) for (let r = b + 1; r < e; r++) if (lab(r)) o.push(r); return o; };
    const cIng = cats(bIng, eIng), cGas = cats(bGas, eGas);

    // Debajo: notas de cada mes y detalle de cuentas (hasta su total, con o sin etiqueta).
    let p = Math.max(rSum, eInv) + 1;
    while (p < aoa.length && (lab(p) === '' ? !(aoa[p] || []).some(v => typeof v === 'string' && v.trim()) : lab(p).startsWith('%'))) p++;
    const notes = [], accts = []; let rAcc = -1;
    for (; p < aoa.length; p++) {
      const row = aoa[p] || [], l = lab(p);
      const nums = cols.filter(c => num(row[c]) !== null).length;
      if (!l && !accts.length) { if (cols.some(c => typeof row[c] === 'string' && row[c].trim())) notes.push(p); continue; }
      if (l === 'presupuesto') break;
      if (l && !l.startsWith('total') && nums) { accts.push(p); continue; }
      if (l && !l.startsWith('total') && accts.length) continue; // un banco sin saldo en todo el año
      if (accts.length) { if (nums) rAcc = p; break; }
    }

    // Detalle del bróker: de aquí sale qué parte es renta fija.
    const det = []; for (let r = Math.max(rSum, eInv) + 1; r < aoa.length && lab(r) !== 'presupuesto'; r++) if (/^(efectivo|bonos|letras|combos) (ib|ibkr|broker)$/.test(lab(r))) det.push(r);

    const months = cols.map((c, i) => {
      const g = r => r < 0 ? null : num(aoa[r] && aoa[r][c]);
      const obj = (rows, alias) => {
        const o = {};
        rows.forEach(r => { const v = g(r); if (v === null) return; const raw = String(aoa[r][0]).trim(), k = alias[norm(raw)] || raw; o[k] = (o[k] || 0) + v; });
        return o;
      };
      const a = obj(assets, ALIAS), sum = Object.values(a).reduce((x, y) => x + y, 0);
      const ing = g(rIng) ?? 0, gas = g(rGas) ?? 0;
      return {
        ym: `${year}-${String(i + 1).padStart(2, '0')}`, y: year, m: i + 1,
        ing, gas, aho: g(rAho) ?? ing - gas, flow: g(R.flow) ?? 0, rent: g(R.rent), dep: g(R.dep) ?? 0,
        bal: g(R.bal), pat: g(R.pat) ?? g(rSum) ?? sum, sum, inv: g(eInv) ?? 0, pRF: g(R.pRF),
        assets: a, ingCat: obj(cIng, ALIAS_CAT), gasCat: obj(cGas, ALIAS_CAT),
        notes: notes.map(r => aoa[r][c]).filter(v => typeof v === 'string' && v.trim()).map(v => v.trim()),
        accts: obj(accts, {}), acctTotal: g(rAcc),
        bonds: det.some(r => g(r) !== null) ? det.filter(r => /^(bonos|letras)/.test(lab(r))).reduce((x, r) => x + (g(r) ?? 0), 0) : null
      };
    });

    let budget = null;
    const rB = find(['presupuesto']);
    if (rB >= 0) {
      const b = {};
      for (let r = rB + 1; r < Math.min(rB + 14, aoa.length); r++) { const v = num(aoa[r] && aoa[r][1]); if (lab(r) && v !== null) b[lab(r)] = v; }
      budget = { ing: b['ingresos'] ?? 0, gas: Math.abs(b['gastos'] ?? 0), aho: b['ahorro'] ?? 0, flow: b['inversiones'] ?? 0,
        rent: b['rentabilidad inversiones'] ?? 0, dep: b['depreciacion'] ?? 0, ini: b['inicio ano'] ?? null, fin: b['fin ano'] ?? null };
    }
    return { months, budget, noRent: R.rent < 0 };
  }

  // Hoja «Resumen»: solo hace falta para los años sin hoja propia (2016–2018).
  function parseResumen(aoa) {
    const h = aoa.findIndex(r => r && norm(r[0]) === 'ano');
    if (h < 0) return [];
    const head = aoa[h].map(norm), col = k => head.findIndex(x => x && x.startsWith(k));
    const C = { ing: col('ingresos'), gas: col('gastos'), aho: col('ahorro'), inv: col('capital invertido'), flow: col('invertido en'), rent: col('rentab'), pat: col('patrimonio') };
    const out = [];
    for (let r = h + 1; r < aoa.length; r++) {
      const y = num(aoa[r] && aoa[r][0]); if (!y || y < 1990 || y > 2100) continue;
      const o = { y }; for (const k in C) o[k] = C[k] < 0 ? null : num(aoa[r][C[k]]); out.push(o);
    }
    return out;
  }

  function parseWorkbook(XLSX, data) {
    const wb = XLSX.read(data, { type: 'array' }), warnings = [];
    const toAoa = n => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, blankrows: true });
    const years = wb.SheetNames.filter(n => /^\s*(19|20)\d{2}\s*$/.test(n)).sort((a, b) => a - b);
    if (!years.length) throw new Error('Este archivo no tiene hojas con nombre de año (2025, 2026…). ¿Es Cuentas.xlsx?');
    const months = [], budgets = {}, noRent = [];
    years.forEach(n => {
      const y = parseInt(n, 10), r = parseYear(toAoa(n), y, warnings);
      if (r) { months.push(...r.months); if (r.budget) budgets[y] = r.budget; if (r.noRent) noRent.push(y); }
    });
    // «Deuda X» pasó a llamarse «Alguien X»: es la misma fila si nunca coinciden en el mismo mes.
    const names = [...new Set(months.flatMap(m => Object.keys(m.assets)))];
    names.filter(n => /^deuda /i.test(n)).forEach(n => {
      const y = norm(n).slice(6), t = names.find(x => x !== n && norm(x).endsWith(' ' + y)); if (!t || months.some(m => m.assets[n] !== undefined && m.assets[t] !== undefined)) return;
      months.forEach(m => { if (m.assets[n] !== undefined) { m.assets[t] = m.assets[n]; delete m.assets[n]; } });
    });
    const res = wb.SheetNames.find(n => norm(n) === 'resumen');
    if (!months.length) throw new Error('He abierto el archivo, pero no reconozco la estructura de ninguna hoja de año.');
    // Cuándo se guardó el Excel: dice si un mes ya terminado se ha actualizado de verdad, porque «Rentab inv» puede ser una fórmula.
    const d = wb.Props && wb.Props.ModifiedDate ? new Date(wb.Props.ModifiedDate) : null, two = n => String(n).padStart(2, '0'), saved = d && !isNaN(d) ? `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}` : null;
    return { v: 4, r: 47, saved, noRent, others: wb.SheetNames.filter(n => !years.includes(n)), months, budgets, annual: res ? parseResumen(toAoa(res)) : [], warnings };
  }

  root.VisorParser = { parseWorkbook, autoClass, sure, norm, num };
})(typeof window !== 'undefined' ? window : globalThis);
