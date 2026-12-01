/* FDZ shared application layer v2.0: no dependencies, safe for GitHub Pages/offline. */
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
    return 'A';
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
    if (p.length !== 4) return escapeHtml(t);
    return [
      `<b>Tempo ${escapeHtml(t)}</b>`,
      `① Excéntrica: ${phase(p[0])}`,
      `② Pausa abajo/estiramiento: ${phase(p[1])}`,
      `③ Concéntrica: ${phase(p[2])}`,
      `④ Pausa arriba: ${phase(p[3])}`
    ].join('<br>');
  };

  const formatDuration = sec => {
    const n = Math.max(0, Math.round(Number(sec) || 0));
    if (n >= 60) {
      const m = Math.floor(n / 60);
      const r = n % 60;
      return `${m}:${String(r).padStart(2, '0')}`;
    }
    return `${n}s`;
  };

  const readRows = (day, week, logId, setsCount) =>
    Array.from({ length: setsCount }, (_, i) => ({
      kg: Number(get(`gym:${day}:${week}:${logId}:${i + 1}:kg`, 0)),
      val: Number(get(`gym:${day}:${week}:${logId}:${i + 1}:r`, 0))
    }));

  const isValidRow = (row, type) => {
    if (type === 'weighted_reps' || type === 'weighted_seconds') {
      return row.kg > 0 && row.val > 0;
    }
    if (type === 'bodyweight_reps' || type === 'isometric_seconds') {
      return row.val > 0;
    }
    return false;
  };

  const progressionAdvice = (day, logId, spec, week = Number(get('gym:week', 1))) => {
    if (!spec || spec.type === 'checklist_only') {
      return 'Completá los bloques a ritmo fluido sin buscar fatiga extra.';
    }

    const minSets = spec.minSets || spec.sets || 1;
    const prevWeek = Math.max(0, week - 1);
    const rir = spec.rir && spec.rir !== '—' ? spec.rir : 'RIR indicado';
    const step = spec.stepKg || 2.5;
    const unit = spec.type === 'isometric_seconds' || spec.type === 'weighted_seconds' ? 'seg' : 'reps';

    const rawToday = readRows(day, week, logId, spec.sets);
    const validToday = rawToday.filter(r => isValidRow(r, spec.type));

    if (validToday.length >= minSets && validToday.every(r => r.val >= spec.maxTarget)) {
      if (spec.type === 'bodyweight_reps') {
        return `✅ ¡Tope cumplido hoy (${spec.maxTarget} ${unit})! Próxima semana sumá +1–2 ${unit} o pasá a variante con lastre.`;
      }
      if (spec.type === 'isometric_seconds') {
        return `✅ ¡Objetivo cumplido hoy (${spec.maxTarget}s)! Próxima semana aumentá la palanca o sumá +5s.`;
      }
      const todayKg = validToday[0].kg;
      return `✅ ¡Tope cumplido hoy! La próxima semana subí a ${todayKg + step} kg manteniendo ${rir}.`;
    }

    const rawPrev = prevWeek > 0 ? readRows(day, prevWeek, logId, spec.sets) : [];
    const activePrev = rawPrev.filter(r => r.kg > 0 || r.val > 0);
    if (!activePrev.length) {
      return `📌 Misión hoy: Buscá ${spec.minTarget}–${spec.maxTarget} ${unit} con técnica limpia (${rir}).`;
    }

    const validPrev = rawPrev.filter(r => isValidRow(r, spec.type));
    const valsList = activePrev.map(r => r.val || '—').join('/');

    if (validPrev.length >= minSets && validPrev.every(r => r.val >= spec.maxTarget)) {
      if (spec.type === 'bodyweight_reps') {
        return `🔥 ¡Rango completado en S${prevWeek} (${valsList})! Hoy sumá +1–2 ${unit} por serie o probá lastre leve.`;
      }
      if (spec.type === 'isometric_seconds') {
        return `🔥 ¡Tiempo cumplido en S${prevWeek} (${valsList}s)! Hoy sostené ${spec.maxTarget}s con palanca más exigente.`;
      }
      const lastKg = validPrev[0].kg;
      return `🔥 ¡Toca subir carga hoy! En S${prevWeek} completaste ${valsList}. Subí a ${lastKg + step} kg y buscá ${spec.minTarget} ${unit} @ ${rir}.`;
    }

    if (spec.type === 'bodyweight_reps' || spec.type === 'isometric_seconds') {
      return `🎯 Misión hoy: Superar tus marcas de S${prevWeek} (${valsList} ${unit}) hasta llegar a ${spec.maxTarget} ${unit} en todas.`;
    }
    const lastKg = validPrev[0]?.kg || spec.defaultKg || 0;
    return `🎯 Misión hoy: Mantener ${lastKg} kg y superar S${prevWeek} (${valsList}) hasta ${spec.maxTarget} ${unit} en todas.`;
  };

  const suggestedWeight = (day, exId, swapIndex, spec, week = Number(get('gym:week', 1))) => {
    if (!spec || spec.type === 'bodyweight_reps' || spec.type === 'isometric_seconds' || spec.type === 'checklist_only') {
      return 0;
    }
    const logId = swapIndex ? `${exId}:v${swapIndex}` : exId;
    const prevWeek = Math.max(0, week - 1);
    if (prevWeek < 1) return spec.defaultKg || 0;

    const swapPrev = Number(get(`gym:${day}:${prevWeek}:${exId}:swap`, 0));
    if (swapPrev !== swapIndex) return spec.defaultKg || 0;

    const rawPrev = readRows(day, prevWeek, logId, spec.sets);
    const validPrev = rawPrev.filter(r => isValidRow(r, spec.type));
    if (!validPrev.length) return spec.defaultKg || 0;

    const minSets = spec.minSets || spec.sets || 1;
    const lastKg = validPrev[0].kg;
    const step = spec.stepKg || 2.5;
    const shouldRaise = validPrev.length >= minSets && validPrev.every(r => r.val >= spec.maxTarget);
    return shouldRaise ? lastKg + step : lastKg;
  };

  const c = (setup, execution, shield) => ({ setup, execution, shield });

  const workout = {
    L: {
      title: 'LUNES · Fuerza Horizontal',
      heading: 'Torso + pierna concéntrica',
      objective: 'Sesión directa de ~55 min con cero daño excéntrico residual para llegar veloz al Taekwondo del martes.',
      core: [
        {
          id: 'A1',
          name: 'Press Plano con Barra Olímpica',
          tag: 'Empuje horizontal · ancla',
          type: 'weighted_reps',
          sets: 3,
          minSets: 3,
          minTarget: 6,
          maxTarget: 8,
          perSide: false,
          loadHint: '77,5–80 kg totales (30 kg/lado + barra 20 kg)',
          defaultKg: 80,
          stepKg: 2.5,
          tempo: '3-1-X-0',
          rir: 'RIR 2',
          restSec: 120,
          autoRest: true,
          restLabel: '2:00',
          note: 'Pausa 1 seg en el pecho sin rebotar; subida explosiva controlada. Hacé Pallof Press (A2) en el medio de la pausa.',
          cues: c(
            'escápulas retraídas, pies firmes y barra sobre la línea media del pecho.',
            'bajá en 3 seg, pausá 1 seg y empujá exhalando con intención rápida.',
            'no abras codos a 90° ni pierdas la estabilidad lumbar.'
          ),
          swaps: [
            {
              name: 'Press Plano con Mancuernas',
              type: 'weighted_reps',
              sets: 3,
              minSets: 3,
              minTarget: 8,
              maxTarget: 10,
              perSide: false,
              loadHint: '28–30 kg/mano',
              defaultKg: 28,
              stepKg: 2
            },
            {
              name: 'Push-ups Lastrados',
              type: 'bodyweight_reps',
              sets: 3,
              minSets: 3,
              minTarget: 8,
              maxTarget: 12,
              perSide: false,
              loadHint: 'Peso corporal / disco en espalda',
              defaultKg: 0,
              stepKg: 0
            }
          ]
        },
        {
          id: 'A2',
          name: 'Pallof Press en Polea',
          tag: 'Antirotación · en pausa de A1',
          type: 'weighted_reps',
          sets: 3,
          minSets: 3,
          minTarget: 8,
          maxTarget: 10,
          perSide: true,
          loadHint: '12,5–15 kg',
          defaultKg: 12.5,
          stepKg: 2.5,
          tempo: '2-2-2-0',
          rir: 'RIR 2–3',
          restSec: 0,
          autoRest: false,
          restLabel: 'En pausa A1',
          note: 'Polea a altura del esternón, pies firmes. Extendé brazos 2 seg resistiendo la rotación sin dar pasos laterales.',
          cues: c(
            'polea a la altura del esternón, costillas abajo y pies firmes.',
            'extendé brazos al frente y sostené 2 seg resistiendo el giro.',
            'no gires pelvis ni eleves hombros.'
          ),
          swaps: [
            {
              name: 'Deadbug Controlado',
              type: 'bodyweight_reps',
              sets: 3,
              minSets: 3,
              minTarget: 8,
              maxTarget: 12,
              perSide: true,
              loadHint: 'Peso corporal',
              defaultKg: 0,
              stepKg: 0
            }
          ]
        },
        {
          id: 'B1',
          name: 'Prensa de Piernas 45°',
          tag: 'Pierna concéntrica · hasta 90°',
          type: 'weighted_reps',
          sets: 3,
          minSets: 3,
          minTarget: 8,
          maxTarget: 10,
          perSide: false,
          loadHint: '120–130 kg',
          defaultKg: 120,
          stepKg: 5,
          tempo: '2-0-X-0',
          rir: 'RIR 2–3',
          restSec: 120,
          autoRest: true,
          restLabel: '2:00',
          note: 'Regla anti-DOMS: bajá controlado hasta 90° de rodilla (sin enterrar al pecho) y empujá fuerte. Hacé B2 en la pausa.',
          cues: c(
            'pies simétricos en la plataforma y pelvis completamente apoyada.',
            'descendé hasta 90° y empujá fuerte desde todo el pie.',
            'no despegues el sacro ni colapses rodillas hacia adentro.'
          ),
          swaps: [
            {
              name: 'Belt Squat / Sentadilla al Cajón (90°)',
              type: 'weighted_reps',
              sets: 3,
              minSets: 3,
              minTarget: 8,
              maxTarget: 10,
              perSide: false,
              loadHint: 'Carga moderada hasta 90° sin rebote',
              defaultKg: 60,
              stepKg: 5
            },
            {
              name: 'Hack Squat Controlada (90°)',
              type: 'weighted_reps',
              sets: 3,
              minSets: 3,
              minTarget: 8,
              maxTarget: 10,
              perSide: false,
              loadHint: 'Hasta 90° sin rebote',
              defaultKg: 80,
              stepKg: 5
            }
          ]
        },
        {
          id: 'B2',
          name: 'Tibialis Raise en Pared',
          tag: 'Blindaje rodilla/tobillo · en pausa B1',
          type: 'bodyweight_reps',
          sets: 3,
          minSets: 3,
          minTarget: 15,
          maxTarget: 20,
          perSide: false,
          loadHint: 'Peso corporal (pies a 40–50 cm de pared)',
          defaultKg: 0,
          stepKg: 0,
          tempo: '2-0-1-2',
          rir: 'RIR 1–2',
          restSec: 0,
          autoRest: false,
          restLabel: 'En pausa B1',
          note: 'Pausa 2 seg arriba llevando las puntas de los pies hacia las tibias.',
          cues: c(
            'espalda apoyada en pared y talones adelantados 40–50 cm.',
            'elevá puntas al máximo, pausá 2 seg y bajá controlado.',
            'no rebotes ni gires los tobillos.'
          )
        },
        {
          id: 'C1',
          name: 'Remo con Barra (torso a 45°)',
          tag: 'Tracción horizontal',
          type: 'weighted_reps',
          sets: 3,
          minSets: 3,
          minTarget: 8,
          maxTarget: 10,
          perSide: false,
          loadHint: '75–80 kg totales (30 kg/lado + barra)',
          defaultKg: 75,
          stepKg: 2.5,
          tempo: '2-0-X-1',
          rir: 'RIR 2',
          restSec: 120,
          autoRest: true,
          restLabel: '2:00',
          note: 'Abdomen firme; traccioná hacia el ombligo sin dar tirones lumbares.',
          cues: c(
            'bisagra de cadera estable a 45° y barra cerca de los muslos.',
            'llevá los codos atrás hacia el ombligo y pausá 1 seg.',
            'no redondees lumbares ni encogas trapecios.'
          ),
          swaps: [
            {
              name: 'Remo en Polea Baja Neutro',
              type: 'weighted_reps',
              sets: 3,
              minSets: 3,
              minTarget: 8,
              maxTarget: 10,
              perSide: false,
              loadHint: '70–75 kg',
              defaultKg: 70,
              stepKg: 5
            },
            {
              name: 'Remo Unilateral con Mancuerna',
              type: 'weighted_reps',
              sets: 3,
              minSets: 3,
              minTarget: 10,
              maxTarget: 12,
              perSide: true,
              loadHint: '30–32 kg/mano',
              defaultKg: 30,
              stepKg: 2
            }
          ]
        },
        {
          id: 'D1',
          name: 'Hip Thrust en Máquina',
          tag: 'Extensión de cadera en acortamiento',
          type: 'weighted_reps',
          sets: 3,
          minSets: 3,
          minTarget: 8,
          maxTarget: 10,
          perSide: false,
          loadHint: '90–95 kg',
          defaultKg: 90,
          stepKg: 5,
          tempo: '2-0-X-2',
          rir: 'RIR 2',
          restSec: 90,
          autoRest: true,
          restLabel: '1:30',
          note: 'Empuje explosivo y 2 segundos de contracción isométrica máxima arriba.',
          cues: c(
            'escápulas apoyadas, pies firmes y mentón levemente recogido.',
            'extendé cadera fuerte y sostené 2 seg arriba en retroversión pélvica.',
            'no hiperextiendas la zona lumbar.'
          ),
          swaps: [
            {
              name: 'Hip Thrust con Barra Olímpica',
              type: 'weighted_reps',
              sets: 3,
              minSets: 3,
              minTarget: 8,
              maxTarget: 10,
              perSide: false,
              loadHint: '70–75 kg totales',
              defaultKg: 75,
              stepKg: 5
            },
            {
              name: 'Back Extension 45° Énfasis Glúteo',
              type: 'weighted_reps',
              sets: 3,
              minSets: 3,
              minTarget: 10,
              maxTarget: 12,
              perSide: false,
              loadHint: 'Disco 10–15 kg, pausa 2s arriba',
              defaultKg: 10,
              stepKg: 2.5
            }
          ]
        },
        {
          id: 'E1',
          name: "Caminata de Granjero (Farmer's Walk)",
          tag: 'Agarre, trapecio y core axial',
          type: 'weighted_seconds',
          sets: 3,
          minSets: 3,
          minTarget: 35,
          maxTarget: 40,
          perSide: false,
          loadHint: '28–30 kg/mano',
          defaultKg: 28,
          stepKg: 2,
          tempo: 'Postura alta',
          rir: 'RIR 2',
          restSec: 60,
          autoRest: true,
          restLabel: '1:00',
          note: 'Caminá erguido 35–40 seg sin balancearte; hombros lejos de las orejas y respiración corta firme.',
          cues: c(
            'tomá las mancuernas con agarre centrado, pecho alto y abdomen firme.',
            'pasos cortos y controlados durante 35–40 seg continuos.',
            'no dejes caer los hombros hacia adelante ni quiebres la cintura.'
          ),
          workTimer: {
            label: '▶ 40s serie',
            segs: [{ l: "Farmer's Walk — postura alta", s: 40, c: 'c' }]
          }
        }
      ],
      optionalArms: []
    },
    M: {
      title: 'MIÉRCOLES · Chasis Multidireccional',
      heading: 'Tracción vertical, hombro y rotación',
      objective: 'Estímulo multiplanar y estabilidad sin daño excéntrico residual antes de Taekwondo el jueves.',
      core: [
        {
          id: 'A1',
          name: 'Dominadas Pronas/Neutras',
          tag: 'Tracción vertical · rango completo',
          type: 'bodyweight_reps',
          sets: 4,
          minSets: 4,
          minTarget: 6,
          maxTarget: 8,
          perSide: false,
          loadHint: 'Peso corporal',
          defaultKg: 0,
          stepKg: 0,
          tempo: '2-1-X-1',
          rir: 'RIR 2',
          restSec: 90,
          autoRest: true,
          restLabel: '1:30',
          note: 'Iniciá cada repetición deprimiendo escápulas y controlá 1 seg abajo sin soltar el hombro. Hacé A2 en la pausa (primeras 3 series).',
          cues: c(
            'agarre neutro o prono, abdomen firme y piernas ligeramente adelante.',
            'deprimí escápulas, llevá el pecho a la barra y bajá en 2 seg.',
            'no balancees las piernas ni encogas el cuello.'
          ),
          swaps: [
            {
              name: 'Jalón al Pecho Toma Estrecha',
              type: 'weighted_reps',
              sets: 4,
              minSets: 4,
              minTarget: 8,
              maxTarget: 10,
              perSide: false,
              loadHint: '60–65 kg (11–12 placas)',
              defaultKg: 60,
              stepKg: 5
            },
            {
              name: 'Dominadas Asistidas con Banda',
              type: 'bodyweight_reps',
              sets: 4,
              minSets: 4,
              minTarget: 6,
              maxTarget: 8,
              perSide: false,
              loadHint: 'Peso corporal + banda fina',
              defaultKg: 0,
              stepKg: 0
            }
          ]
        },
        {
          id: 'A2',
          name: 'Copenhagen Plank Isométrico',
          tag: 'Aductores · en pausa de A1',
          type: 'isometric_seconds',
          sets: 3,
          minSets: 3,
          minTarget: 20,
          maxTarget: 25,
          perSide: true,
          loadHint: 'Peso corporal (rodilla o tobillo en banco)',
          defaultKg: 0,
          stepKg: 0,
          tempo: 'Isométrico',
          rir: 'RIR 2',
          restSec: 0,
          autoRest: false,
          restLabel: 'En pausa A1',
          note: 'Isometría analgésica y de fuerza tendinosa para patear alto el jueves sin agujetas.',
          cues: c(
            'codo debajo del hombro y pierna superior apoyada en el banco.',
            'mantené línea recta cabeza-cadera-pie durante 20–25 seg por lado.',
            'no dejes caer la cadera ni sobrecargues el hombro de apoyo.'
          ),
          workTimer: {
            label: '▶ 25s Izq / Der',
            segs: [
              { l: 'Copenhagen — Lado Izquierdo', s: 25, c: 'c' },
              { l: 'Cambiar de lado', s: 5 },
              { l: 'Copenhagen — Lado Derecho', s: 25, c: 'c' }
            ]
          }
        },
        {
          id: 'B1',
          name: 'Press Militar con Mancuernas Sentado (30°)',
          tag: 'Empuje vertical en plano escapular',
          type: 'weighted_reps',
          sets: 3,
          minSets: 3,
          minTarget: 8,
          maxTarget: 10,
          perSide: false,
          loadHint: '18–20 kg/mancuerna',
          defaultKg: 18,
          stepKg: 2,
          tempo: '2-1-X-0',
          rir: 'RIR 2',
          restSec: 90,
          autoRest: true,
          restLabel: '1:30',
          note: 'Codos 30° hacia adelante en plano escapular y agarre neutro o semipronado; extendé completo arriba.',
          cues: c(
            'mancuernas en plano escapular (30° adelante) y antebrazos verticales.',
            'empujá arriba dejando rotar libremente la escápula.',
            'no arquees la espalda baja al bloquear.'
          ),
          swaps: [
            {
              name: 'Landmine Press Unilateral de Pie',
              type: 'weighted_reps',
              sets: 3,
              minSets: 3,
              minTarget: 8,
              maxTarget: 10,
              perSide: true,
              loadHint: 'Barra + 15–20 kg',
              defaultKg: 15,
              stepKg: 2.5
            },
            {
              name: 'Press Inclinado Alto 60° con Mancuernas',
              type: 'weighted_reps',
              sets: 3,
              minSets: 3,
              minTarget: 8,
              maxTarget: 10,
              perSide: false,
              loadHint: '20–22 kg/mano agarre neutro',
              defaultKg: 20,
              stepKg: 2
            }
          ]
        },
        {
          id: 'C1',
          name: 'Step-Up Alto con Mancuernas',
          tag: 'Fuerza monopodal concéntrica',
          type: 'weighted_reps',
          sets: 3,
          minSets: 3,
          minTarget: 6,
          maxTarget: 8,
          perSide: true,
          loadHint: '12–14 kg/mano (cajón a altura de rodilla)',
          defaultKg: 12,
          stepKg: 2,
          tempo: '2-0-X-0',
          rir: 'RIR 2–3',
          restSec: 90,
          autoRest: true,
          restLabel: '1:30',
          note: 'Empujá explosivo con la pierna de arriba sin impulsarte con el pie de abajo; bajá controlado.',
          cues: c(
            'pie completo apoyado en el cajón y rodilla alineada con el 2° dedo.',
            'empujá el cajón rápido desde el glúteo/cuádriceps y bajá en 2 seg.',
            'no rebotes con la pierna trasera ni colapses la rodilla hacia adentro.'
          ),
          swaps: [
            {
              name: 'Prensa Unilateral Explosiva (hasta 90°)',
              type: 'weighted_reps',
              sets: 3,
              minSets: 3,
              minTarget: 8,
              maxTarget: 10,
              perSide: true,
              loadHint: '50–60 kg',
              defaultKg: 50,
              stepKg: 5
            },
            {
              name: 'Split Squat Isométrico Corto (o Sled Push)',
              type: 'isometric_seconds',
              sets: 3,
              minSets: 3,
              minTarget: 20,
              maxTarget: 25,
              perSide: true,
              loadHint: 'Peso corporal · sin bajada profunda',
              defaultKg: 0,
              stepKg: 0
            }
          ]
        },
        {
          id: 'D1',
          name: 'Face Pull en Polea',
          tag: 'Salud posterior del hombro · → D2',
          type: 'weighted_reps',
          sets: 3,
          minSets: 3,
          minTarget: 12,
          maxTarget: 15,
          perSide: false,
          loadHint: '30–35 kg',
          defaultKg: 30,
          stepKg: 5,
          tempo: '2-0-1-2',
          rir: 'RIR 1–2',
          restSec: 0,
          autoRest: false,
          restLabel: '0s → D2',
          note: 'Ejecución limpia clásica: tirá la soga hacia la frente abriendo codos y sostené 2 seg atrás. Pasá directo a D2.',
          cues: c(
            'polea a la altura de la frente, pecho abierto y escápulas bajas.',
            'tirá separando la soga hacia las orejas y sostené 2 seg.',
            'no encogas trapecios superiores ni inclines el torso hacia atrás.'
          ),
          swaps: [
            {
              name: 'Pájaros con Mancuernas en Banco Inclinado',
              type: 'weighted_reps',
              sets: 3,
              minSets: 3,
              minTarget: 12,
              maxTarget: 15,
              perSide: false,
              loadHint: '6–8 kg/mano',
              defaultKg: 6,
              stepKg: 1
            }
          ]
        },
        {
          id: 'D2',
          name: 'Leñador (Woodchopper) en Polea',
          tag: 'Potencia rotacional · Dollyo Chagi',
          type: 'weighted_reps',
          sets: 3,
          minSets: 3,
          minTarget: 8,
          maxTarget: 10,
          perSide: true,
          loadHint: '15–20 kg',
          defaultKg: 15,
          stepKg: 2.5,
          tempo: '2-0-X-1',
          rir: 'RIR 2',
          restSec: 60,
          autoRest: true,
          restLabel: '1:00',
          note: 'Giro explosivo iniciado desde el pivote del pie atrasado y la cadera; volvé en 2 seg controlados.',
          cues: c(
            'postura atlética de combate, polea media y pie trasero libre para pivotar.',
            'rotá cadera y tronco juntos en bloque con velocidad controlada.',
            'no gires solo desde la zona lumbar.'
          )
        },
        {
          id: 'E1',
          name: 'Suitcase Carry (una mano)',
          tag: 'Anti-inclinación · oblicuos y flancos',
          type: 'weighted_seconds',
          sets: 3,
          minSets: 3,
          minTarget: 30,
          maxTarget: 30,
          perSide: true,
          loadHint: '24–28 kg/mano',
          defaultKg: 24,
          stepKg: 2,
          tempo: 'Vertical estricto',
          rir: 'RIR 2',
          restSec: 60,
          autoRest: true,
          restLabel: '1:00',
          note: 'Caminá 30 seg por lado manteniendo los hombros 100% nivelados sin inclinarte hacia la carga.',
          cues: c(
            'mancuerna o kettlebell en una sola mano, brazo libre alejado del cuerpo.',
            'caminá recto 30 seg por mano activando el oblicuo opuesto.',
            'no dejes caer el hombro cargado ni compenses hacia el lado libre.'
          ),
          workTimer: {
            label: '▶ 30s Der / Izq',
            segs: [
              { l: 'Suitcase Carry — Mano Derecha', s: 30, c: 'c' },
              { l: 'Cambiar de mano', s: 5 },
              { l: 'Suitcase Carry — Mano Izquierda', s: 30, c: 'c' }
            ]
          }
        }
      ],
      optionalArms: []
    },
    V: {
      title: 'VIERNES · Pierna en Rango Largo',
      heading: 'Cadena posterior y empuje/tracción',
      objective: 'Tensión mecánica en máximo estiramiento aprovechando 72–96 hs libres antes del Taekwondo del martes.',
      core: [
        {
          id: 'A1',
          name: 'Peso Muerto Rumano con Barra (RDL)',
          tag: 'Isquiotibiales en rango largo',
          type: 'weighted_reps',
          sets: 4,
          minSets: 3,
          minTarget: 8,
          maxTarget: 10,
          perSide: false,
          loadHint: '65–70 kg totales (22,5–25 kg/lado + barra 20 kg)',
          defaultKg: 65,
          stepKg: 2.5,
          tempo: '3-1-1-0',
          rir: 'RIR 2',
          restSec: 120,
          autoRest: true,
          restLabel: '2:00',
          note: 'Rodillas desbloqueadas fijas, cadera bien atrás y pausa 1 seg en máximo estiramiento sin redondear lumbares.',
          cues: c(
            'barra pegada a los muslos, escápulas activas y columna neutra.',
            'empujá la cadera atrás en 3 seg, pausá 1 seg donde tiran los isquios y subí apretando glúteos.',
            'no bajes más allá de tu movilidad lumbar ni flexiones de más las rodillas.'
          ),
          swaps: [
            {
              name: 'RDL con Mancuernas',
              type: 'weighted_reps',
              sets: 4,
              minSets: 3,
              minTarget: 8,
              maxTarget: 10,
              perSide: false,
              loadHint: '28–32 kg/mano',
              defaultKg: 28,
              stepKg: 2
            },
            {
              name: 'Extensión de Cadera 45° (carga en isquios)',
              type: 'weighted_reps',
              sets: 3,
              minSets: 3,
              minTarget: 10,
              maxTarget: 12,
              perSide: false,
              loadHint: 'Disco 10–15 kg',
              defaultKg: 10,
              stepKg: 2.5
            }
          ]
        },
        {
          id: 'B1',
          name: 'Sentadilla Búlgara en Rango Completo',
          tag: 'Fuerza unilateral · estiramiento psoas',
          type: 'weighted_reps',
          sets: 3,
          minSets: 3,
          minTarget: 8,
          maxTarget: 10,
          perSide: true,
          loadHint: '12–14 kg/mano',
          defaultKg: 12,
          stepKg: 2,
          tempo: '3-1-1-0',
          rir: 'RIR 1–2',
          restSec: 90,
          autoRest: true,
          restLabel: '1:30',
          note: 'Torso inclinado 15°, bajá profundo en 3 seg. Hacé Vuelos Laterales (B2) en el medio de la pausa.',
          cues: c(
            'pie delantero firme completo, torso inclinado 15° y pelvis estable.',
            'bajá en 3 seg buscando profundidad limpia y empujá el piso.',
            'no colapses la rodilla delantera ni rebotes en el fondo.'
          ),
          swaps: [
            {
              name: 'Zancada Fija Profunda',
              type: 'weighted_reps',
              sets: 3,
              minSets: 3,
              minTarget: 8,
              maxTarget: 10,
              perSide: true,
              loadHint: '12–14 kg/mano',
              defaultKg: 12,
              stepKg: 2
            },
            {
              name: 'Prensa Unilateral Profunda',
              type: 'weighted_reps',
              sets: 3,
              minSets: 3,
              minTarget: 10,
              maxTarget: 12,
              perSide: true,
              loadHint: '50–60 kg',
              defaultKg: 50,
              stepKg: 5
            }
          ]
        },
        {
          id: 'B2',
          name: 'Vuelo Lateral con Mancuernas',
          tag: 'Deltoides lateral · en pausa de B1',
          type: 'weighted_reps',
          sets: 3,
          minSets: 3,
          minTarget: 12,
          maxTarget: 15,
          perSide: false,
          loadHint: '8–10 kg/mano',
          defaultKg: 8,
          stepKg: 1,
          tempo: '2-0-1-1',
          rir: 'RIR 1–2',
          restSec: 0,
          autoRest: false,
          restLabel: 'En pausa B1',
          note: 'Rango completo sin impulso mientras descansan las piernas de la Búlgara.',
          cues: c(
            'mancuernas al costado y hombros bajos lejos de las orejas.',
            'elevá hasta la línea del hombro y bajá controlado en 2 seg.',
            'no balancees el torso ni encogas trapecios.'
          )
        },
        {
          id: 'C1',
          name: 'Press Inclinado con Mancuernas (30°)',
          tag: 'Empuje inclinado · alterná con C2',
          type: 'weighted_reps',
          sets: 3,
          minSets: 3,
          minTarget: 8,
          maxTarget: 10,
          perSide: false,
          loadHint: '24–26 kg/mancuerna',
          defaultKg: 24,
          stepKg: 2,
          tempo: '3-1-X-0',
          rir: 'RIR 2',
          restSec: 30,
          autoRest: false,
          restLabel: '30s → C2',
          note: 'Rango profundo abriendo pectoral; descansá 30 seg y pasá a Remo Unilateral (C2).',
          cues: c(
            'banco a 30°, escápulas apoyadas y pies firmes en el piso.',
            'bajá en 3 seg, pausá 1 seg abajo y empujá arriba con control.',
            'no abras codos ni despegues los hombros del banco.'
          ),
          swaps: [
            {
              name: 'Press Inclinado Barra / Multipower (30°)',
              type: 'weighted_reps',
              sets: 3,
              minSets: 3,
              minTarget: 8,
              maxTarget: 10,
              perSide: false,
              loadHint: '60–65 kg totales',
              defaultKg: 60,
              stepKg: 2.5
            }
          ]
        },
        {
          id: 'C2',
          name: 'Remo Unilateral con Mancuerna',
          tag: 'Tracción + anti-rotación',
          type: 'weighted_reps',
          sets: 3,
          minSets: 3,
          minTarget: 8,
          maxTarget: 10,
          perSide: true,
          loadHint: '28–30 kg/mano',
          defaultKg: 28,
          stepKg: 2,
          tempo: '2-0-1-1',
          rir: 'RIR 1–2',
          restSec: 90,
          autoRest: true,
          restLabel: '1:30',
          note: 'Apoyate firme en el banco y llevá la mancuerna hacia la cadera sin rotar el tronco.',
          cues: c(
            'mano y rodilla apoyadas en banco, columna neutra paralela al suelo.',
            'tirá el codo hacia atrás/cadera y sostené 1 seg arriba.',
            'no gires el torso para levantar más peso.'
          ),
          swaps: [
            {
              name: 'Remo en Polea Baja Neutro',
              type: 'weighted_reps',
              sets: 3,
              minSets: 3,
              minTarget: 8,
              maxTarget: 10,
              perSide: false,
              loadHint: '70 kg',
              defaultKg: 70,
              stepKg: 5
            },
            {
              name: 'Jalón al Pecho Toma Estrecha',
              type: 'weighted_reps',
              sets: 3,
              minSets: 3,
              minTarget: 8,
              maxTarget: 10,
              perSide: false,
              loadHint: '60–65 kg',
              defaultKg: 60,
              stepKg: 5
            }
          ]
        },
        {
          id: 'D1',
          name: 'Curl Femoral Acostado',
          tag: 'Flexión rodilla · superserie → D2',
          type: 'weighted_reps',
          sets: 3,
          minSets: 3,
          minTarget: 10,
          maxTarget: 12,
          perSide: false,
          loadHint: '40 kg (8 placas)',
          defaultKg: 40,
          stepKg: 5,
          tempo: '3-0-1-1',
          rir: 'RIR 1',
          restSec: 0,
          autoRest: false,
          restLabel: '0s → D2',
          note: 'Pelvis pegada al tapizado y bajada lenta en 3 seg. Pasá directo a Elevación de Talones (D2).',
          cues: c(
            'pelvis fija contra el banco y rodillas apenas por fuera del borde.',
            'flexioná explosivo y controlá la bajada en 3 seg completos.',
            'no levantes la cola al subir.'
          ),
          swaps: [
            {
              name: 'Curl Femoral Sentado',
              type: 'weighted_reps',
              sets: 3,
              minSets: 3,
              minTarget: 10,
              maxTarget: 12,
              perSide: false,
              loadHint: '40–45 kg',
              defaultKg: 40,
              stepKg: 5
            }
          ]
        },
        {
          id: 'D2',
          name: 'Elevación de Talones (Gemelos / Sóleo)',
          tag: 'Tobillo y tendón de Aquiles',
          type: 'weighted_reps',
          sets: 3,
          minSets: 3,
          minTarget: 15,
          maxTarget: 20,
          perSide: false,
          loadHint: '30–35 kg',
          defaultKg: 30,
          stepKg: 5,
          tempo: '2-2-1-1',
          rir: 'RIR 1',
          restSec: 60,
          autoRest: true,
          restLabel: '1:00',
          note: '2 segundos de pausa abajo en máximo estiramiento del tendón de Aquiles, sin rebotar.',
          cues: c(
            'metatarsos firmes en plataforma y rodillas desbloqueadas.',
            'subí completo, pausá 1 seg arriba y estirás 2 seg abajo.',
            'no rebotes en el fondo ni gires los tobillos.'
          )
        }
      ],
      optionalArms: [
        {
          id: 'E1',
          name: 'Curl de Bíceps con Mancuernas',
          tag: 'Opcional viernes · superserie → E2',
          type: 'weighted_reps',
          sets: 2,
          minSets: 2,
          minTarget: 10,
          maxTarget: 12,
          perSide: false,
          loadHint: '8–9 kg/mano',
          defaultKg: 8,
          stepKg: 1,
          tempo: '2-0-1-1',
          rir: 'RIR 1',
          restSec: 0,
          autoRest: false,
          restLabel: '0s → E2',
          note: 'Codos pegados al torso, sin balanceo. Pasá directo a Tríceps (E2).',
          cues: c(
            'brazos al costado del cuerpo y hombros quietos.',
            'flexioná controlado y bajá en 2 seg.',
            'no adelantes los codos ni uses impulso.'
          )
        },
        {
          id: 'E2',
          name: 'Extensión de Tríceps en Polea',
          tag: 'Opcional viernes · superserie',
          type: 'weighted_reps',
          sets: 2,
          minSets: 2,
          minTarget: 10,
          maxTarget: 12,
          perSide: false,
          loadHint: '40 kg (8 placas)',
          defaultKg: 40,
          stepKg: 5,
          tempo: '2-0-1-1',
          rir: 'RIR 1',
          restSec: 60,
          autoRest: true,
          restLabel: '1:00',
          note: 'Codos pegados al cuerpo; tomá solo 5 minutos con E1+E2.',
          cues: c(
            'codos fijos al costado del torso y polea alta.',
            'extendé completo abajo y subí controlado hasta 90°.',
            'no abras codos ni arquees la espalda.'
          )
        }
      ]
    }
  };

  const warm = [
    ['Activación Termogénica', '2 min', 120, 'Bicicleta fija o remo ergómetro a ritmo suave y progresivo.'],
    ['Hombros y Columna Torácica', '2 min', 120, 'Band Pull-Apart (12 horizontales + 8 diagonales) + Rotación torácica de pie apoyado en rack (6/lado) + Scapular Push-Up en banco o pared (10 reps).'],
    ['Cadera y Tobillo', '2 min', 120, '90/90 Hip Switch sentado (5 transiciones/lado) + Leg Swings agarrado al rack (8 frontales + 8 laterales por pierna) + Elevaciones rápidas controladas de talón (15 reps, sin salto).']
  ];

  const preClassActivation = {
    title: 'Activación Express Pre-TKD / Pre-Entreno (4 min)',
    desc: 'Para llegar temprano al Dojang o activarte sin tirar colchoneta ni hacer saltos.',
    totalSec: 240,
    steps: [
      '90/90 Hip Switch activo (60s)',
      'Leg Swings frontales sagitales (50s)',
      'Leg Swings laterales Yop Chagi (50s)',
      'Elevaciones rápidas controladas de talón sin salto (30s)',
      'Movilidad de hombro + respiración nasal (50s)'
    ],
    segs: [
      { l: '90/90 Hip Switch activo', s: 60, c: 'r' },
      { l: 'Leg Swings frontales', s: 50, c: 'c' },
      { l: 'Leg Swings laterales (Yop Chagi)', s: 50, c: 'c' },
      { l: 'Elevaciones rápidas de talón (sin salto)', s: 30, c: 'c' },
      { l: 'Movilidad de hombro + respiración nasal', s: 50, c: 'r' }
    ]
  };

  const pnf = [
    ['Couch Stretch Activo', '2 ciclos/lado', 'Psoas y recto femoral. Contraé glúteo 5s, relajá y avanzá cadera 25s (2 ciclos por lado).', c('rodilla trasera acolchada, pelvis en retroversión y torso erguido.', 'contraé 5 seg, relajá y avanzá rango sin rebote.', 'no arquees lumbar ni fuerces rodilla.')],
    ['Posición de Rana / Frog Stretch', '3 ciclos', 'Aductores para Yop Chagi / Dollyo Chagi. Empujá con rodillas hacia adentro 5s y relajá deslizando cadera atrás 25s (3 ciclos).', c('rodillas abiertas, tibias paralelas y codos apoyados.', 'contraé aductores 5 seg, relajá 25 seg y profundizá.', 'no colapses lumbar ni fuerces cadera.')],
    ['Isquiotibiales con Contracción de Talón', '2 ciclos/lado', 'Pierna apoyada en cajón o espaldera. Clavar talón 5s, relajar y plegar desde la cadera 25s (2 ciclos/lado).', c('pierna extendida, talón activo y espalda neutra.', 'contraé talón 5 seg, relajá y acercá el torso.', 'no redondees lumbares ni rebotes.')],
    ['90/90 Inclinado hacia Adelante', '45s/lado', 'Glúteo medio y piramidal: pecho alto inclinado hacia la tibia delantera.', c('pelvis estable en 90/90 y pecho hacia la tibia.', 'respirá lento ganando rango posterior.', 'no levantes el glúteo ni tuerzas la rodilla.')],
    ['Elevación Isométrica Yop Chagi', '2 × 10s/lado', 'Pie en soporte lateral: intentá despegar el pie hacia el techo 10s y relajá 10s.', c('apoyo estable, cadera neutra y pierna en rango final.', 'contraé elevando 10 seg y relajá otros 10 seg.', 'no compenses con lumbar ni gires pelvis.')],
    ['Sóleo y Aquiles con Carga', '45s/lado', 'Estocada profunda en suelo plano con carga sobre la rodilla adelantada, avanzando rodilla sin despegar talón.', c('estocada profunda en suelo plano, talón apoyado y carga sobre rodilla adelantada.', 'avanzá la rodilla por delante de los dedos sin despegar el talón y sostené 45s.', 'no despegues el talón ni colapses el arco del pie.')]
  ];

  const getPnfSeq = idx => {
    const i = Number(idx);
    const sides = ['Izquierda', 'Derecha'];
    if (i === 3 || i === 5) {
      return [{ l: 'Izquierda · sostener', s: 45, c: 'r' }, { l: 'Cambiar de lado', s: 5 }, { l: 'Derecha · sostener', s: 45, c: 'r' }];
    }
    if (i === 4) {
      return sides.flatMap((side, j) => [
        ...Array.from({ length: 2 }, (_, n) => [
          { l: `${side} ${n + 1}/2 — ELEVAR`, s: 10, c: 'c' },
          { l: `${side} ${n + 1}/2 — RELAJAR`, s: 10, c: 'r' }
        ]).flat(),
        ...(j === 0 ? [{ l: 'Cambiar de lado', s: 5 }] : [])
      ]);
    }
    if (i === 1) {
      return Array.from({ length: 3 }, (_, n) => [
        { l: `Rana ${n + 1}/3 — CONTRAER`, s: 5, c: 'c' },
        { l: `Rana ${n + 1}/3 — RELAJAR`, s: 25, c: 'r' }
      ]).flat();
    }
    return sides.flatMap((side, j) => [
      ...Array.from({ length: 2 }, (_, n) => [
        { l: `${side} ${n + 1}/2 — CONTRAER`, s: 5, c: 'c' },
        { l: `${side} ${n + 1}/2 — RELAJAR`, s: 25, c: 'r' }
      ]).flat(),
      ...(j === 0 ? [{ l: 'Cambiar de lado', s: 5 }] : [])
    ]);
  };

  const timer = (() => {
    let state = null;
    let interval = null;
    let wake = null;
    let ctx = null;
    const listeners = new Set();

    const notify = ev => listeners.forEach(fn => {
      try { fn(ev, getState()); } catch {}
    });

    const audio = (frequency = 880, duration = 0.16, gain = 0.75, wave = 'triangle') => {
      try {
        const C = window.AudioContext || window.webkitAudioContext;
        if (!C) return;
        ctx = ctx || new C();
        if (ctx.state === 'suspended') ctx.resume();
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = wave;
        o.connect(g);
        g.connect(ctx.destination);
        o.frequency.value = frequency;
        g.gain.setValueAtTime(gain, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
        o.start();
        o.stop(ctx.currentTime + duration);
      } catch {}
    };

    const finishTone = () => {
      [0, 550].forEach(offset => {
        setTimeout(() => audio(880, 0.16, 0.78, 'triangle'), offset);
        setTimeout(() => audio(1046, 0.16, 0.78, 'triangle'), offset + 150);
        setTimeout(() => audio(1318, 0.24, 0.8, 'triangle'), offset + 300);
      });
    };

    const getState = () => {
      if (!state) return null;
      const seg = state.segs[state.i] || { l: '', s: 1 };
      const remMs = state.paused ? state.remaining : state.end - Date.now();
      const left = Math.max(0, Math.ceil(remMs / 1000));
      const overtime = !state.paused && remMs < -1000 ? Math.floor(Math.abs(remMs) / 1000) : 0;
      const total = Math.max(1, seg.s);
      const progress = Math.min(100, Math.max(0, ((total - left) / total) * 100));
      return {
        running: true,
        paused: state.paused,
        left,
        overtime,
        total,
        progress,
        label: seg.l,
        color: seg.c || '',
        stepIndex: state.i + 1,
        stepCount: state.segs.length,
        next: state.meta?.next || ''
      };
    };

    const stop = () => {
      if (interval) clearInterval(interval);
      interval = null;
      state = null;
      if (wake) {
        wake.release().catch(() => {});
        wake = null;
      }
      notify('stop');
    };

    const run = (segs, meta = {}) => {
      stop();
      if (!segs?.length) return;
      state = {
        segs,
        meta,
        i: 0,
        end: Date.now() + segs[0].s * 1000,
        last: 0,
        paused: false,
        remaining: 0
      };
      audio(740, 0.1, 0.4, 'triangle');
      navigator.wakeLock?.request('screen').then(x => { wake = x; }).catch(() => {});
      notify('start');
      interval = setInterval(() => {
        if (!state || state.paused) return;
        const left = Math.ceil((state.end - Date.now()) / 1000);
        if (left > 0 && left <= 3 && left !== state.last) {
          audio(660, 0.1, 0.55, 'triangle');
          navigator.vibrate?.(80);
        }
        state.last = left;
        if (left <= 0) {
          state.i++;
          if (state.i >= state.segs.length) {
            finishTone();
            navigator.vibrate?.([400, 120, 400, 120, 700]);
            const finishedMeta = state.meta;
            stop();
            notify('finish', finishedMeta);
            return;
          }
          state.end = Date.now() + state.segs[state.i].s * 1000;
          state.last = 0;
          navigator.vibrate?.(220);
          audio(state.segs[state.i]?.c === 'c' ? 1046 : 784, 0.16, 0.7, 'triangle');
        }
        notify('tick');
      }, 200);
    };

    const adjust = seconds => {
      if (!state) return;
      if (state.paused) {
        state.remaining = Math.max(1000, state.remaining + seconds * 1000);
      } else {
        state.end = Math.max(Date.now() + 1000, state.end + seconds * 1000);
      }
      notify('tick');
    };

    const pause = () => {
      if (!state || state.paused) return;
      state.remaining = Math.max(0, state.end - Date.now());
      state.paused = true;
      notify('tick');
    };

    const resume = () => {
      if (!state || !state.paused) return;
      state.end = Date.now() + state.remaining;
      state.paused = false;
      notify('tick');
    };

    const togglePause = () => {
      if (!state) return;
      if (state.paused) resume();
      else pause();
    };

    const skip = () => {
      if (!state) return;
      state.i++;
      if (state.i >= state.segs.length) {
        stop();
        return;
      }
      state.paused = false;
      state.end = Date.now() + state.segs[state.i].s * 1000;
      state.last = 0;
      notify('tick');
    };

    const subscribe = fn => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    };

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && state && (!wake || wake.released)) {
        navigator.wakeLock?.request('screen').then(x => { wake = x; }).catch(() => {});
      }
    });

    return { run, stop, pause, resume, togglePause, adjust, skip, getState, subscribe, audio };
  })();

  const nutrition = {
    A: {
      name: 'Día A · Gym',
      short: 'Gym',
      kcal: 2250,
      p: 175,
      c: 225,
      g: 72,
      rule: 'Hoy Gym 18:30 hs: 35% de carbos hasta el mediodía y 65% entre merienda pre-entreno (16:45 hs) y cena (20:30 hs).'
    },
    B: {
      name: 'Día B · Taekwondo',
      short: 'TKD 20 hs',
      kcal: 2300,
      p: 175,
      c: 240,
      g: 71,
      rule: 'Hoy Taekwondo 20:00 hs: merienda liviana a las 17:00 hs + disparador rápido a las 19:15 hs + cena con 85g arroz / 340g papa.'
    },
    C: {
      name: 'Día C · Descanso',
      short: 'Descanso',
      kcal: 1920,
      p: 175,
      c: 135,
      g: 76,
      rule: 'Hoy Descanso (ventana lipolítica troncal): mitad de almidones que en la semana, proteína alta y doble verdura.'
    }
  };

  const mealData = {
    breakfast: {
      name: 'Desayuno',
      time: '08:00–09:30 hs',
      opts: [
        ['Clásico Salado Argentino', ['2 huevos enteros grandes + 3 claras (o 3 huevos si reducís 30 g de queso).', 'Queso Por Salut Light o Jamón Cocido Natural Magro: 60 g.', 'Pan Integral, Francés o Árabe: {{pan}}.', 'Fruta fresca: 1 mandarina, naranja chica o kiwi (~100 g).', 'Mate, café negro o cortado con 50 ml de leche descremada.']],
        ['Bowl o Pancake Proteico', ['Avena arrollada: {{avena}} en seco.', 'Whey Protein: 1 scoop colmado (32 g) o 2 huevos + 4 claras.', 'Leche descremada o yogur natural: 150 ml/g.', 'Pasta de maní o nueces: 15 g (solo si usaste whey).', 'Arándanos, frutillas o ½ banana: 80 g.']],
        ['Rápido de Oficina', ['Yogur griego/proteico sin azúcar + 1 scoop (30 g) de whey o 1 lata de atún.', '2 tostadas de pan integral (50 g) con 40 g queso untable descremado + 2 huevos duros + 1 manzana chica.']]
      ]
    },
    lunch: {
      name: 'Almuerzo',
      time: '12:30–14:00 hs',
      opts: [
        ['Bife Magro o Pollo al Plato', ['Proteína: 200 g crudo (~150 g cocido) de pollo, peceto, cuadril, bola de lomo, nalga o lomo.', 'Carbohidrato: {{papa}} de papa/batata o {{arroz}} de arroz crudo ({{arrozCoc}}).', 'Vegetales libres: ½ plato (200–250 g).', 'Aceite de oliva: 10 g (1 cda) o palta: 70 g.']],
        ['Wok / Bowl Completo', ['Pollo o cuadril/lomo: 200 g crudo (~150 g cocido).', 'Arroz: {{arroz}} crudo ({{arrozCoc}}) o {{lentejas}} lentejas cocidas.', 'Morrón, cebolla, zanahoria, brotes y zapallito: 250 g con 10 g de aceite y salsa de soja baja en sodio.']],
        ['Vianda de Atún, Huevo y Choclo', ['Atún al natural: 150 g escurridos + 2 huevos duros.', '{{viandaCarb}}.', 'Tomate, hojas verdes, cebolla morada y 5 g aceite de oliva.']]
      ]
    },
    snack: {
      name: 'Merienda Pre-Entreno',
      time: '16:45–17:00 hs',
      opts: [
        ['Licuado de Avena, Whey y Banana', ['Whey: 1,5 scoops (45 g) en agua o 200 ml leche descremada.', 'Avena instantánea: {{avenaSnack}}.', 'Banana madura: 1 mediana-grande (120 g).']],
        ['Sólido Salado-Dulce', ['Pan lactal blanco/semi-integral: {{panSnack}} tostado.', '4 claras + 1 huevo + 60 g jamón cocido magro o 120 g pollo.', '1 banana mediana (100–120 g) o 25 g mermelada.']],
        ['Yogur + Tostadas + Huevos', ['Yogur descremado: 200 g.', 'Pan tostado: {{panYogur}} con 30 g mermelada + 1 banana de 110 g.', '4 claras + 1 huevo o 1 scoop whey.']]
      ]
    },
    dinner: {
      name: 'Cena Post-Entreno',
      time: '20:30–21:45 hs',
      opts: [
        ['Pollo/Pescado con Arroz', ['Pollo, merluza, atún o salmón: 220 g crudo (~165 g cocido).', 'Arroz blanco/parboil: {{arrozCena}} crudo (~2,8x cocido).', 'Vegetales cocidos: 150–200 g.', '10 g de aceite de oliva o 60 g palta + 1 huevo.']],
        ['Carne Magra con Papa/Batata', ['Corte magro: 220 g crudo (~165 g cocido).', 'Papa o batata pelada: {{papaCena}}.', 'Ensalada tibia o fresca ligera: 150 g.']],
        ['Cena Rápida de 10 Minutos', ['Pastas secas: {{pastaCena}} ({{pastaCoc}}).', '200 g pollo ya cocido O 150 g atún + 3 claras + 1 huevo.', 'Salsa de tomate natural, 20 g queso magro y 1 cdita de aceite.']]
      ]
    }
  };

  function mealFor(code, id) {
    const m = mealData[id];
    const x = JSON.parse(JSON.stringify(m));
    const isC = code === 'C';
    const isB = code === 'B';

    x.mac = id === 'breakfast'
      ? (isC ? [45, 35, 22, 518] : [40, 40, 20, 500])
      : id === 'lunch'
        ? (isC ? [50, 40, 24, 576] : [45, 45, 22, 558])
        : id === 'snack'
          ? (isC ? [35, 25, 12, 348] : isB ? [38, 85, 9, 573] : [40, 70, 10, 530])
          : (isC ? [45, 35, 18, 482] : isB ? [52, 70, 20, 668] : [50, 70, 20, 660]);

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
      arrozCena: isC ? '<mark>45 g</mark>' : '<mark>85 g</mark>',
      papaCena: isC ? '<mark>170 g</mark>' : '<mark>340 g</mark>',
      pastaCena: isC ? '<mark>45 g</mark>' : '<mark>85 g</mark>',
      pastaCoc: isC ? '~115 g cocidas' : '~210 g cocidas'
    };

    x.opts = x.opts.map(o => [
      o[0],
      o[1].map(s => s.replace(/\{\{(\w+)\}\}/g, (_, k) => repl[k] || '')).filter(Boolean)
    ]);

    return x;
  }

  const equivalences = [
    ['Proteína magra (~45 g)', '200 g crudo de pollo/pavo; 200 g crudo de peceto, lomo, cuadril o nalga; 200 g carne picada <5% grasa; 210 g carré/solomillo; 230 g merluza/abadejo/lenguado; 180 g atún escurrido; 2 huevos + 6 claras + 50 g queso Por Salut Light.'],
    ['Carbohidratos complejos (~45 g)', '55–60 g arroz crudo (~165 g cocido); 60 g pasta seca (~150 g cocida); 220 g papa/batata; 65 g avena; 90 g pan; 6 galletas de arroz + banana; 70–80 g legumbres crudas (~180–200 g cocidas).'],
    ['Grasa saludable (~10 g)', '10 ml/g aceite de oliva; 65 g palta; 20 g frutos secos o 18 g pasta de maní; 2 yemas; 12 aceitunas.'],
    ['Regla visual (sin balanza)', 'Almuerzo: 1,5 palmas P + 1 puño C + ½ plato verduras + 1 pulgar G. Cena: 1,5–2 palmas P + 1,5–2 puños C + ⅓ plato cocido + 1 pulgar G. Finde: ½–1 puño chico C.']
  ];

  const socialGuide = [
    ['Buffer del mismo día', 'En Almuerzo y Merienda cumplís 100% proteína magra + verduras, pero quitás almidón y grasas agregadas. Eso libera ~950–1.100 kcal para la cena sin salirte del déficit semanal.'],
    ['Asado / Parrilla', 'Priorizá cortes magros/medios (vacío parte magra, colita, entraña desgrasada, lomo, pollo sin piel, solomillo) + ensalada. Si comés chorizo/provoleta: ½ chorizo o 1 rodaja chica; máximo 1 pancito.'],
    ['Sushi', '20–24 piezas priorizando sashimi, nigiris y rolls con salmón/atún/palta. Limitá hot rolls/tempura y exceso de queso crema.'],
    ['Hamburguesa / Pizza', 'Hamburguesa doble carne en pan simple + mitad de papas. Pizza: 3 porciones + 30 g de proteína rápida previa (whey o claras/jamón magro).'],
    ['Alcohol', 'Máximo 2 copas de vino seco o 2 medidas con gaseosa Zero, intercalando 1 vaso grande de agua por copa.']
  ];

  const semaphoreItems = [
    ['protein', 'Proteína en las 4 comidas (~175 g)'],
    ['carbs', 'Carbohidratos en su ventana según día'],
    ['fluids', '3+ L líquido (máx 1 L mate) y cero aceite/picoteo oculto'],
    ['activity', 'Entreno o 7.000–9.000 pasos cumplidos']
  ];

  function semaphoreStatus(daily) {
    const cl = daily?.checklist || {};
    const count = semaphoreItems.filter(([k]) => Boolean(cl[k])).length;
    if (count === 4) return { count, total: 4, color: 'green', label: '🟢 4/4 Día ganador' };
    if (count === 3) return { count, total: 4, color: 'yellow', label: '🟡 3/4 Casi listo' };
    return { count, total: 4, color: 'red', label: `🔴 ${count}/4 En curso` };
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

  const backup = () => {
    const data = { version: 2, exportedAt: new Date().toISOString(), keys: {} };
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
    formatDuration,
    progressionAdvice,
    suggestedWeight,
    workout,
    warm,
    preClassActivation,
    pnf,
    getPnfSeq,
    timer,
    nutrition,
    mealFor,
    equivalences,
    socialGuide,
    semaphoreItems,
    semaphoreStatus,
    diagnoseBiometrics,
    backup,
    download,
    importBackup,
    registerSW,
    toast
  };
})();
