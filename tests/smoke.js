'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');

const sharedCode = read('fdz-shared.js');
const idxHtml = read('index.html');
const gymHtml = read('app_gym_tracker.html');
const nutHtml = read('app_nutricion_guia.html');
const swCode = read('sw.js');

function extractInlineScript(html) {
  const matches = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)];
  return matches.map(m => m[1]).filter(s => s.trim().length > 0).join('\n');
}

// 1. Sintaxis y legibilidad (<= 400 chars por línea en JS)
for (const [name, code] of [
  ['fdz-shared.js', sharedCode],
  ['sw.js', swCode],
  ['index.html inline', extractInlineScript(idxHtml)]
]) {
  new vm.Script(code, { filename: name });
  const longLines = code.split(/\r?\n/).filter(l => l.length > 400);
  assert.equal(
    longLines.length,
    0,
    `${name} tiene líneas >400 chars (${longLines.map(l => l.length).join(', ')})`
  );
}

// 2. Sandbox y entorno DOM simulado
const store = {};
const makeEl = () => {
  const obj = {
    innerHTML: '',
    textContent: '',
    value: '',
    checked: false,
    hidden: false,
    className: '',
    dataset: {},
    style: {},
    classList: { toggle() {}, add() {}, remove() {} },
    addEventListener() {},
    querySelectorAll: () => [],
    querySelector: () => null,
    remove() {}
  };
  return obj;
};

const domCache = {};
const sandbox = {
  window: {},
  document: {
    querySelector: s => domCache[s] || (domCache[s] = makeEl()),
    querySelectorAll: () => [],
    addEventListener() {},
    createElement: makeEl,
    body: makeEl(),
    visibilityState: 'visible'
  },
  localStorage: {
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; },
    get length() { return Object.keys(store).length; },
    key: i => Object.keys(store)[i]
  },
  navigator: {},
  location: { hash: '', replace() {}, reload() {} },
  scrollTo() {},
  confirm: () => true,
  alert() {},
  Date, Math, Number, String, Object, Array, JSON, RegExp, URL, Blob, console,
  setTimeout, clearTimeout, setInterval, clearInterval
};
sandbox.window = sandbox;
vm.runInNewContext(sharedCode, sandbox);
const FDZ = sandbox.FDZ;

const resetStore = () => {
  Object.keys(store).forEach(k => { delete store[k]; });
};

// 3. Invariantes de limpieza v2.0 (sin iframes, sin acordeones anidados, sin código muerto)
assert.doesNotMatch(idxHtml, /<iframe/i);
assert.doesNotMatch(idxHtml + sharedCode, /Pogo Hops|World's Greatest Stretch|Modo 60|Modo 85|shared:gymMode|EMOM|AMRAP|Estocada Atrás|Buenos Días|parseCustomMeal|discBreakdown/i);
assert.doesNotMatch(
  idxHtml,
  /<details\b[^>]*>(?:(?!<\/details>)[\s\S])*?<details\b/i,
  'No debe haber acordeones anidados'
);
assert.match(gymHtml, /location\.replace\('\.\/index\.html#entreno'\)/);
assert.match(nutHtml, /location\.replace\('\.\/index\.html#hoy'\)/);
assert.match(swCode, /const CACHE = 'fdz-v10'/);
assert.match(swCode, /r && r\.ok && r\.type === 'basic'/);
assert.match(swCode, /ignoreSearch: true/);

// 4. Invariantes de rutina y tipos estrictos
assert.equal(FDZ.workout.L.core.length, 7);
assert.equal(FDZ.workout.M.core.length, 7);
assert.equal(FDZ.workout.V.core.length, 7);
assert.equal(FDZ.workout.V.optionalArms.length, 2);

// M:A1 titular = Dominadas (bodyweight_reps), Swap 1 = Jalón (weighted_reps)
const mA1 = FDZ.workout.M.core[0];
assert.equal(mA1.name, 'Dominadas Pronas/Neutras');
assert.equal(mA1.type, 'bodyweight_reps');
assert.equal(mA1.swaps[0].name, 'Jalón al Pecho Toma Estrecha');
assert.equal(mA1.swaps[0].type, 'weighted_reps');

// Tipos especiales y workTimer
const lE1 = FDZ.workout.L.core[6];
assert.equal(lE1.type, 'weighted_seconds');
assert.ok(lE1.workTimer && lE1.workTimer.segs.length === 1);

const mA2 = FDZ.workout.M.core[1];
assert.equal(mA2.type, 'isometric_seconds');
assert.ok(mA2.workTimer && mA2.workTimer.segs.length === 3);

const mE1 = FDZ.workout.M.core[6];
assert.equal(mE1.type, 'weighted_seconds');
assert.ok(mE1.workTimer && mE1.workTimer.segs.length === 3);

assert.equal(FDZ.workout.L.core[3].type, 'bodyweight_reps'); // Tibialis
assert.equal(FDZ.workout.V.core.some(x => x.id === 'A2'), false); // V:A2 eliminado
assert.equal(FDZ.workout.L.core[0].restSec, 120);
assert.equal(FDZ.workout.M.core[3].restSec, 90);
assert.equal(FDZ.workout.V.core[0].restSec, 120);
assert.equal(FDZ.warm.length, 3);
assert.equal(FDZ.preClassActivation.totalSec, 240);
assert.match(FDZ.pnf[5][2], /suelo plano/i);

// 5. progressionAdvice y suggestedWeight sobre los 4 tipos
{
  resetStore();
  const lA1 = FDZ.workout.L.core[0]; // 3 x 6-8 weighted_reps
  FDZ.set('gym:L:1:A1:1:kg', '80'); FDZ.set('gym:L:1:A1:1:r', '1');
  FDZ.set('gym:L:1:A1:2:kg', '80'); FDZ.set('gym:L:1:A1:2:r', '5');
  FDZ.set('gym:L:1:A1:3:kg', '80'); FDZ.set('gym:L:1:A1:3:r', '4');
  assert.equal(FDZ.suggestedWeight('L', 'A1', 0, lA1, 2), 80);

  FDZ.set('gym:L:1:A1:1:r', '8');
  FDZ.set('gym:L:1:A1:2:r', '8');
  FDZ.set('gym:L:1:A1:3:r', '8');
  assert.equal(FDZ.suggestedWeight('L', 'A1', 0, lA1, 2), 82.5);

  // V:A1 (sets: 4, minSets: 3, 8-10) con 10/10/10/6 NO sube
  const vA1 = FDZ.workout.V.core[0];
  for (let i = 1; i <= 4; i++) {
    FDZ.set(`gym:V:1:A1:${i}:kg`, '70');
    FDZ.set(`gym:V:1:A1:${i}:r`, i === 4 ? '6' : '10');
  }
  assert.equal(FDZ.suggestedWeight('V', 'A1', 0, vA1, 2), 70);
  assert.doesNotMatch(FDZ.progressionAdvice('V', 'A1', vA1, 1), /cumplido hoy/i);

  // Dominadas BW 8/8/8/8
  for (let i = 1; i <= 4; i++) FDZ.set(`gym:M:1:A1:${i}:r`, '8');
  assert.match(FDZ.progressionAdvice('M', 'A1', mA1, 1), /Tope cumplido hoy/i);
  assert.match(FDZ.progressionAdvice('M', 'A1', mA1, 2), /Rango completado/i);

  // Copenhagen isometric_seconds 25/25/25
  for (let i = 1; i <= 3; i++) FDZ.set(`gym:M:1:A2:${i}:r`, '25');
  assert.match(FDZ.progressionAdvice('M', 'A2', mA2, 1), /Objetivo cumplido hoy/i);

  // Farmer's Walk weighted_seconds 28 x 40/40/40 => sugiere 30
  for (let i = 1; i <= 3; i++) {
    FDZ.set(`gym:L:1:E1:${i}:kg`, '28');
    FDZ.set(`gym:L:1:E1:${i}:r`, '40');
  }
  assert.equal(FDZ.suggestedWeight('L', 'E1', 0, lE1, 2), 30);
}

// 6. Timer (controles, audio triangle 0.75, vibración, flash)
{
  assert.equal(typeof FDZ.timer.adjust, 'function');
  assert.equal(typeof FDZ.timer.pause, 'function');
  assert.equal(typeof FDZ.timer.resume, 'function');
  assert.equal(typeof FDZ.timer.skip, 'function');
  assert.match(sharedCode, /gain = 0\.75, wave = 'triangle'/);
  assert.match(sharedCode, /\[400, 120, 400, 120, 700\]/);
  assert.match(sharedCode, /visibilitychange/);
  assert.match(idxHtml, /id="timerFlash"/);
  assert.match(idxHtml, /id="timerSheet"/);

  FDZ.timer.run([{ l: 'Test', s: 60, c: 'r' }], { next: 'S2' });
  const st0 = FDZ.timer.getState();
  assert.equal(st0.running, true);
  assert.equal(st0.next, 'S2');
  FDZ.timer.adjust(15);
  assert.ok(FDZ.timer.getState().left >= 73);
  FDZ.timer.pause();
  assert.equal(FDZ.timer.getState().paused, true);
  FDZ.timer.resume();
  assert.equal(FDZ.timer.getState().paused, false);
  FDZ.timer.stop();
  assert.equal(FDZ.timer.getState(), null);
}

// 7. Nutrición: Semáforo, legumbres y Progreso biométrico
{
  assert.equal(FDZ.semaphoreStatus({ checklist: { protein: true, carbs: true, fluids: true, activity: true } }).color, 'green');
  assert.equal(FDZ.semaphoreStatus({ checklist: { protein: true, carbs: true, fluids: true } }).color, 'yellow');
  assert.equal(FDZ.semaphoreStatus({ checklist: { protein: true, carbs: true } }).color, 'red');
  assert.match(JSON.stringify(FDZ.equivalences), /70–80 g legumbres crudas/);

  const d1 = FDZ.diagnoseBiometrics([
    { date: '2026-11-28', weight: '83.0', waist: '92', flanks: '95' },
    { date: '2026-11-14', weight: '81.5', waist: '90', flanks: '93' }
  ]);
  assert.equal(d1.kind, 'warn');
  assert.match(d1.text, /Meseta|Rebote/i);

  const d2 = FDZ.diagnoseBiometrics([
    { date: '2026-11-20', weight: '80.6' },
    { date: '2026-11-18', weight: '81.5' }
  ]);
  assert.equal(d2.kind, 'info');

  const d3 = FDZ.diagnoseBiometrics([
    { date: '2026-11-28', weight: '80.7', waist: '89', flanks: '92' },
    { date: '2026-11-14', weight: '81.5', waist: '90', flanks: '93' }
  ]);
  assert.equal(d3.kind, 'ok');
}

// 8. Render DOM completo de todas las vistas y modales de index.html
{
  resetStore();
  vm.runInNewContext(extractInlineScript(idxHtml), sandbox);

  for (const gd of ['L', 'M', 'V', 'P']) {
    vm.runInNewContext(`state.nav='entreno'; state.gymDay='${gd}'; render();`, sandbox);
    assert.ok(domCache['#main'].innerHTML.length > 200, `Render vacío en Entreno ${gd}`);
    assert.doesNotMatch(
      domCache['#main'].innerHTML,
      /<details\b[^>]*>(?:(?!<\/details>)[\s\S])*?<details\b/i,
      `Acordeón anidado en Entreno ${gd}`
    );
  }
  for (const nd of ['A', 'B', 'C']) {
    for (const mt of ['breakfast', 'lunch', 'snack', 'dinner']) {
      vm.runInNewContext(`state.nav='hoy'; state.nutDay='${nd}'; state.mealTab='${mt}'; render();`, sandbox);
      assert.ok(domCache['#main'].innerHTML.length > 200, `Render vacío en Hoy ${nd}/${mt}`);
    }
  }
  vm.runInNewContext(`state.nav='progreso'; render(); openExerciseInfo('L','A1');`, sandbox);
  assert.ok(domCache['#main'].innerHTML.includes('Registro Semanal'));
  assert.ok(domCache['#infoBody'].innerHTML.includes('Tempo'));
  vm.runInNewContext(`openPnfInfo(0);`, sandbox);
  assert.ok(domCache['#infoBody'].innerHTML.includes('Setup'));
  vm.runInNewContext(`openSettings();`, sandbox);
  assert.ok(domCache['#settingsBody'].innerHTML.includes('Contingencias'));
}

console.log('ALL SMOKE TESTS PASSED (v2.0)');
