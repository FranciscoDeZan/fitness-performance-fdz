/* FDZ shared application layer: no dependencies, safe for GitHub Pages/offline. */
(function () {
  'use strict';

  const NS = 'fdz:';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  const get = (k, f = null) => {
    try {
      const v = localStorage.getItem(NS + k);
      return v === null ? f : JSON.parse(v);
    } catch {
      return localStorage.getItem(NS + k) || f;
    }
  };

  const set = (k, v) => {
    localStorage.setItem(NS + k, typeof v === 'string' ? v : JSON.stringify(v));
  };

  const del = k => localStorage.removeItem(NS + k);

  const today = () => {
    const d = new Date();
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  };

  const daysAgo = n => {
    const d = new Date();
    d.setDate(d.getDate() - n);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  };

  const dayCode = () => {
    const d = new Date().getDay();
    if (d === 0 || d === 6) return 'C';
    if (d === 2 || d === 4) return 'B';
    return String(get('shared:gymMode', '60')) === '85' ? 'Ap' : 'A';
  };

  const escapeHtml = s =>
    String(s ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[c]));

  const weeks = Array.from({ length: 8 }, (_, i) => i + 1);

  const tempoText = t => {
    const p = String(t).split('-');
    const phase = v => (v === 'X' ? 'X = máxima velocidad controlada' : `${v} seg`);
    if (p.length !== 4) return t;
    return [
      `<b>Tempo ${escapeHtml(t)}</b>`,
      `① Excéntrica: ${phase(p[0])}`,
      `② Pausa abajo/estiramiento: ${phase(p[1])}`,
      `③ Concéntrica: ${phase(p[2])}`,
      `④ Pausa arriba: ${phase(p[3])}`
    ].join('<br>');
  };

  const parseSets = s => {
    const m = String(s).match(/(\d+)(?:[–-](\d+))?\s*x/i);
    return m ? Number(m[2] || m[1]) : 1;
  };

  const parseRepsRange = (setsSpec, usingBW) => {
    const base = String(setsSpec).match(/(\d+)(?:[–-](\d+))?\s*x\s*(\d+)(?:[–-](\d+))?/i);
    const minSets = Number(base?.[1] || 1);
    const maxSets = parseSets(setsSpec);
    let minReps = Number(base?.[3] || 1);
    let maxReps = Number(base?.[4] || base?.[3] || 1);
    if (!usingBW) {
      const alt = String(setsSpec).match(/\bo\s*(\d+)(?:[–-](\d+))?/i);
      if (alt) {
        minReps = Number(alt[1]);
        maxReps = Number(alt[2] || alt[1]);
      }
    }
    return { minSets, maxSets, minReps, maxReps };
  };

  const extractFirstKg = text => {
    const m = String(text || '').match(/(\d+(?:[.,]\d+)?)\s*(?:[–-]\s*\d+(?:[.,]\d+)?)?\s*kg/i);
    if (m) return Number(m[1].replace(',', '.'));
    const fallback = String(text || '').match(/(\d+(?:[.,]\d+)?)/);
    return fallback ? Number(fallback[1].replace(',', '.')) : 0;
  };

  const progressionAdvice = (day, exId, setsSpec, loadSpec, rirSpec = '', week = Number(get('gym:week', 1))) => {
    if (!rirSpec || /^[—\-–\s]+$/.test(String(rirSpec).trim())) {
      return '🧘 Descanso activo / movilidad: mantener fluidez y control sin buscar sobrecarga de peso.';
    }

    const maxSets = parseSets(setsSpec);
    const prevWeek = Math.max(0, week - 1);
    const canBeBW = /peso corporal/i.test(loadSpec);
    const isPureBW = canBeBW && !/\d+\s*kg/i.test(loadSpec);
    const rir = String(rirSpec || loadSpec).match(/RIR\s*[\d–-]+/i)?.[0] || 'RIR indicado';

    const readRows = w =>
      Array.from({ length: maxSets }, (_, i) => ({
        kg: Number(get(`gym:${day}:${w}:${exId}:${i + 1}:kg`, 0)),
        reps: Number(get(`gym:${day}:${w}:${exId}:${i + 1}:r`, 0))
      }));

    const rawToday = readRows(week);
    const rawPrev = prevWeek > 0 ? readRows(prevWeek) : [];

    const todayUsingBW = isPureBW || (canBeBW && rawToday.some(x => x.reps > 0) && rawToday.every(x => x.kg === 0));
    const prevUsingBW = isPureBW || (canBeBW && rawPrev.some(x => x.reps > 0) && rawPrev.every(x => x.kg === 0));

    const todayRange = parseRepsRange(setsSpec, todayUsingBW);
    const prevRange = parseRepsRange(setsSpec, prevUsingBW);

    const validToday = rawToday.filter(x => x.reps > 0 && (todayUsingBW || x.kg > 0));
    const todayKg = validToday.find(x => x.kg > 0)?.kg || 0;

    if (validToday.length >= todayRange.minSets && validToday.every(x => x.reps >= todayRange.maxReps)) {
      return todayUsingBW
        ? '✅ ¡Objetivo superado hoy! En la próxima sesión sumá 1–2 reps/seg o progresá la palanca.'
        : `✅ ¡Objetivo superado hoy! La próxima semana subí a ${todayKg + 2.5} kg manteniendo ${rir}.`;
    }

    const activePrev = rawPrev.filter(x => x.kg > 0 || x.reps > 0);
    if (!activePrev.length) {
      return `📌 Misión hoy: Calibrar carga base respetando tempo y ${rir}.`;
    }

    const validPrev = rawPrev.filter(x => x.reps > 0 && (prevUsingBW || x.kg > 0));
    const lastKg = validPrev.find(x => x.kg > 0)?.kg || 0;
    const repsList = activePrev.map(x => x.reps || '—').join('/');

    if (validPrev.length >= prevRange.minSets && validPrev.every(x => x.reps >= prevRange.maxReps)) {
      return prevUsingBW
        ? `🔥 ¡Rango completado en S${prevWeek}! Hoy sumá 1–2 reps/seg por serie o usá una variante más exigente.`
        : `🔥 ¡Toca subir carga hoy! Completaste el tope en S${prevWeek}. Subí a ${lastKg + 2.5} kg (+2,5 kg o +1 placa) y buscá ${prevRange.minReps} reps @ ${rir}.`;
    }

    const loadLabel = lastKg > 0 ? `${lastKg} kg` : (prevUsingBW ? 'peso corporal' : loadSpec);
    return `🎯 Misión hoy: Mantener ${loadLabel} y superar tus marcas de S${prevWeek} (${repsList}) hasta llegar a ${prevRange.maxReps} en todas.`;
  };

  const suggestedWeight = (day, exId, setsSpec, loadSpec, week = Number(get('gym:week', 1))) => {
    const canBeBW = /peso corporal/i.test(loadSpec);
    const isPureBW = canBeBW && !/\d+\s*kg/i.test(loadSpec);
    if (isPureBW) return 0;

    const prevWeek = Math.max(0, week - 1);
    const swapCurr = Number(get(`gym:${day}:${week}:${exId}:swap`, 0));
    const swapPrev = prevWeek > 0 ? Number(get(`gym:${day}:${prevWeek}:${exId}:swap`, 0)) : 0;

    if (prevWeek < 1 || swapCurr !== swapPrev) {
      return extractFirstKg(loadSpec);
    }

    const maxSets = parseSets(setsSpec);
    const rawPrev = Array.from({ length: maxSets }, (_, i) => ({
      kg: Number(get(`gym:${day}:${prevWeek}:${exId}:${i + 1}:kg`, 0)),
      reps: Number(get(`gym:${day}:${prevWeek}:${exId}:${i + 1}:r`, 0))
    }));
    const validPrev = rawPrev.filter(x => x.kg > 0 && x.reps > 0);
    if (!validPrev.length) {
      return extractFirstKg(loadSpec);
    }

    const range = parseRepsRange(setsSpec, false);
    const lastKg = validPrev[0].kg;
    const shouldRaise = validPrev.length >= range.minSets && validPrev.every(x => x.reps >= range.maxReps);
    return shouldRaise ? lastKg + 2.5 : lastKg;
  };

  const noAutoRest = ['L:B2', 'V:A2', 'V:B2', 'L:E1', 'M:E1', 'V:D1', 'V:E1'];

  const swaps = {
    'L:A1': [
      ['Press Plano con Mancuernas', '28–30 kg/mano, 3 x 8–10'],
      ['Push-ups Lastrados', 'disco en espalda, 3 x 8–10']
    ],
    'L:B1': [
      ['Belt Squat / Sentadilla al Cajón', 'a 90° sin rebote, 3 x 8–10'],
      ['Hack Squat controlada', 'hasta 90° sin rebote, 3 x 8–10']
    ],
    'L:C1': [
      ['Remo en Polea Baja Neutro', '70–75 kg, 3 x 8–10'],
      ['Remo Unilateral Mancuerna', '30–32 kg, 3 x 10/lado']
    ],
    'L:D1': [
      ['Puente de Glúteo', 'barra o máquina, 3 x 8–10, pausa 2s'],
      ['Back Extension 45° Énfasis Glúteo', 'pausa 2s arriba, 3 x 10–12']
    ],
    'M:A1': [
      ['Jalón Neutro/Triángulo', '60–65 kg, 4 x 8–10'],
      ['Dominadas Asistidas con Banda', '4 x 6–8']
    ],
    'M:B1': [
      ['Landmine Press Unilateral', 'barra + 15–20 kg, 3 x 8–10/lado'],
      ['Press Inclinado Alto 60° con Mancuernas', 'agarre neutro/semipronado, 20–22 kg/mano, 3 x 8–10']
    ],
    'M:C1': [
      ['Empuje de Trineo (Sled Push) o Split Squat Isométrico corto', 'sin bajada excéntrica profunda, 3 x 20–25s o 15–20m'],
      ['Prensa Unilateral Explosiva', 'sin bajar de 90°, 3 x 8/pierna']
    ],
    'V:A1': [
      ['RDL con Mancuernas', '28–32 kg/mano, 3–4 x 8–10'],
      ['Extensión de Cadera 45°', 'carga en isquios, 3 x 10–12']
    ],
    'V:B1': [
      ['Zancada Fija Profunda', '12–14 kg/mano, 3 x 8–10/pierna'],
      ['Prensa Unilateral Profunda', '3 x 10/pierna']
    ],
    'V:C1': [
      ['Press Inclinado Barra/Multipower', '30°, 60–65 kg, 3 x 8–10']
    ]
  };

  const cue = (setup, execution, shield) => [
    `Setup: ${setup}`,
    `Ejecución: ${execution}`,
    `Blindaje: ${shield}`
  ];

  const cues = {
    default: cue(
      'alineá pies, columna neutra y escápulas estables.',
      'respetá el tempo y exhalá al superar el punto difícil.',
      'no rebotes ni compenses con hombros, lumbar o rodillas.'
    ),
    'L:A1': cue(
      'escápulas retraídas, pies firmes y barra sobre la línea media del pecho.',
      'bajá con control, pausá y empujá mientras exhalás.',
      'no abras codos ni pierdas el arco lumbar.'
    ),
    'L:A2': cue(
      'polea a la altura del esternón, costillas abajo y paso lateral estable.',
      'extendé brazos, resistí la rotación y desplazate sin inclinarte.',
      'no gires pelvis ni eleves hombros.'
    ),
    'L:B1': cue(
      'pies simétricos en la plataforma y pelvis completamente apoyada.',
      'descendé hasta 90° y empujá desde todo el pie.',
      'no despegues talones ni colapses rodillas.'
    ),
    'L:B2': cue(
      'espalda contra pared y talones ligeramente adelantados.',
      'elevá puntas, pausá arriba y bajá controlado.',
      'no rebotes ni gires los pies.'
    ),
    'L:C1': cue(
      'bisagra de cadera, torso 45° y barra cerca de las tibias.',
      'tironeá hacia el ombligo y exhalá arriba.',
      'no redondees lumbares ni encogás hombros.'
    ),
    'L:D1': cue(
      'escápulas apoyadas, pies firmes y mentón levemente recogido.',
      'extendé cadera y sostené dos segundos arriba.',
      'no hiperextiendas lumbar ni abras rodillas.'
    ),
    'L:E1': cue(
      'mancuernas al costado, codos quietos y muñecas neutras.',
      'flexioná codos sin balancear y bajá lento.',
      'no adelantes hombros ni uses impulso.'
    ),
    'L:E2': cue(
      'codos junto al torso y polea alineada con manos.',
      'extendé codos y regresá con control.',
      'no abras codos ni arquees la espalda.'
    ),
    'M:A1': cue(
      'agarre neutro/prono, escápulas activas y abdomen firme.',
      'deprimí escápulas, llevá pecho a la barra y descendé controlado.',
      'no balancees ni tires con cuello.'
    ),
    'M:A2': cue(
      'costado apoyado, aductor activo y hombro apilado.',
      'mantené línea cabeza-cadera-pies y respiración nasal.',
      'no hundas cintura ni cargues el hombro.'
    ),
    'M:B1': cue(
      'mancuernas en plano escapular, muñecas sobre codos.',
      'empujá vertical/diagonal mientras exhalás.',
      'no fuerces rango ni arquees lumbar.'
    ),
    'M:C1': cue(
      'pie completo sobre cajón y rodilla alineada con segundo dedo.',
      'empujá con la pierna elevada y aterrizá suave en pogos.',
      'no impulses con la pierna de abajo ni colapses rodilla.'
    ),
    'M:D1': cue(
      'cuerda a la frente, pecho abierto y escápulas bajas.',
      'tironeá, rotá externamente y terminá en Y.',
      'no eleves hombros ni hiperextiendas muñecas.'
    ),
    'M:D2': cue(
      'postura atlética, polea diagonal y pie de pivote libre.',
      'rotá desde cadera y tronco con velocidad controlada.',
      'no gires solo lumbar ni bloquees rodilla.'
    ),
    'M:E1': cue(
      'agarre neutro, codos cerca y hombros relajados.',
      'flexioná manteniendo pulgar arriba y bajá lento.',
      'no balancees torso ni gires muñeca.'
    ),
    'M:E2': cue(
      'soga detrás de la cabeza, codos apuntando al frente.',
      'extendé sin mover hombros y regresá lento.',
      'no abras codos ni arquees lumbar.'
    ),
    'V:A1': cue(
      'barra cerca, cadera atrás y columna larga.',
      'bajá al estiramiento, sostené aire y extendé cadera.',
      'no redondees lumbar ni busques profundidad sin tensión.'
    ),
    'V:A2': cue(
      'pelvis neutra, costillas abajo y pierna libre extendida.',
      'elevá desde psoas sin mover columna.',
      'no arquees lumbar ni compenses con flexores.'
    ),
    'V:B1': cue(
      'pie delantero completo, torso levemente inclinado y pelvis estable.',
      'descendé profundo y subí empujando el suelo.',
      'no colapses rodilla ni rebotes abajo.'
    ),
    'V:B2': cue(
      'mancuernas al costado y hombros lejos de orejas.',
      'elevá brazos hasta línea de hombros y bajá controlado.',
      'no balancees ni eleves trapecios.'
    ),
    'V:C1': cue(
      'banco a 30°, escápulas apoyadas y pies firmes.',
      'bajá profundo y empujá arriba con control.',
      'no cierres hombros ni rebotes.'
    ),
    'V:C2': cue(
      'agarre neutro/estrecho y pecho alto.',
      'tironeá al pecho manteniendo pausa escapular.',
      'no extiendas lumbar ni tires con bíceps únicamente.'
    ),
    'V:D1': cue(
      'pelvis pegada al banco y rodillas alineadas.',
      'flexioná y regresá lento al estiramiento.',
      'no levantes cadera ni golpees el tope.'
    ),
    'V:D2': cue(
      'metatarsos en plataforma y rodillas desbloqueadas.',
      'subí, pausá y descendé al máximo rango.',
      'no rebotes ni gires tobillos.'
    ),
    'V:E1': cue(
      'banco inclinado, brazos colgando y escápulas abajo.',
      'flexioná sin adelantar codos y bajá lento.',
      'no hiperextiendas hombros.'
    ),
    'V:E2': cue(
      'codos fijos junto al cuerpo y polea alta.',
      'extendé completamente sin perder postura.',
      'no balancees ni abras codos.'
    ),
    'V:E3': cue(
      'rodilla alineada con pie y rodillo sobre tibia.',
      'extendé hasta casi bloquear y bajá lento.',
      'no despegues cadera ni golpees rodilla.'
    ),
    'PNF:0': cue(
      'rodilla trasera acolchada, pelvis en retroversión y torso erguido.',
      'contraé cinco segundos, relajá y avanzá rango sin rebote.',
      'no arquees lumbar ni fuerces rodilla.'
    ),
    'PNF:1': cue(
      'rodillas abiertas, pies detrás y columna larga.',
      'contraé aductores cinco segundos, relajá y profundizá.',
      'no colapses lumbar ni fuerces cadera.'
    ),
    'PNF:2': cue(
      'pierna extendida, talón activo y espalda larga.',
      'contraé talón, relajá y acercá torso gradualmente.',
      'no redondees lumbar ni rebotes.'
    ),
    'PNF:3': cue(
      'pelvis estable en 90/90 y pecho hacia la tibia.',
      'respirá lento mientras ganás rango posterior.',
      'no levantes glúteo ni tuerzas rodilla.'
    ),
    'PNF:4': cue(
      'apoyo estable, cadera neutra y pierna en rango final.',
      'contraé elevando diez segundos y relajá otros diez.',
      'no compenses con lumbar ni gires pelvis.'
    ),
    'PNF:5': cue(
      'estocada profunda en suelo plano, talón apoyado y carga sobre la rodilla adelantada.',
      'avanzá la rodilla por delante de la punta del pie sin despegar el talón y sostené 45s.',
      'no despegues el talón ni colapses el arco del pie.'
    )
  };

  const discBreakdown = (total, bar = 20) => {
    const side = bar === 0 ? Number(total) / 2 : (Number(total) - bar) / 2;
    const denoms = [20, 15, 10, 5, 2.5, 1.25];
    const parts = [];
    let left = Math.max(0, side);
    denoms.forEach(d => {
      const n = Math.floor((left + 1e-6) / d);
      if (n) {
        parts.push(`${n}×${d} kg`);
        left = Math.round((left - n * d) * 100) / 100;
      }
    });
    if (bar === 0) {
      return `${total} kg en máquina/prensa (${side} kg por lado): ${parts.join(' + ') || 'sin discos'} por lado${left ? ` (sobran ${left} kg)` : ''}`;
    }
    return `${total} kg con barra ${bar} kg: ${parts.join(' + ') || 'sin discos'} por lado${left ? ` (sobran ${left} kg)` : ''}`;
  };

  const foodData = {
    huevo: { unit: [6.3, 0.4, 5, 78], g100: [12.6, 0.8, 10, 156] },
    clara: { unit: [3.6, 0.2, 0, 17], g100: [11, 0.7, 0, 52] },
    tostada: { unit: [3, 14, 1, 80], g100: [10, 48, 3.5, 265] },
    pan: { unit: [3, 14, 1, 80], g100: [9, 49, 3, 260] },
    'pan árabe': { unit: [6, 33, 1, 170], g100: [9, 55, 1.5, 275] },
    'pan francés': { unit: [5, 30, 1, 150], g100: [9, 55, 1.5, 275] },
    avena: { unit: [6.5, 30, 3.5, 190], g100: [13, 60, 7, 380] },
    'queso magro': { unit: [7.5, 1, 3, 62], g100: [25, 3, 10, 205] },
    'queso untable': { unit: [3, 2, 2, 38], g100: [10, 7, 7, 125] },
    queso: { unit: [7, 1, 8, 105], g100: [24, 2, 27, 345] },
    jamón: { unit: [6, 0.5, 1.5, 40], g100: [20, 1.5, 5, 135] },
    leche: { unit: [7, 10, 3, 95], g100: [3.5, 5, 1.5, 48] },
    cortado: { unit: [2.5, 4, 1.5, 40], g100: [2.5, 4, 1.5, 40] },
    cafe_leche: { unit: [5, 7, 2.5, 70], g100: [3, 4.5, 1.5, 45] },
    yogur: { unit: [8, 10, 2, 90], g100: [4.2, 5, 1, 46] },
    whey: { unit: [24, 3, 2, 125], g100: [78, 9, 6, 400] },
    banana: { unit: [1.3, 25, 0.3, 105], g100: [1.1, 22, 0.3, 90] },
    manzana: { unit: [0.5, 20, 0.2, 80], g100: [0.3, 14, 0.2, 55] },
    naranja: { unit: [1, 15, 0.2, 65], g100: [0.8, 12, 0.2, 50] },
    mandarina: { unit: [0.8, 12, 0.2, 50], g100: [0.8, 12, 0.2, 50] },
    kiwi: { unit: [1, 13, 0.4, 58], g100: [1.1, 15, 0.5, 61] },
    fruta: { unit: [1, 18, 0.2, 75], g100: [0.8, 14, 0.2, 60] },
    palta: { unit: [3, 12, 20, 230], g100: [2, 9, 15, 175] },
    aceite: { unit: [0, 0, 10, 90], g100: [0, 0, 100, 900] },
    maní: { unit: [7, 5, 14, 170], g100: [24, 16, 49, 570] },
    'frutos secos': { unit: [5, 6, 15, 175], g100: [17, 20, 50, 585] },
    pasta_mani: { unit: [4, 3, 8, 95], g100: [25, 20, 50, 588] },
    medialuna: { unit: [3, 18, 8, 155], g100: [7, 42, 18, 360] },
    factura: { unit: [3.5, 24, 9, 190], g100: [7, 45, 17, 365] },
    tostado: { unit: [16, 32, 12, 300], g100: [13, 26, 10, 245] },
    empanada: { unit: [10, 22, 11, 225], g100: [10, 22, 11, 225] },
    pizza: { unit: [11, 30, 10, 255], g100: [11, 30, 10, 255] },
    hamburguesa: { unit: [24, 30, 18, 380], g100: [14, 18, 10.5, 225] },
    'papas fritas': { unit: [4, 42, 17, 335], g100: [3.5, 38, 15, 305] },
    sushi: { unit: [1.8, 6.5, 0.8, 42], g100: [6, 22, 2.5, 140] },
    milanesa: { unit: [28, 18, 14, 310], g100: [19, 12, 9, 205] },
    pollo: { unit: [42, 0, 4, 210], g100: [23, 0, 2, 115] },
    pechuga: { unit: [42, 0, 4, 210], g100: [23, 0, 2, 115] },
    carne: { unit: [42, 0, 10, 260], g100: [21, 0, 5, 130] },
    bife: { unit: [42, 0, 10, 260], g100: [21, 0, 5, 130] },
    vacío: { unit: [42, 0, 18, 330], g100: [21, 0, 9, 165] },
    lomo: { unit: [44, 0, 7, 240], g100: [22, 0, 3.5, 120] },
    cuadril: { unit: [42, 0, 8, 245], g100: [21, 0, 4, 122] },
    atún: { unit: [32, 0, 1.5, 145], g100: [24, 0, 1, 110] },
    salmón: { unit: [40, 0, 22, 360], g100: [20, 0, 11, 180] },
    merluza: { unit: [38, 0, 4, 190], g100: [17, 0, 2, 86] },
    'arroz cocido': { unit: [5, 55, 0.5, 245], g100: [2.7, 28, 0.3, 130] },
    arroz: { unit: [5, 55, 0.5, 245], g100: [7, 78, 0.8, 350] },
    'fideos cocidos': { unit: [9, 52, 1, 255], g100: [5, 30, 0.8, 150] },
    'pasta cocida': { unit: [9, 52, 1, 255], g100: [5, 30, 0.8, 150] },
    fideos: { unit: [9, 52, 1, 255], g100: [12, 70, 1.5, 345] },
    pasta: { unit: [9, 52, 1, 255], g100: [12, 70, 1.5, 345] },
    papa: { unit: [4, 38, 0.2, 170], g100: [2, 17, 0.1, 77] },
    batata: { unit: [3.5, 44, 0.2, 190], g100: [1.6, 20, 0.1, 86] },
    ensalada: { unit: [2, 8, 0.5, 45], g100: [1, 4, 0.2, 22] },
    turrón: { unit: [2, 18, 3, 105], g100: [8, 72, 12, 420] },
    galleta_arroz: { unit: [0.8, 6.5, 0.2, 31], g100: [8, 80, 2, 380] },
    miel: { unit: [0, 17, 0, 68], g100: [0, 82, 0, 330] },
    mermelada: { unit: [0, 13, 0, 52], g100: [0, 52, 0, 210] }
  };

  const parseCustomMeal = text => {
    const norm = s =>
      String(s || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');

    const normalized = norm(text)
      .replace(/1\/2|½/g, '0.5')
      .replace(/\b(medio|media)\b/g, '0.5')
      .replace(/cortado\s*\/\s*cafe\s*c\/leche/g, 'cortado')
      .replace(/cafe\s*(con|c\/)\s*leche/g, 'cafe_leche')
      .replace(/pasta\s*de\s*mani/g, 'pasta_mani')
      .replace(/galletas?\s*de\s*arroz/g, 'galleta_arroz')
      .replace(/queso\s*por\s*salut/g, 'queso magro')
      .replace(/queso\s*cremoso/g, 'queso')
      .replace(/\bpapas?\s*fritas?\b/g, 'papas fritas')
      .replace(/\bfideos?\s*cocidos?\b/g, 'fideos cocidos')
      .replace(/\barroz\s*cocido\b/g, 'arroz cocido')
      .replace(/\bpastas?\s*cocidas?\b/g, 'pasta cocida')
      .replace(/\bpiezas?\s*(?:de\s*)?sushi\b/g, 'sushi')
      .replace(/\bmedialunas\b/g, 'medialuna')
      .replace(/\bmanzanas\b/g, 'manzana')
      .replace(/\bbananas\b/g, 'banana')
      .replace(/\bmandarinas\b/g, 'mandarina')
      .replace(/\bkiwis\b/g, 'kiwi')
      .replace(/\bhuevos\b/g, 'huevo')
      .replace(/\bclaras\b/g, 'clara')
      .replace(/\btostadas\b/g, 'tostada')
      .replace(/\bempanadas\b/g, 'empanada');

    const lookup = Object.keys(foodData)
      .sort((a, b) => b.length - a.length)
      .map(k => [k, norm(k)]);

    const chunks = normalized
      .split(/,|\+|\s+y\s+/)
      .map(s => s.trim())
      .filter(Boolean);

    const total = { p: 0, c: 0, g: 0, kcal: 0, items: [], unmatched: [] };

    chunks.forEach(chunk =>
      chunk.split(/\s+con\s+/).forEach(rawPart => {
        const part = rawPart.trim();
        if (!part) return;

        const match = part.match(/(\d+(?:[.,]\d+)?)\s*(kg|gramos|gr|g|ml|cc)\b/i);
        const qty = match
          ? Number(match[1].replace(',', '.'))
          : Number(part.match(/(\d+(?:[.,]\d+)?)/)?.[1]?.replace(',', '.')) || 1;
        const unit = match?.[2]?.toLowerCase() || '';

        const found = lookup.find(([, nk]) => {
          const esc = nk.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          return new RegExp(`(?:^|\\b)${esc}(?:s)?(?:\\b|$)`, 'i').test(part);
        });

        if (!found) {
          total.unmatched.push(rawPart.trim());
          return;
        }

        const key = found[0];
        const base = foodData[key];
        const factor = unit ? (unit === 'kg' ? qty * 10 : qty / 100) : qty;
        const values = unit ? base.g100 : base.unit;

        total.p += values[0] * factor;
        total.c += values[1] * factor;
        total.g += values[2] * factor;
        total.kcal += values[3] * factor;
        total.items.push(`${qty}${unit ? ` ${unit}` : ''} ${key}`);
      })
    );

    return {
      p: Math.round(total.p),
      c: Math.round(total.c),
      g: Math.round(total.g),
      kcal: Math.round(total.kcal),
      items: total.items,
      unmatched: total.unmatched
    };
  };

  const backup = () => {
    const data = { version: 1, exportedAt: new Date().toISOString(), keys: {} };
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k.startsWith(NS)) data.keys[k] = localStorage.getItem(k);
    }
    return data;
  };

  const download = (name, data) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const importBackup = async file => {
    if (!file) return;
    const data = JSON.parse(await file.text());
    const keys = data.keys || data;
    Object.entries(keys)
      .filter(([k]) => k.startsWith(NS))
      .forEach(([k, v]) => localStorage.setItem(k, String(v)));
    location.reload();
  };

  const registerSW = () => navigator.serviceWorker?.register('sw.js').catch(() => {});

  const toast = (html, kind = '') => {
    let t = $('#toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'toast';
      document.body.append(t);
    }
    t.className = kind;
    t.innerHTML = html;
    t.hidden = false;
    clearTimeout(t._timer);
    t._timer = setTimeout(() => {
      t.hidden = true;
    }, 5200);
  };

  const timer = (() => {
    let state = null;
    let interval = null;
    let wake = null;
    let ctx = null;

    const audio = (frequency = 880, duration = 0.14) => {
      try {
        const C = window.AudioContext || window.webkitAudioContext;
        if (!C) return;
        ctx = ctx || new C();
        if (ctx.state === 'suspended') ctx.resume();
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.connect(g);
        g.connect(ctx.destination);
        o.frequency.value = frequency;
        g.gain.setValueAtTime(0.2, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
        o.start();
        o.stop(ctx.currentTime + duration);
      } catch {}
    };

    const finishTone = () => {
      audio(880, 0.18);
      setTimeout(() => audio(1318, 0.24), 220);
    };

    const render = () => {
      const bar = $('#bar');
      const time = $('#ttime');
      const label = $('#tlabel');
      if (!bar || !state) return;
      const left = Math.max(0, Math.ceil((state.end - Date.now()) / 1000));
      time.textContent = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
      label.textContent = state.segs[state.i]?.l || 'Cronómetro listo';
      bar.className = `run ${state.segs[state.i]?.c || ''}`;
    };

    const resetDisplay = () => {
      if ($('#ttime')) $('#ttime').textContent = '00:00';
      if ($('#tlabel')) $('#tlabel').textContent = 'Cronómetro listo — tocá un tiempo';
      if ($('#bar')) $('#bar').className = '';
    };

    const stop = () => {
      if (interval) clearInterval(interval);
      interval = null;
      state = null;
      if (wake) {
        wake.release().catch(() => {});
        wake = null;
      }
      resetDisplay();
    };

    const run = segs => {
      stop();
      if (!segs?.length) return;
      state = { segs, i: 0, end: Date.now() + segs[0].s * 1000, last: 0 };
      audio();
      navigator.wakeLock?.request('screen').then(x => { wake = x; }).catch(() => {});
      render();
      interval = setInterval(() => {
        if (!state) return;
        const left = Math.ceil((state.end - Date.now()) / 1000);
        if (left > 0 && left <= 3 && left !== state.last) audio(520, 0.08);
        state.last = left;
        if (left <= 0) {
          state.i++;
          if (state.i >= state.segs.length) {
            finishTone();
            navigator.vibrate?.([300, 100, 500]);
            stop();
            toast('✅ <b>¡Tiempo!</b>', 'done');
            return;
          }
          state.end = Date.now() + state.segs[state.i].s * 1000;
          state.last = 0;
          navigator.vibrate?.(180);
          audio(state.segs[state.i]?.c === 'c' ? 1000 : 740);
        }
        render();
      }, 200);
    };

    return { run, stop };
  })();

  const getSeq = (key, day) => {
    if (key === 'emom' || (key === 'F' && day === 'L')) {
      return Array.from({ length: 10 }, (_, i) => ({
        l: `EMOM Min ${i + 1}/10 — ${i % 2 === 0 ? "Farmer's Walk 35–40s (28–30 kg/mano)" : 'Vuelo Lateral 12–15 + Deadbug/RKC 20s'}`,
        s: 60,
        c: i % 2 === 0 ? 'c' : 'r'
      }));
    }
    if (key === 'copenhagen') {
      return [
        { l: 'Copenhagen — Lado Izquierdo', s: 25, c: 'c' },
        { l: 'Cambiar de lado', s: 5 },
        { l: 'Copenhagen — Lado Derecho', s: 25, c: 'c' }
      ];
    }
    if (key === 'amrap' || (key === 'F' && day === 'V')) {
      return [{ l: "AMRAP 10 min — Farmer's 40s + 12 Slams + Plancha 8/lado + 60s AirBike/Remo", s: 600 }];
    }
    if (key === 'M' || (key === 'F' && day === 'M')) {
      return Array.from({ length: 4 }, (_, r) => [
        { l: `Ronda ${r + 1}/4 — Suitcase Carry Mano Derecha (30s)`, s: 30, c: 'c' },
        { l: `Ronda ${r + 1}/4 — Suitcase Carry Mano Izquierda (30s)`, s: 30, c: 'c' },
        { l: `Ronda ${r + 1}/4 — Kettlebell Swing Ruso 12–15 reps (30s)`, s: 30, c: 'r' },
        { l: `Ronda ${r + 1}/4 — Descanso / Respiración Nasal (30s)`, s: 30 }
      ]).flat();
    }
    if (key.startsWith('pnf:')) {
      const i = Number(key.split(':')[1]);
      const sides = ['Izquierda', 'Derecha'];
      if (i === 3 || i === 5) {
        return [{ l: '45s Izquierda', s: 45, c: 'r' }, { l: '5s cambio', s: 5 }, { l: '45s Derecha', s: 45, c: 'r' }];
      }
      if (i === 4) {
        return sides.flatMap((side, j) => [
          ...Array.from({ length: 2 }, (_, n) => [
            { l: `${side} ${n + 1}/2 — ELEVAR/CONTRAER`, s: 10, c: 'c' },
            { l: `${side} ${n + 1}/2 — RELAJAR`, s: 10, c: 'r' }
          ]).flat(),
          ...(j === 0 ? [{ l: '5s cambio', s: 5 }] : [])
        ]);
      }
      const cycles = i === 1 ? 3 : 2;
      if (i === 1) {
        return Array.from({ length: cycles }, (_, n) => [
          { l: `Ciclo ${n + 1}/${cycles} — CONTRAER`, s: 5, c: 'c' },
          { l: `Ciclo ${n + 1}/${cycles} — RELAJAR`, s: 25, c: 'r' }
        ]).flat();
      }
      return sides.flatMap((side, j) => [
        ...Array.from({ length: cycles }, (_, n) => [
          { l: `${side} ciclo ${n + 1}/${cycles} — CONTRAER`, s: 5, c: 'c' },
          { l: `${side} ciclo ${n + 1}/${cycles} — RELAJAR`, s: 25, c: 'r' }
        ]).flat(),
        ...(j === 0 ? [{ l: '5s cambio', s: 5 }] : [])
      ]);
    }
    return [];
  };

  const workout = {
    L: {
      title: 'SESIÓN 1 — LUNES (18:30 hs)',
      heading: 'Fuerza Neural Horizontal + Tren Inferior Concéntrico (Cero Daño Excéntrico)',
      objective: 'Máxima tensión mecánica en pecho, espalda y glúteo/cuádriceps sin generar agujetas para la clase de Taekwondo del martes a las 20:00 hs.',
      core: [
        ['A1', 'Press Plano con Barra Olímpica', 'Ancla de fuerza de empuje horizontal', '3 x 6–8', '77,5 – 80 kg totales (30 kg/lado + barra 20 kg)', '3-1-X-0', 'RIR 2', '30s (→ A2)', 'Pausa de 1 seg en el pecho sin rebotar; subida explosiva controlada. Esperar 30 seg y pasar a A2.'],
        ['A2', 'Pallof Press en Polea + Paso Lateral', 'Par de Descanso Activo', '3 x 8/lado', '12,5 – 15 kg', '2-2-2-0', 'RIR 3', '90s (tras A2)', 'Hacer a los 30 seg de terminar A1. Brazos extendidos, 2 seg resistiendo el giro; descansar 90 seg al terminar.'],
        ['B1', 'Prensa de Piernas 45° (Énfasis Concéntrico)', 'Fuerza de cuádriceps sin daño excéntrico', '3 x 8–10', '120 – 130 kg', '2-0-X-0', 'RIR 2–3', '90s', 'Regla Anti-DOMS: bajar controlado hasta 90° de flexión y empujar fuerte.'],
        ['B2', 'Tibialis Raise (Elevación Tibial)', 'Par Articular en Descanso', '3 x 15–20', 'Peso corporal (pies a 40–50 cm de pared)', '2-0-1-2', 'RIR 1–2', 'En descanso B1', 'Hacer durante el descanso de B1. Pausa de 2 seg arriba con las puntas hacia las tibias.'],
        ['C1', 'Remo con Barra (Torso a 45° estable)', 'Fuerza de tracción horizontal y densidad dorsal', '3 x 8–10', '75 – 80 kg totales', '2-0-X-1', 'RIR 2', '90s', 'Abdomen firme, tracción hacia zona umbilical sin tirones lumbares.'],
        ['D1', 'Hip Thrust con Barra o Máquina', 'Potencia de extensión de cadera en acortamiento', '3 x 8–10', '75 kg barra o 90–95 kg máquina', '2-0-X-2', 'RIR 2', '75s', 'Empuje explosivo y 2 segundos de contracción isométrica arriba.']
      ],
      ext: [
        ['E1', 'Curl de Bíceps con Mancuernas', 'Superserie E1 + E2', '2–3 x 10–12', '8 – 9 kg/lado', '2-0-1-1', 'RIR 1', '0s (→ E2)', 'Sin descanso tras E1: pasar directo a E2. Codos pegados al torso.'],
        ['E2', 'Extensión de Tríceps en Polea Alta', 'Superserie E1 + E2', '2–3 x 12–15', '40 kg (8 placas)', '2-0-1-1', 'RIR 1', '60s', 'Descansar 45–60 seg tras completar la pareja E1+E2.'],
        ['F', 'FINISHER METABÓLICO LUNES — EMOM 10', 'Secuencia guiada minuto a minuto', '10 min', '28–30 kg/mano + 8 kg/lado', 'Continuo', 'Alta densidad', '60s', "Impares: Farmer's Walk 35–40s. Pares: Vuelo lateral + Deadbug/RKC 20s."]
      ]
    },
    M: {
      title: 'SESIÓN 2 — MIÉRCOLES (18:30 hs)',
      heading: 'Chasis Multidireccional, Hombro Vertical y Potencia Rotacional',
      objective: 'Aprovechar el alta total de hombro, fortalecer aductores/cadera y transferir potencia rotacional al Taekwondo del jueves.',
      core: [
        ['A1', 'Dominadas Pronas/Neutras o Jalón al Pecho Pesado', 'Tracción vertical de rango completo', '4 x 6–8 (dominadas) o 8–10 (jalón)', 'Peso corporal / 60–65 kg', '2-1-X-1', 'RIR 2', '90s', 'Iniciar con depresión escapular activa; 1 seg de estiramiento controlado.'],
        ['A2', 'Copenhagen Plank Isométrico', 'Par Articular en Descanso', '3 x 20–25 seg/lado', 'Peso corporal (rodilla o tobillo en banco)', 'Isométrico', 'RIR 2', '90s (tras A2)', 'Hacer durante descanso de A1 (primeras 3 series). Timer isométrico: 25s izq, 5s cambio, 25s der.'],
        ['B1', 'Press Vertical con Mancuernas o Landmine Press', 'Empuje vertical amigable para hombro', '3 x 8–10', '18–20 kg/mancuerna (o barra + 15–20 kg en Landmine)', '2-1-X-0', 'RIR 2', '90s', 'Codos 30° hacia adelante y escápula libre.'],
        ['C1', 'Step-Up Frontal/Lateral Alto + 8 Pogo Hops', 'Fuerza monopodal y estabilidad de cadera', '3 x 6–8/pierna', '12–14 kg/lado (cajón a rodilla)', '2-0-X-0', 'RIR 2–3', '75s', 'Empujar con la pierna de arriba; bajar controlado. Al soltar mancuernas, 8 Pogo Hops suaves.'],
        ['D1', 'Face Pull + Rotación Externa + Y-Press', 'Salud posterior del hombro', '3 x 12–15', '30–35 kg', '2-0-1-2', 'RIR 1–2', '60s', 'Tirar a la frente, rotar externamente y sostener 2 seg.'],
        ['D2', 'Leñador (Woodchopper) Explosivo en Polea', 'Potencia rotacional de cadera-tronco', '3 x 8/lado', '15–20 kg', '2-0-X-1', 'RIR 2', '60s', 'Giro explosivo iniciado desde pivote, pie y cadera.']
      ],
      ext: [
        ['E1', 'Curl Martillo con Mancuernas', 'Superserie E1 + E2', '2–3 x 10–12', '10–12 kg/lado', '2-0-1-1', 'RIR 1', '0s (→ E2)', 'Sin descanso tras E1: pasar directo a E2. Desarrolla braquial y braquiorradial.'],
        ['E2', 'Extensión de Tríceps Overhead con Soga', 'Superserie E1 + E2', '2–3 x 12–15', '30–35 kg', '2-1-1-0', 'RIR 1', '60s', 'Estira la cabeza larga del tríceps; descansar 45–60s tras E1+E2.'],
        ['F', 'FINISHER CIRCUITO DE COMBATE ITF — 4 RONDAS', '16 intervalos de 30s', '8–10 min', '24–28 kg + 16–20 kg', 'Dinámico', '85% FCmáx', '30s', '30s suitcase derecha + 30s izquierda + 30s KB swing + 30s respiración nasal.']
      ]
    },
    V: {
      title: 'SESIÓN 3 — VIERNES (18:30 hs)',
      heading: 'Pierna en Rango Largo, Cadena Posterior y MetCon Oxidativo',
      objective: 'Aplicar tensión en máximo estiramiento, blindar tendones y acondicionar el fin de semana.',
      core: [
        ['A1', 'Peso Muerto Rumano con Barra Olímpica (RDL)', 'Blindaje excéntrico de isquiotibiales', '3–4 x 8–10', '65–70 kg totales (22,5–25 kg/lado + barra 20 kg)', '3-1-1-0', 'RIR 2', '90s', 'Pausa de 1 seg en máximo estiramiento sin redondear lumbares.'],
        ['A2', 'Elevación Activa de Pierna en 90/90 o Psoas', 'Par de Descanso Activo', '3 x 5/lado', 'Peso corporal', 'Controlado', '—', 'En descanso A1', 'Hacer durante el descanso del RDL; mantiene cadera suelta sin sumar fatiga.'],
        ['B1', 'Sentadilla Búlgara en Rango Completo', 'Fuerza unilateral + estiramiento bajo carga', '3 x 8–10/pierna', '12–14 kg por mano', '3-1-1-0', 'RIR 1–2', '90s', 'Torso inclinado 15°, bajar profundo en 3 seg. 60s entre piernas / 90s tras B2.'],
        ['B2', 'Vuelo Lateral con Mancuernas', 'Par Inteligente en Descanso', '3 x 12–15', '8–10 kg/lado', '2-0-1-1', 'RIR 1–2', 'En descanso B1', 'Se ejecuta mientras descansan las piernas de B1; cero interferencia.'],
        ['C1', 'Press Inclinado con Mancuernas (30°)', 'Superserie antagónica con C2', '3 x 8–10', '24–26 kg/mancuerna', '3-1-X-0', 'RIR 2', '30s', 'Rango profundo abriendo el pectoral; descansar 30s y pasar a C2.'],
        ['C2', 'Jalón al Pecho Estrecho/Neutro o Remo', 'Superserie antagónica con C1', '3 x 8–10', '60–65 kg o mancuerna 28–30 kg', '2-0-1-1', 'RIR 1–2', '75s', 'Descansar 75 seg tras completar C2.'],
        ['D1', 'Curl Femoral Acostado', 'Superserie D1 + D2', '3 x 10–12', '40 kg (8 placas)', '3-0-1-1', 'RIR 1', '0s (→ D2)', 'Sin descanso tras D1: pasar a D2. Pelvis pegada al tapizado y bajada lenta.'],
        ['D2', 'Elevación de Talones (Gemelos/Sóleo)', 'Superserie D1 + D2', '3 x 15–20', '30–35 kg', '2-2-1-1', 'RIR 1', '60s', '2 segundos abajo en máximo estiramiento; descansar 60s tras D2.']
      ],
      ext: [
        ['E1', 'Curl de Bíceps en Banco Inclinado', 'Superserie Flash', '2 x 10–12', '8 kg/lado', '2-0-1-1', 'RIR 1', '0s (→ E2)', 'Sin descanso tras E1: pasar a E2. Toma solo 5 minutos totales con E2.'],
        ['E2', 'Extensión de Tríceps en Polea', 'Superserie Flash', '2 x 10–12', '40 kg', '2-0-1-1', 'RIR 1', '60s', 'Toma solo 5 minutos con E1.'],
        ['E3', 'Extensión de Cuádriceps', 'Opcional', '2 x 12–15', '9 placas', '2-0-1-1', 'RIR 1', '60s', 'Opcional: bombeo extra de vasto medial.'],
        ['F', 'FINISHER VIERNES — INCINERADOR TRONCAL AMRAP 10', 'Secuencia AMRAP', '10 min', '28–30 kg/lado + MedBall 8–10 kg / KB 16–20 kg', 'Constante', 'Alta demanda', '60s', "Farmer's Walk 40s + 12 slams/swing + plancha toques 8/lado + 60s AirBike/Remo."]
      ]
    }
  };

  const warm = [
    ['Activación Termogénica', '2 min / 120s', 'Remo ergómetro o bicicleta fija a ritmo progresivo; últimos 20 seg ágiles.'],
    ['Tríada Escapulohumeral y Torácica', '3 min / 180s', 'Push-up Plus a Perro Boca Abajo Dinámico: 8 reps; Band Pull-Apart Diagonal + Dislocaciones: 10 horizontales + 6 diagonales; World’s Greatest Stretch: 5 reps/lado.'],
    ['Apertura de Cadera y Reactividad de Tobillo', '3 min / 180s', '90/90 Hip Switch: 6/lado; Leg Swings: 8 frontales + 8 laterales tipo Yop Chagi al 70%; Pogo Hops suaves: 20 seg en metatarso.']
  ];

  const pnf = [
    ['Couch Stretch Activo', '2 ciclos/lado', 'Psoas y recto femoral. CONTRAER 5s, RELAJAR 25s, repetir 2 ciclos por lado.'],
    ['Posición de Rana / Frog Stretch', '3 ciclos', 'Aductores para Yop Chagi/Dollyo Chagi. CONTRAER 5s y relajar 25s, 3 ciclos.'],
    ['Isquiotibiales con Contracción de Talón', '2 ciclos/lado', 'Clavar talón 5s, relajar y ganar rango 25s, 2 ciclos por lado.'],
    ['90/90 Inclinado hacia Adelante', '45s/lado', 'Glúteo medio y piramidal; pecho alto hacia tibia.'],
    ['Elevación Isométrica en Rango Final Yop Chagi', '2 x 10s/lado', 'En soporte: CONTRAER 10s, RELAJAR 10s, 2 series por lado.'],
    ['Sóleo y Aquiles con Carga', '45s/lado', 'Estocada profunda en suelo plano, rodilla por delante sin despegar talón.']
  ];

  const nutrition = {
    A: { name: 'Día A', short: 'Gym 60', tdee: 2650, kcal: 2250, def: -400, p: 175, c: 225, g: 72, when: 'Lunes, Miércoles, Viernes · Gym Modo Core', pct: [31, 40, 29] },
    Ap: { name: 'Día A+', short: 'Gym 85 + MetCon', tdee: 2800, kcal: 2390, def: -410, p: 175, c: 260, g: 72, when: 'Lunes, Miércoles, Viernes · Gym Modo Extendido', pct: [29, 44, 27] },
    B: { name: 'Día B', short: 'Taekwondo', tdee: 2750, kcal: 2300, def: -450, p: 175, c: 240, g: 71, when: 'Martes y Jueves · TKD 20:00–21:00', pct: [30, 42, 28] },
    C: { name: 'Día C', short: 'Descanso', tdee: 2320, kcal: 1920, def: -400, p: 175, c: 135, g: 76, when: 'Sábado y Domingo · descanso', pct: [36, 28, 36] }
  };

  const mealData = {
    breakfast: {
      name: 'Desayuno',
      time: '08:00–09:30 hs',
      mac: [40, 40, 20, 500],
      obj: 'Saciedad matutina alta, 40 g de proteína biodisponible y carga glucémica moderada.',
      opts: [
        ['Clásico Salado Argentino', ['2 huevos enteros grandes + 3 claras (o 3 huevos si reducís 30 g de queso).', 'Queso Por Salut Light/Cremoso Magro o Jamón Cocido Natural Magro: 60 g.', 'Pan Integral, Francés o Árabe: {{pan}}.', 'Fruta fresca: 1 mandarina, naranja chica o kiwi (~100 g).', 'Mate, café negro o cortado con 50 ml de leche descremada.']],
        ['Bowl o Pancake Proteico', ['Avena arrollada: {{avena}} en seco.', 'Whey Protein: 1 scoop colmado (32 g) o 2 huevos + 4 claras.', 'Leche descremada o yogur natural: 150 ml/g.', 'Pasta de maní o nueces: 15 g si usaste whey.', 'Arándanos, frutillas o ½ banana: 80 g.']],
        ['Rápido de Oficina', ['Yogur griego/proteico sin azúcar + 1 scoop (30 g) de whey o una lata de atún.', '2 tostadas de pan integral (50 g) con 40 g queso untable descremado + 2 huevos duros + 1 manzana chica.']]
      ]
    },
    lunch: {
      name: 'Almuerzo',
      time: '12:30–14:00 hs',
      mac: [45, 45, 22, 558],
      obj: '45–50 g de proteína magra, alto volumen de verduras y carbohidratos moderados.',
      opts: [
        ['Bife Magro o Pollo al Plato', ['Proteína: 200 g crudo (~150 g cocido) de pollo, peceto, cuadril, bola de lomo, nalga o lomo.', 'Carbohidrato: {{papa}} de papa/batata o {{arroz}} de arroz crudo ({{arrozCoc}}).', 'Vegetales libres: 200–250 g.', 'Aceite de oliva: 10 g o palta: 70 g.']],
        ['Wok / Bowl Completo', ['Pollo o cuadril/lomo: 200 g crudo (~150 g cocido).', 'Arroz: {{arroz}} crudo ({{arrozCoc}}) o {{lentejas}} lentejas cocidas.', 'Morrón, cebolla, zanahoria, brotes y zapallito: 250 g con 10 g de aceite y salsa de soja baja en sodio.']],
        ['Vianda de Atún, Huevo y Choclo', ['Atún al natural: 150 g escurridos + 2 huevos duros.', '{{viandaCarb}}.', 'Tomate, hojas verdes, cebolla morada y 5 g aceite de oliva.']]
      ]
    },
    snack: {
      name: 'Merienda Pre-Entreno / Tarde',
      time: '16:30–17:15 hs',
      mac: [40, 70, 10, 530],
      obj: 'Cero pesadez, vaciamiento rápido y glucógeno listo para la tarde.',
      opts: [
        ['Licuado de Avena, Whey y Banana', ['Whey: 1,5 scoops (45 g) en agua o 200 ml leche.', 'Avena instantánea: {{avenaSnack}}.', 'Banana madura: 1 mediana-grande (120 g).', '{{extra}}']],
        ['Sólido Salado-Dulce', ['Pan lactal blanco/semi-integral: {{panSnack}} tostado.', '4 claras + 1 huevo + 60 g jamón cocido magro o 120 g pollo.', '1 banana mediana (100–120 g) o 25 g mermelada.']],
        ['Yogur + Tostadas + Huevos', ['Yogur descremado: 200 g.', 'Pan tostado: {{panYogur}} con 30 g mermelada + 1 banana de 110 g.', '4 claras + 1 huevo o 1 scoop whey.']]
      ]
    },
    dinner: {
      name: 'Cena Post-Entreno / Cena',
      time: '20:30–21:45 hs',
      mac: [50, 70, 20, 660],
      obj: 'Alta proteína, reposición de glucógeno y recuperación nocturna.',
      opts: [
        ['Pollo/Pescado con Arroz', ['Pollo, merluza, atún o salmón: 220 g crudo (~165 g cocido).', 'Arroz blanco/parboil: {{arrozCena}} crudo (~2,8x cocido).', 'Vegetales cocidos: 150–200 g.', '10 g de aceite o 60 g palta + 1 huevo.']],
        ['Carne Magra con Papa/Batata', ['Corte magro: 220 g crudo (~165 g cocido).', 'Papa o batata pelada: {{papaCena}}.', 'Ensalada tibia o fresca ligera: 150 g.']],
        ['Cena Rápida de 10 Minutos', ['Pastas secas: {{pastaCena}} ({{pastaCoc}}).', '200 g pollo ya cocido O 150 g atún + 3 claras + 1 huevo.', 'Salsa de tomate natural, 20 g queso magro y 1 cucharadita de aceite.']]
      ]
    }
  };

  function mealFor(code, id) {
    const m = mealData[id];
    const x = JSON.parse(JSON.stringify(m));
    const isC = code === 'C';
    const isAp = code === 'Ap';
    const isB = code === 'B';

    x.mac = id === 'breakfast'
      ? (isC ? [45, 35, 22, 518] : [40, 40, 20, 500])
      : id === 'lunch'
        ? (isC ? [50, 40, 24, 576] : [45, 45, 22, 558])
        : id === 'snack'
          ? (isC ? [35, 25, 12, 348] : isAp ? [40, 90, 10, 610] : isB ? [38, 85, 9, 573] : [40, 70, 10, 530])
          : (isC ? [45, 35, 18, 482] : isAp ? [50, 85, 20, 720] : isB ? [52, 70, 20, 668] : [50, 70, 20, 660]);

    if (id === 'snack') {
      x.time = isC ? '17:00 hs (sin entrenamiento)' : isB ? '17:00 hs + 19:15 hs (TKD 20:00 hs)' : '16:45–17:00 hs (Gym 18:30 hs)';
      if (isC) {
        x.name = 'Merienda Tarde';
        x.opts = [
          ['Mate o Café + Omelette Proteico', ['2 huevos enteros + 3 claras.', '1 tostada integral (30 g) con 30 g de queso magro.', '1 fruta chica (100 g).']],
          ['Whey + Frutos Secos', ['1 scoop de Whey Protein (32 g) + 30 g de frutos secos naturales.', '1 tostada integral (30 g) con queso untable magro.', '1 fruta chica (100 g).']]
        ];
      }
    }

    if (id === 'dinner') {
      x.time = isC ? 'Cena de descanso' : isB ? '21:15–21:45 hs (Post-Taekwondo)' : '20:30 hs (Post-Gym)';
      if (isC) x.name = 'Cena';
    }

    const repl = {
      pan: isC ? '<mark>60 g (2 rebanadas)</mark>' : '<mark>75 g (2–3 rebanadas)</mark>',
      avena: isC ? '<mark>40 g</mark>' : '<mark>50 g</mark>',
      papa: isC ? '<mark>170 g</mark>' : '<mark>220 g</mark>',
      arroz: isC ? '<mark>45 g</mark>' : '<mark>55 g</mark>',
      arrozCoc: isC ? '~125 g cocido' : '~160 g cocido',
      lentejas: isC ? '<mark>140 g</mark>' : '180 g',
      viandaCarb: isC
        ? '<mark>Arroz cocido frío: 95 g (30 g crudo) + choclo 60 g, o 160 g papa</mark>'
        : 'Arroz cocido frío: 120 g (40 g crudo) + choclo 80 g, o 200 g papa',
      avenaSnack: isB ? '<mark>40 g</mark>' : '50 g',
      panSnack: isB ? '<mark>2 rebanadas</mark>' : '3 rebanadas (75–80 g)',
      panYogur: isB ? '<mark>45–50 g (−15% almidón)</mark>' : '60 g',
      arrozCena: isC ? '<mark>45 g</mark>' : isAp ? '<mark>105 g</mark>' : '<mark>85 g</mark>',
      papaCena: isC ? '<mark>170 g</mark>' : isAp ? '<mark>400 g</mark>' : '<mark>340 g</mark>',
      pastaCena: isC ? '<mark>45 g</mark>' : isAp ? '<mark>105 g</mark>' : '<mark>85 g</mark>',
      pastaCoc: isC ? '~115 g cocidas' : isAp ? '~270 g cocidas' : '~210 g cocidas'
    };

    x.opts = x.opts.map(o => [
      o[0],
      o[1].map(s => s.replace(/\{\{(\w+)\}\}/g, (_, k) => repl[k] || '')).filter(Boolean)
    ]);

    if (isAp && id === 'snack') {
      x.opts = x.opts.map(o => [
        o[0],
        [...o[1], '<mark>Plus Modo 85 min (+20 g C):</mark> sumar 1 cda sopera de miel/mermelada (25 g), 3 galletas de arroz con miel o 1 rebanada extra de pan']
      ]);
    }

    return x;
  }

  function diagnoseBiometrics(logs) {
    const sorted = [...(logs || [])].sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const wLogs = sorted.filter(x => Number(x.weight) > 0);
    if (wLogs.length < 2) {
      return { kind: 'info', text: 'Cargá al menos dos pesadas en ayunas para diagnosticar.' };
    }

    const toMs = d => new Date(`${d}T12:00:00`).getTime();
    const newestDate = wLogs[0].date;
    const oldestDate = wLogs[wLogs.length - 1].date;
    const spanDays = Math.round((toMs(newestDate) - toMs(oldestDate)) / 86400000);

    if (spanDays < 12) {
      return {
        kind: 'info',
        text: `Recopilando línea de base (${spanDays} días registrados; se requieren 14 días para evaluar ajustes). Mantené 2–3 pesajes semanales sin tocar calorías.`
      };
    }

    const newestMs = toMs(newestDate);
    const recentW = wLogs.filter(x => newestMs - toMs(x.date) <= 6 * 86400000);
    const prevW = wLogs.filter(x => {
      const diff = newestMs - toMs(x.date);
      return diff >= 7 * 86400000 && diff <= 21 * 86400000;
    });

    const avgVal = (arr, key) => arr.reduce((s, x) => s + Number(x[key]), 0) / arr.length;
    const baseW = prevW.length ? avgVal(prevW, 'weight') : Number(wLogs[wLogs.length - 1].weight);
    const currW = avgVal(recentW, 'weight');
    const dwTotal = currW - baseW;
    const weeksSpan = Math.max(1, spanDays / 7);
    const dwPerWeek = dwTotal / weeksSpan;

    const cLogs = sorted.filter(x => Number(x.waist) > 0);
    const fLogs = sorted.filter(x => Number(x.flanks) > 0);
    const dc = cLogs.length >= 2 ? Number(cLogs[0].waist) - Number(cLogs[cLogs.length - 1].waist) : null;
    const df = fLogs.length >= 2 ? Number(fLogs[0].flanks) - Number(fLogs[fLogs.length - 1].flanks) : null;

    const deltaTxt = `Δ Peso: ${dwTotal > 0 ? '+' : ''}${dwTotal.toFixed(2)} kg (${dwPerWeek > 0 ? '+' : ''}${dwPerWeek.toFixed(2)} kg/sem)${dc !== null ? ` · Δ Cintura: ${dc > 0 ? '+' : ''}${dc.toFixed(1)} cm` : ''}`;

    if (dwPerWeek < -0.8) {
      return {
        kind: 'red',
        text: `Déficit Demasiado Agresivo (${deltaTxt}) — Caída >0,8 kg/sem. Subí +30 g de carbohidratos (+120 kcal) repartidos entre merienda pre-entreno y cena.`
      };
    }

    if (dwTotal >= -0.1 && (dc === null || dc >= 0) && (df === null || df >= 0)) {
      return {
        kind: 'warn',
        text: `Meseta Metabólica o Rebote (${deltaTxt}) — 1° Auditá aceites, picoteos y fin de semana. 2° Si todo estuvo estricto durante 2 semanas, recortá −150 kcal/día (−25 g C en almuerzo y −5 g G), sin tocar jamás proteína (175 g) ni merienda pre-entreno.`
      };
    }

    const waistDown = dc === null || dc < 0;
    const flanksDown = df === null || df < 0;
    if (dwPerWeek <= -0.25 && dwPerWeek >= -0.8 && waistDown && flanksDown && (dc !== null || df !== null || dwPerWeek <= -0.3)) {
      return {
        kind: 'ok',
        text: `Punto Dulce Exacto (${deltaTxt}) — Estás oxidando grasa troncal y reteniendo músculo. No toques nada.`
      };
    }

    if (Math.abs(dwTotal) <= 0.35 && ((dc !== null && dc <= -0.5) || (df !== null && df <= -0.5))) {
      return {
        kind: 'ok',
        text: `Recomposición Corporal 1:1 (${deltaTxt}) — Mantené calorías 1 semana más; si en semana 3 el peso sigue igual, recortá −25 g C (−100 kcal) en almuerzos.`
      };
    }

    return {
      kind: 'info',
      text: `Evolución en curso (${deltaTxt}) — Progreso gradual. Mantené la constancia semanal y reevaluá al completar el bloque.`
    };
  }

  function rebalanceAdvice(code, x) {
    const d = nutrition[code];
    const mealIds = ['breakfast', 'lunch', 'snack', 'dinner'];
    const asArray = m => (Array.isArray(m) ? m : [m?.p || 0, m?.c || 0, m?.g || 0, m?.kcal || 0]);

    const snackActual = () => {
      if (x.custom?.snack) return x.custom.snack;
      if (code === 'B' && (x.meals?.snackSolid || x.meals?.snackTrigger)) {
        let m = [0, 0, 0, 0];
        if (x.meals.snackSolid) m = m.map((v, i) => v + [38, 60, 9, 473][i]);
        if (x.meals.snackTrigger) m = m.map((v, i) => v + [0, 25, 0, 100][i]);
        return m;
      }
      return mealFor(code, 'snack').mac;
    };

    const snackPlanned = () => {
      if (code === 'B') {
        if (x.meals?.snackSolid && !x.meals?.snackTrigger) return [38, 60, 9, 473];
        if (x.meals?.snackTrigger && !x.meals?.snackSolid) return [0, 25, 0, 100];
      }
      return mealFor(code, 'snack').mac;
    };

    const mac = mealIds.reduce((a, id) => {
      if (!x.meals?.[id]) return a;
      const vals = id === 'snack' ? snackActual() : (x.custom?.[id] || mealFor(code, id).mac);
      asArray(vals).forEach((v, i) => { a[i] += Number(v || 0); });
      return a;
    }, [0, 0, 0, 0]);

    const plannedSoFar = mealIds.reduce((a, id) => {
      if (!x.meals?.[id]) return a;
      const vals = id === 'snack' ? snackPlanned() : mealFor(code, id).mac;
      asArray(vals).forEach((v, i) => { a[i] += Number(v || 0); });
      return a;
    }, [0, 0, 0, 0]);

    const pendingMeals = mealIds.filter(id => !x.meals?.[id]);
    const triggerPending = code === 'B' && Boolean(x.meals?.snackSolid && !x.meals?.snackTrigger && !x.custom?.snack);
    const pending = pendingMeals.length;

    const dp = mac[0] - plannedSoFar[0];
    const dc = mac[1] - plannedSoFar[1];
    const dg = mac[2] - plannedSoFar[2];
    const dk = mac[3] - plannedSoFar[3];

    const restP = Math.max(0, d.p - mac[0]);
    const restC = Math.max(0, d.c - mac[1]);
    const restG = Math.max(0, d.g - mac[2]);
    const restK = Math.max(0, d.kcal - mac[3]);

    const shouldShow = (pending > 0 || triggerPending) && (Math.abs(dp) >= 12 || Math.abs(dc) >= 15 || Math.abs(dg) >= 15 || Math.abs(dk) >= 120);
    if (!shouldShow) {
      return { mac, restP, restC, restG, restK, pending, triggerPending, show: false, tips: [], html: '' };
    }

    const tips = [];
    if (dp <= -12) {
      tips.push(`Te faltaron ${Math.abs(Math.round(dp))} g de proteína: sumá ½ palma extra de pollo/carne, 3 claras o 1 scoop de Whey en la próxima comida.`);
    }
    if (dp >= 15) {
      tips.push(`Venís con +${Math.round(dp)} g extra de proteína (excelente para saciedad): mantené las porciones normales en el resto del día.`);
    }
    if (dc >= 15) {
      if (code === 'C') {
        tips.push(`Te pasaste por +${Math.round(dc)} g de carbohidratos: reducí ½ a 1 puño de arroz/papa/pan en la siguiente comida.`);
      } else {
        tips.push(`Te pasaste por +${Math.round(dc)} g de carbohidratos: ajustá ½ puño en el Almuerzo (si falta) o levemente en la Cena. NO recortes la Merienda Pre-Entreno.`);
      }
    }
    if (dc <= -15) {
      if (code === 'B') {
        tips.push(`Te faltan ${Math.abs(Math.round(dc))} g de carbohidratos: asegurá merienda de 17:00 hs y el disparador glucolítico de las 19:15 hs.`);
      } else if (code === 'C') {
        tips.push(`Te faltan ${Math.abs(Math.round(dc))} g de carbohidratos: sumá 1 fruta chica o ½ puño de almidón en las comidas restantes.`);
      } else {
        tips.push(`Te faltan ${Math.abs(Math.round(dc))} g de carbohidratos: asegurá tu merienda pre-entreno completa y la cena post-entreno.`);
      }
    }
    if (dg >= 15) {
      tips.push(`Te pasaste por +${Math.round(dg)} g de grasas: reducí aceite de oliva, palta o yemas en las comidas restantes.`);
    }

    const cForFullMeals = Math.max(0, restC - (triggerPending ? 25 : 0));
    const perMealP = pending ? Math.round(restP / pending) : 0;
    const perMealC = pending ? Math.round(cForFullMeals / pending) : 0;
    const pendingDesc = [
      pending ? `${pending} comidas (~${perMealP} g P y ~${perMealC} g C c/u)` : '',
      triggerPending ? '3B Disparador 19:15 hs (25 g C)' : ''
    ].filter(Boolean).join(' + ');

    const html = `<div class="note gold"><b>⚖️ Rebalanceo inteligente para hoy</b><br>Restan ${Math.round(restP)} g P · ${Math.round(restC)} g C · ${Math.round(restG)} g G · ${Math.round(restK)} kcal en ${pendingDesc}.${tips.length ? '<br>' + tips.join('<br>') : ''}</div>`;
    return { mac, restP, restC, restG, restK, pending, triggerPending, show: true, tips, html };
  }

  window.FDZ = {
    NS,
    $,
    $$,
    get,
    set,
    del,
    today,
    daysAgo,
    dayCode,
    escapeHtml,
    weeks,
    tempoText,
    parseSets,
    progressionAdvice,
    suggestedWeight,
    noAutoRest,
    swaps,
    cues,
    discBreakdown,
    parseCustomMeal,
    diagnoseBiometrics,
    rebalanceAdvice,
    backup,
    download,
    importBackup,
    registerSW,
    toast,
    timer,
    getSeq,
    workout,
    warm,
    pnf,
    nutrition,
    mealFor
  };
})();
