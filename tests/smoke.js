'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');

const sharedCode = read('fdz-shared.js');
const gymHtml = read('app_gym_tracker.html');
const nutHtml = read('app_nutricion_guia.html');
const idxHtml = read('index.html');
const swCode = read('sw.js');

function extractInlineScript(html) {
  const matches = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)];
  return matches.map(m => m[1]).filter(s => s.trim().length > 0).join('\n');
}

// 1. Sintaxis y legibilidad (sin funciones minificadas de >400 chars por línea en JS)
for (const [name, code] of [
  ['fdz-shared.js', sharedCode],
  ['sw.js', swCode],
  ['index.html inline', extractInlineScript(idxHtml)],
  ['app_gym_tracker.html inline', extractInlineScript(gymHtml)],
  ['app_nutricion_guia.html inline', extractInlineScript(nutHtml)]
]) {
  new vm.Script(code, { filename: name });
  const longLines = code.split(/\r?\n/).filter(l => l.length > 400);
  assert.equal(
    longLines.length,
    0,
    `${name} tiene líneas >400 chars (${longLines.map(l => l.length).join(', ')})`
  );
}

// 2. Cargar fdz-shared.js en sandbox controlado
const store = {};
const sandbox = {
  window: {},
  document: {
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: () => ({}),
    body: { append() {} }
  },
  localStorage: {
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; },
    get length() { return Object.keys(store).length; },
    key: i => Object.keys(store)[i]
  },
  navigator: {},
  location: { reload() {} },
  Date, Math, Number, String, Object, Array, JSON, RegExp, URL, Blob, console,
  setTimeout, clearTimeout, setInterval, clearInterval
};
sandbox.window = sandbox;
vm.runInNewContext(sharedCode, sandbox);
const FDZ = sandbox.FDZ;

const resetStore = () => {
  Object.keys(store).forEach(k => { delete store[k]; });
};

// 3. parseCustomMeal (P0)
{
  const m1 = FDZ.parseCustomMeal('1 Medialuna');
  assert.equal(m1.kcal, 155);
  assert.equal(m1.unmatched.length, 0);

  const m2 = FDZ.parseCustomMeal('banana mediana');
  assert.equal(m2.kcal, 105);

  const m3 = FDZ.parseCustomMeal('200g fideos cocidos');
  assert.equal(m3.kcal, 300);
  assert.equal(m3.c, 60);

  const m4 = FDZ.parseCustomMeal('100g queso');
  assert.equal(m4.kcal, 345);
  assert.equal(m4.p, 24);

  const m5 = FDZ.parseCustomMeal('1 hamburguesa con papas fritas');
  assert.equal(m5.kcal, 715);
  assert.equal(m5.p, 28);
  assert.equal(m5.g, 35);

  const m6 = FDZ.parseCustomMeal('1 mandarina y 1 kiwi');
  assert.equal(m6.kcal, 108);

  const m7 = FDZ.parseCustomMeal('20 piezas de sushi');
  assert.equal(m7.kcal, 840);

  const m8 = FDZ.parseCustomMeal('200g vacio con ensalada');
  assert.equal(m8.kcal, 375);

  const m9 = FDZ.parseCustomMeal('1/2 palta');
  assert.equal(m9.g, 10);
  assert.equal(m9.kcal, 115);

  const mUnk = FDZ.parseCustomMeal('1 chocotorta');
  assert.equal(mUnk.unmatched.length, 1);
}

// 4. suggestedWeight & progressionAdvice (P0)
{
  resetStore();
  // L:A1 3 x 6-8 con 80kg x 1, 5, 4 => debe mantener 80, NUNCA 82.5
  FDZ.set('gym:L:1:A1:1:kg', '80');
  FDZ.set('gym:L:1:A1:1:r', '1');
  FDZ.set('gym:L:1:A1:2:kg', '80');
  FDZ.set('gym:L:1:A1:2:r', '5');
  FDZ.set('gym:L:1:A1:3:kg', '80');
  FDZ.set('gym:L:1:A1:3:r', '4');
  const exLA1 = FDZ.workout.L.core[0];
  assert.equal(FDZ.suggestedWeight('L', 'A1', exLA1[3], exLA1[4], 2), 80);

  // L:A1 con 80kg x 8, 8, 8 => sube a 82.5
  FDZ.set('gym:L:1:A1:1:r', '8');
  FDZ.set('gym:L:1:A1:2:r', '8');
  FDZ.set('gym:L:1:A1:3:r', '8');
  assert.equal(FDZ.suggestedWeight('L', 'A1', exLA1[3], exLA1[4], 2), 82.5);

  // M:A1 Dominadas BW (kg vacío) con 8/8/8/8
  const exMA1 = FDZ.workout.M.core[0];
  for (let i = 1; i <= 4; i++) {
    FDZ.set(`gym:M:1:A1:${i}:kg`, '');
    FDZ.set(`gym:M:1:A1:${i}:r`, '8');
  }
  const advMA1W1 = FDZ.progressionAdvice('M', 'A1', exMA1[3], exMA1[4], exMA1[6], 1);
  assert.match(advMA1W1, /Objetivo superado/i);
  const advMA1W2 = FDZ.progressionAdvice('M', 'A1', exMA1[3], exMA1[4], exMA1[6], 2);
  assert.match(advMA1W2, /Rango completado/i);

  // V:A1 (3-4 x 8-10) con 10/10/10/6 NO debe sugerir subir
  const exVA1 = FDZ.workout.V.core[0];
  for (let i = 1; i <= 4; i++) {
    FDZ.set(`gym:V:1:A1:${i}:kg`, '70');
    FDZ.set(`gym:V:1:A1:${i}:r`, i === 4 ? '6' : '10');
  }
  assert.equal(FDZ.suggestedWeight('V', 'A1', exVA1[3], exVA1[4], 2), 70);
  const advVA1 = FDZ.progressionAdvice('V', 'A1', exVA1[3], exVA1[4], exVA1[6], 1);
  assert.doesNotMatch(advVA1, /Objetivo superado/i);

  // V:A2 movilidad (RIR —) NO sugiere sobrecarga
  const exVA2 = FDZ.workout.V.core[1];
  for (let i = 1; i <= 3; i++) {
    FDZ.set(`gym:V:1:A2:${i}:r`, '5');
  }
  const advVA2 = FDZ.progressionAdvice('V', 'A2', exVA2[3], exVA2[4], exVA2[6], 1);
  assert.match(advVA2, /Descanso activo/i);
}

// 5. shopping() en Día C con nut:option:snack = 2 (P0)
{
  resetStore();
  const nutScript = extractInlineScript(nutHtml);
  const shopMatch = nutScript.match(/function shopping\(\)\s*\{[\s\S]*?\n\s{4}\}/);
  assert.ok(shopMatch, 'No se encontró function shopping() en app_nutricion_guia.html');
  FDZ.set('nut:option:breakfast', '0');
  FDZ.set('nut:option:lunch', '0');
  FDZ.set('nut:option:snack', '2');
  FDZ.set('nut:option:dinner', '0');

  for (const day of ['A', 'Ap', 'B', 'C']) {
    const fn = new Function(
      'FDZ', 'get', 'mealFor', 'mealIds', 'state',
      `${shopMatch[0]}; return shopping();`
    );
    const out = fn(FDZ, FDZ.get, FDZ.mealFor, ['breakfast', 'lunch', 'snack', 'dinner'], { day });
    assert.match(out, /Lista de Compras Semanal/);
    if (day === 'C') {
      assert.match(out, /cortes magros · ~2\.5 kg/);
      assert.match(out, /Atún \/ merluza \/ salmón · 2 latas/);
    }
  }
}

// 6. diagnoseBiometrics() (P0)
{
  // Meseta / Rebote (+1.5 kg / +2 cm en 14 días)
  const d1 = FDZ.diagnoseBiometrics([
    { date: '2026-11-28', weight: '83.0', waist: '92', flanks: '95' },
    { date: '2026-11-14', weight: '81.5', waist: '90', flanks: '93' }
  ]);
  assert.equal(d1.kind, 'warn');
  assert.match(d1.text, /Meseta Metabólica|Rebote/i);
  assert.match(d1.text, /−150 kcal/);

  // -0.9 kg en 2 días => línea de base, NO subida de calorías
  const d2 = FDZ.diagnoseBiometrics([
    { date: '2026-11-20', weight: '80.6' },
    { date: '2026-11-18', weight: '81.5' }
  ]);
  assert.equal(d2.kind, 'info');
  assert.match(d2.text, /línea de base/i);

  // -0.4 kg pero cintura +2 cm y flanks vacío => NO Punto Dulce
  const d3 = FDZ.diagnoseBiometrics([
    { date: '2026-11-28', weight: '81.1', waist: '92' },
    { date: '2026-11-14', weight: '81.5', waist: '90' }
  ]);
  assert.doesNotMatch(d3.text, /Punto Dulce/i);

  // -0.8 kg en 14 días (-0.4 kg/sem) y cintura -1 cm => Punto Dulce
  const d4 = FDZ.diagnoseBiometrics([
    { date: '2026-11-28', weight: '80.7', waist: '89', flanks: '92' },
    { date: '2026-11-14', weight: '81.5', waist: '90', flanks: '93' }
  ]);
  assert.equal(d4.kind, 'ok');
  assert.match(d4.text, /Punto Dulce/i);
}

// 7. rebalanceAdvice() (P0)
{
  // Día B con +20g C en almuerzo => NO debe decir recortar en merienda pre-entreno
  const r1 = FDZ.rebalanceAdvice('B', {
    meals: { breakfast: true, lunch: true },
    custom: { lunch: { p: 45, c: 65, g: 22, kcal: 638 } }
  });
  assert.equal(r1.show, true);
  assert.match(r1.tips.join(' '), /NO recortes la Merienda Pre-Entreno/);

  // Día C con -20g C en desayuno => NO debe mencionar 19:15
  const r2 = FDZ.rebalanceAdvice('C', {
    meals: { breakfast: true },
    custom: { breakfast: { p: 45, c: 15, g: 22, kcal: 438 } }
  });
  assert.doesNotMatch(r2.tips.join(' '), /19:15/);

  // +45g grasas extra => debe dar consejo de grasas
  const r3 = FDZ.rebalanceAdvice('A', {
    meals: { breakfast: true, lunch: true },
    custom: { lunch: { p: 45, c: 45, g: 67, kcal: 963 } }
  });
  assert.equal(r3.show, true);
  assert.match(r3.tips.join(' '), /aceite de oliva, palta o yemas/i);

  // Día B con solo 3A hecho => mantiene 3B pendiente
  const r4 = FDZ.rebalanceAdvice('B', {
    meals: { breakfast: true, lunch: true, snack: true, snackSolid: true, snackTrigger: false },
    custom: {}
  });
  assert.equal(r4.triggerPending, true);
}

// 8. Invariantes biomecánicas y UI (P0)
assert.doesNotMatch(JSON.stringify(FDZ.swaps['M:C1']), /Estocada Atrás/i);
assert.doesNotMatch(JSON.stringify(FDZ.swaps['V:A1']), /Buenos Días/i);
assert.doesNotMatch(FDZ.cues['PNF:5'].join(' '), /antepié elevado/i);
assert.match(FDZ.cues['PNF:5'].join(' '), /suelo plano/i);

assert.equal(FDZ.workout.L.core[0][7], '30s (→ A2)');
assert.equal(FDZ.workout.L.core[1][7], '90s (tras A2)');
assert.equal(FDZ.workout.M.core[1][7], '90s (tras A2)');
assert.ok(FDZ.noAutoRest.includes('L:B2') && FDZ.noAutoRest.includes('V:D1'));

assert.match(gymHtml, /Pogo Hops suaves en metatarso',\s*s:\s*20/);
assert.match(gymHtml, /calc\(125px \+ env\(safe-area-inset-bottom\)\)/);
assert.equal((nutHtml.match(/b\.id === 'backup'|\('#backup'\)\.onclick/g) || []).length, 1);

// visualCard sin medio plato de verduras en desayuno/merienda
const visMatch = nutHtml.match(/function visualCard\(id\)\s*\{[\s\S]*?\n\s{4}\}/);
assert.ok(visMatch);
const visFn = new Function('state', `${visMatch[0]}; return { bf: visualCard('breakfast'), sn: visualCard('snack') };`);
const visRes = visFn({ day: 'A' });
assert.doesNotMatch(visRes.bf, /verduras|vegetales/i);
assert.doesNotMatch(visRes.sn, /½ plato/i);

// Tope agua 15 y legumbres 70-80g
assert.match(nutHtml, /70–80 g legumbres crudas/);
assert.match(nutHtml, /const maxCups = b\.dataset\.habit === 'mate' \? 4 : 15/);
assert.match(gymHtml, /Math\.min\(15,/);

// index.html & sw.js
assert.doesNotMatch(idxHtml, /`fdz:`/);
assert.match(idxHtml, /<code>fdz:<\/code>/);
assert.match(swCode, /const CACHE = 'fdz-v9'/);
assert.match(swCode, /r && r\.ok && r\.type === 'basic'/);

console.log('ALL SMOKE TESTS PASSED (v1.0 ready)');
