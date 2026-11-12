/* FDZ shared application layer: no dependencies, safe for GitHub Pages/offline. */
(function(){
  'use strict';
  const NS='fdz:';
  const $=(s,r=document)=>r.querySelector(s);
  const $$=(s,r=document)=>[...r.querySelectorAll(s)];
  const get=(k,f=null)=>{try{const v=localStorage.getItem(NS+k);return v===null?f:JSON.parse(v)}catch{return localStorage.getItem(NS+k)||f}};
  const set=(k,v)=>localStorage.setItem(NS+k,typeof v==='string'?v:JSON.stringify(v));
  const del=k=>localStorage.removeItem(NS+k);
  const today=()=>{
    const d=new Date();
    return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);
  };
  const daysAgo=n=>{
    const d=new Date();
    d.setDate(d.getDate()-n);
    return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);
  };
  const dayCode=()=>{
    const d=new Date().getDay();
    if(d===0||d===6)return 'C';
    if(d===2||d===4)return 'B';
    return String(get('shared:gymMode','60'))==='85'?'Ap':'A';
  };
  const escapeHtml=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const weeks=Array.from({length:8},(_,i)=>i+1);
  const tempoText=t=>{
    const p=String(t).split('-'), phase=v=>v==='X'?'X = máxima velocidad controlada':`${v} seg`;
    if(p.length!==4)return t;
    return `<b>Tempo ${escapeHtml(t)}</b><br>① Excéntrica: ${phase(p[0])}<br>② Pausa abajo/estiramiento: ${phase(p[1])}<br>③ Concéntrica: ${phase(p[2])}<br>④ Pausa arriba: ${phase(p[3])}`;
  };
  const parseSets=s=>{const m=String(s).match(/(\d+)(?:[–-](\d+))?\s*x/i);return m?Number(m[2]||m[1]):1};
  const backup=()=>{
    const data={version:1,exportedAt:new Date().toISOString(),keys:{}};
    for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k.startsWith(NS))data.keys[k]=localStorage.getItem(k)}
    return data;
  };
  const download=(name,data)=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
  const importBackup=async file=>{
    const data=JSON.parse(await file.text()), keys=data.keys||data;
    Object.entries(keys).filter(([k])=>k.startsWith(NS)).forEach(([k,v])=>localStorage.setItem(k,String(v)));
    location.reload();
  };
  const registerSW=()=>navigator.serviceWorker?.register('sw.js').catch(()=>{});
  const toast=(html,kind='')=>{
    let t=$('#toast');if(!t){t=document.createElement('div');t.id='toast';document.body.append(t)}
    t.className=kind;t.innerHTML=html;t.hidden=false;clearTimeout(t._timer);t._timer=setTimeout(()=>t.hidden=true,5200);
  };
  const timer=(()=>{
    let state=null,interval=null,wake=null,ctx=null;
    const audio=(frequency=880,duration=.14)=>{
      try{
        const C=window.AudioContext||window.webkitAudioContext;
        if(!C)return;
        ctx=ctx||new C();
        if(ctx.state==='suspended')ctx.resume();
        const o=ctx.createOscillator(),g=ctx.createGain();
        o.connect(g);g.connect(ctx.destination);o.frequency.value=frequency;
        g.gain.setValueAtTime(.2,ctx.currentTime);g.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+duration);
        o.start();o.stop(ctx.currentTime+duration);
      }catch{}
    };
    const finishTone=()=>{audio(880,.18);setTimeout(()=>audio(1318,.24),220)};
    const render=()=>{const bar=$('#bar'),time=$('#ttime'),label=$('#tlabel');if(!bar||!state)return;const left=Math.max(0,Math.ceil((state.end-Date.now())/1000));time.textContent=`${String(Math.floor(left/60)).padStart(2,'0')}:${String(left%60).padStart(2,'0')}`;label.textContent=state.segs[state.i]?.l||'Cronómetro listo';bar.className=`run ${state.segs[state.i]?.c||''}`};
    const resetDisplay=()=>{$('#ttime')&&($('#ttime').textContent='00:00');$('#tlabel')&&($('#tlabel').textContent='Cronómetro listo — tocá un tiempo');$('#bar')&&($('#bar').className='')};
    const stop=()=>{if(interval)clearInterval(interval);interval=null;state=null;if(wake){wake.release().catch(()=>{});wake=null}resetDisplay()};
    const run=segs=>{stop();if(!segs?.length)return;state={segs,i:0,end:Date.now()+segs[0].s*1000,last:0};audio();navigator.wakeLock?.request('screen').then(x=>wake=x).catch(()=>{});render();interval=setInterval(()=>{if(!state)return;const left=Math.ceil((state.end-Date.now())/1000);if(left>0&&left<=3&&left!==state.last)audio(520,.08);state.last=left;if(left<=0){state.i++;if(state.i>=state.segs.length){finishTone();navigator.vibrate?.([300,100,500]);stop();toast('✅ <b>¡Tiempo!</b>','done');return}state.end=Date.now()+state.segs[state.i].s*1000;state.last=0;navigator.vibrate?.(180);audio(state.segs[state.i]?.c==='c'?1000:740)}render()},200)};
    return {run,stop};
  })();
  const getSeq=(key,day)=>{
    if(key==='emom'||(key==='F'&&day==='L'))return Array.from({length:10},(_,i)=>({l:`EMOM Min ${i+1}/10 — ${i%2===0?"Farmer's Walk 35–40s (28–30 kg/mano)":"Vuelo Lateral 12–15 + Deadbug/RKC 20s"}`,s:60,c:i%2===0?'c':'r'}));
    if(key==='copenhagen')return [{l:'Copenhagen — Lado Izquierdo',s:25,c:'c'},{l:'Cambiar de lado',s:5},{l:'Copenhagen — Lado Derecho',s:25,c:'c'}];
    if(key==='amrap'||(key==='F'&&day==='V'))return [{l:'AMRAP 10 min — Farmer’s 40s + 12 Slams + Plancha 8/lado + 60s AirBike/Remo',s:600}];
    if(key==='M'||(key==='F'&&day==='M'))return Array.from({length:4},(_,r)=>[
      {l:`Ronda ${r+1}/4 — Suitcase Carry Mano Derecha (30s)`,s:30,c:'c'},
      {l:`Ronda ${r+1}/4 — Suitcase Carry Mano Izquierda (30s)`,s:30,c:'c'},
      {l:`Ronda ${r+1}/4 — Kettlebell Swing Ruso 12–15 reps (30s)`,s:30,c:'r'},
      {l:`Ronda ${r+1}/4 — Descanso / Respiración Nasal (30s)`,s:30}
    ]).flat();
    if(key.startsWith('pnf:')){
      const i=Number(key.split(':')[1]), sides=['Izquierda','Derecha'];
      if(i===3||i===5)return [{l:'45s Izquierda',s:45,c:'r'},{l:'5s cambio',s:5},{l:'45s Derecha',s:45,c:'r'}];
      if(i===4)return sides.flatMap((side,j)=>[...Array.from({length:2},(_,n)=>[{l:`${side} ${n+1}/2 — ELEVAR/CONTRAER`,s:10,c:'c'},{l:`${side} ${n+1}/2 — RELAJAR`,s:10,c:'r'}]).flat(),...(j===0?[{l:'5s cambio',s:5}]:[])]);
      const cycles=i===1?3:2;
      if(i===1)return Array.from({length:cycles},(_,n)=>[{l:`Ciclo ${n+1}/${cycles} — CONTRAER`,s:5,c:'c'},{l:`Ciclo ${n+1}/${cycles} — RELAJAR`,s:25,c:'r'}]).flat();
      return sides.flatMap((side,j)=>[...Array.from({length:cycles},(_,n)=>[{l:`${side} ciclo ${n+1}/${cycles} — CONTRAER`,s:5,c:'c'},{l:`${side} ciclo ${n+1}/${cycles} — RELAJAR`,s:25,c:'r'}]).flat(),...(j===0?[{l:'5s cambio',s:5}]:[])]);
    }
    return [];
  };
  const workout={
    L:{title:'SESIÓN 1 — LUNES (18:30 hs)',heading:'Fuerza Neural Horizontal + Tren Inferior Concéntrico (Cero Daño Excéntrico)',objective:'Máxima tensión mecánica en pecho, espalda y glúteo/cuádriceps sin generar agujetas para la clase de Taekwondo del martes a las 20:00 hs.',core:[
      ['A1','Press Plano con Barra Olímpica','Ancla de fuerza de empuje horizontal','3 x 6–8','77,5 – 80 kg totales (30 kg/lado + barra 20 kg)','3-1-X-0','RIR 2','90s','Pausa de 1 seg en el pecho sin rebotar; subida explosiva controlada.'],
      ['A2','Pallof Press en Polea + Paso Lateral','Par de Descanso Activo','3 x 8/lado','12,5 – 15 kg','2-2-2-0','RIR 3','30s','Hacer a los 30 seg de terminar A1. Brazos extendidos, 2 seg resistiendo el giro.'],
      ['B1','Prensa de Piernas 45° (Énfasis Concéntrico)','Fuerza de cuádriceps sin daño excéntrico','3 x 8–10','120 – 130 kg','2-0-X-0','RIR 2–3','90s','Regla Anti-DOMS: bajar controlado hasta 90° de flexión y empujar fuerte.'],
      ['B2','Tibialis Raise (Elevación Tibial)','Par Articular en Descanso','3 x 15–20','Peso corporal (pies a 40–50 cm de pared)','2-0-1-2','RIR 1–2','90s','Pausa de 2 seg arriba con las puntas de los pies hacia las tibias.'],
      ['C1','Remo con Barra (Torso a 45° estable)','Fuerza de tracción horizontal y densidad dorsal','3 x 8–10','75 – 80 kg totales','2-0-X-1','RIR 2','90s','Abdomen firme, tracción hacia zona umbilical sin tirones lumbares.'],
      ['D1','Hip Thrust con Barra o Máquina','Potencia de extensión de cadera en acortamiento','3 x 8–10','75 kg barra o 90–95 kg máquina','2-0-X-2','RIR 2','75s','Empuje explosivo y 2 segundos de contracción isométrica arriba.']],ext:[
      ['E1','Curl de Bíceps con Mancuernas','Superserie E1 + E2','2–3 x 10–12','8 – 9 kg/lado','2-0-1-1','RIR 1','60s','Codos pegados al torso.'],['E2','Extensión de Tríceps en Polea Alta','Superserie E1 + E2','2–3 x 12–15','40 kg (8 placas)','2-0-1-1','RIR 1','60s','Descansar 45–60 seg tras la pareja.'],['F','FINISHER METABÓLICO LUNES — EMOM 10','Secuencia guiada minuto a minuto','10 min','28–30 kg/mano + 8 kg/lado','Continuo','Alta densidad','60s',"Impares: Farmer's Walk 35–40s. Pares: Vuelo lateral + Deadbug/RKC 20s."]]},
    M:{title:'SESIÓN 2 — MIÉRCOLES (18:30 hs)',heading:'Chasis Multidireccional, Hombro Vertical y Potencia Rotacional',objective:'Aprovechar el alta total de hombro, fortalecer aductores/cadera y transferir potencia rotacional al Taekwondo del jueves.',core:[
      ['A1','Dominadas Pronas/Neutras o Jalón al Pecho Pesado','Tracción vertical de rango completo','4 x 6–8 (dominadas) o 8–10 (jalón)','Peso corporal / 60–65 kg','2-1-X-1','RIR 2','90s','Iniciar con depresión escapular activa; 1 seg de estiramiento controlado.'],
      ['A2','Copenhagen Plank Isométrico','Par Articular en Descanso','3 x 20–25 seg/lado','Peso corporal (rodilla o tobillo en banco)','Isométrico','RIR 2','25s','Timer: 25s izquierda, 5s cambio, 25s derecha.'],
      ['B1','Press Vertical con Mancuernas o Landmine Press','Empuje vertical amigable para hombro','3 x 8–10','18–20 kg/mancuerna','2-1-X-0','RIR 2','90s','Codos 30° hacia adelante y escápula libre.'],
      ['C1','Step-Up Frontal/Lateral Alto + 8 Pogo Hops','Fuerza monopodal y estabilidad de cadera','3 x 6–8/pierna','12–14 kg/lado','2-0-X-0','RIR 2–3','75s','Empujar con la pierna de arriba; bajar controlado.'],
      ['D1','Face Pull + Rotación Externa + Y-Press','Salud posterior del hombro','3 x 12–15','30–35 kg','2-0-1-2','RIR 1–2','60s','Tirar a la frente, rotar externamente y sostener 2 seg.'],
      ['D2','Leñador (Woodchopper) Explosivo en Polea','Potencia rotacional de cadera-tronco','3 x 8/lado','15–20 kg','2-0-X-1','RIR 2','60s','Giro explosivo iniciado desde pivote, pie y cadera.']],ext:[
      ['E1','Curl Martillo con Mancuernas','Superserie E1 + E2','2–3 x 10–12','10–12 kg/lado','2-0-1-1','RIR 1','60s','Desarrolla braquial y braquiorradial.'],['E2','Extensión de Tríceps Overhead con Soga','Superserie E1 + E2','2–3 x 12–15','30–35 kg','2-1-1-0','RIR 1','60s','Estira la cabeza larga del tríceps.'],['F','FINISHER CIRCUITO DE COMBATE ITF — 4 RONDAS','16 intervalos de 30s','8–10 min','24–28 kg + 16–20 kg','Dinámico','85% FCmáx','30s','30s suitcase derecha + 30s izquierda + 30s KB swing + 30s respiración nasal.']]},
    V:{title:'SESIÓN 3 — VIERNES (18:30 hs)',heading:'Pierna en Rango Largo, Cadena Posterior y MetCon Oxidativo',objective:'Aplicar tensión en máximo estiramiento, blindar tendones y acondicionar el fin de semana.',core:[
      ['A1','Peso Muerto Rumano con Barra Olímpica (RDL)','Blindaje excéntrico de isquiotibiales','3–4 x 8–10','65–70 kg totales','3-1-1-0','RIR 2','90s','Pausa de 1 seg en máximo estiramiento sin redondear lumbares.'],
      ['A2','Elevación Activa de Pierna en 90/90 o Psoas','Par de Descanso Activo','3 x 5/lado','Peso corporal','Controlado','—','90s','Mantiene cadera suelta sin sumar fatiga.'],
      ['B1','Sentadilla Búlgara en Rango Completo','Fuerza unilateral + estiramiento bajo carga','3 x 8–10/pierna','12–14 kg por mano','3-1-1-0','RIR 1–2','90s','Torso inclinado 15°, bajar profundo en 3 seg.'],
      ['B2','Vuelo Lateral con Mancuernas','Par Inteligente en Descanso','3 x 12–15','8–10 kg/lado','2-0-1-1','RIR 1–2','90s','Cero interferencia mientras descansan las piernas.'],
      ['C1','Press Inclinado con Mancuernas (30°)','Superserie antagónica con C2','3 x 8–10','24–26 kg/mancuerna','3-1-X-0','RIR 2','30s','Rango profundo abriendo el pectoral.'],
      ['C2','Jalón al Pecho Estrecho/Neutro o Remo','Superserie antagónica con C1','3 x 8–10','60–65 kg o mancuerna 28–30 kg','2-0-1-1','RIR 1–2','75s','Descansar 75 seg tras completar C2.'],
      ['D1','Curl Femoral Acostado','Superserie D1 + D2','3 x 10–12','40 kg (8 placas)','3-0-1-1','RIR 1','60s','Pelvis pegada al tapizado y bajada lenta.'],
      ['D2','Elevación de Talones (Gemelos/Sóleo)','Superserie D1 + D2','3 x 15–20','30–35 kg','2-2-1-1','RIR 1','60s','2 segundos abajo en máximo estiramiento.']],ext:[
      ['E1','Curl de Bíceps en Banco Inclinado','Superserie Flash','2 x 10–12','8 kg/lado','2-0-1-1','RIR 1','60s','Toma solo 5 minutos con E2.'],['E2','Extensión de Tríceps en Polea','Superserie Flash','2 x 10–12','40 kg','2-0-1-1','RIR 1','60s','Toma solo 5 minutos con E1.'],['E3','Extensión de Cuádriceps','Opcional','2 x 12–15','9 placas','2-0-1-1','RIR 1','60s','Opcional: bombeo extra de vasto medial.'],['F','FINISHER VIERNES — INCINERADOR TRONCAL AMRAP 10','Secuencia AMRAP','10 min','28–30 kg/lado + MedBall 8–10 kg','Constante','Alta demanda','60s',`Farmer's Walk 40s + 12 slams/swing + plancha toques 8/lado + 60s AirBike/Remo.`]]}
  };
  const warm=[
    ['Activación Termogénica','2 min / 120s','Remo ergómetro o bicicleta fija a ritmo progresivo; últimos 20 seg ágiles.'],
    ['Tríada Escapulohumeral y Torácica','3 min / 180s','Push-up Plus a Perro Boca Abajo Dinámico: 8 reps; Band Pull-Apart Diagonal + Dislocaciones: 10 horizontales + 6 diagonales; World’s Greatest Stretch: 5 reps/lado.'],
    ['Apertura de Cadera y Reactividad de Tobillo','3 min / 180s','90/90 Hip Switch: 6/lado; Leg Swings: 8 frontales + 8 laterales tipo Yop Chagi al 70%; Pogo Hops suaves: 20 seg en metatarso.']
  ];
  const pnf=[
    ['Couch Stretch Activo','2 ciclos/lado','Psoas y recto femoral. CONTRAER 5s, RELAJAR 25s, repetir 2 ciclos por lado.'],
    ['Posición de Rana / Frog Stretch','3 ciclos','Aductores para Yop Chagi/Dollyo Chagi. CONTRAER 5s y relajar 25s, 3 ciclos.'],
    ['Isquiotibiales con Contracción de Talón','2 ciclos/lado','Clavar talón 5s, relajar y ganar rango 25s, 2 ciclos por lado.'],
    ['90/90 Inclinado hacia Adelante','45s/lado','Glúteo medio y piramidal; pecho alto hacia tibia.'],
    ['Elevación Isométrica en Rango Final Yop Chagi','2 x 10s/lado','En soporte: CONTRAER 10s, RELAJAR 10s, 2 series por lado.'],
    ['Sóleo y Aquiles con Carga','45s/lado','Estocada profunda, rodilla por delante sin despegar talón.']
  ];
  const nutrition={
    A:{name:'Día A',short:'Gym 60',tdee:2650,kcal:2250,def:-400,p:175,c:225,g:72,when:'Lunes, Miércoles, Viernes · Gym Modo Core',pct:[31,40,29]},
    Ap:{name:'Día A+',short:'Gym 85 + MetCon',tdee:2800,kcal:2390,def:-410,p:175,c:260,g:72,when:'Lunes, Miércoles, Viernes · Gym Modo Extendido',pct:[29,44,27]},
    B:{name:'Día B',short:'Taekwondo',tdee:2750,kcal:2300,def:-450,p:175,c:240,g:71,when:'Martes y Jueves · TKD 20:00–21:00',pct:[30,42,28]},
    C:{name:'Día C',short:'Descanso',tdee:2320,kcal:1920,def:-400,p:175,c:135,g:76,when:'Sábado y Domingo · descanso',pct:[36,28,36]}
  };
  const mealData={
    breakfast:{name:'Desayuno',time:'08:00–09:30 hs',mac:[40,40,20,500],obj:'Saciedad matutina alta, 40 g de proteína biodisponible y carga glucémica moderada.',opts:[
      ['Clásico Salado Argentino',['2 huevos enteros grandes + 3 claras (o 3 huevos si reducís 30 g de queso).','Queso Por Salut Light/Cremoso Magro o Jamón Cocido Natural Magro: 60 g.','Pan Integral, Francés o Árabe: {{pan}}.','Fruta fresca: 1 mandarina, naranja chica o kiwi (~100 g).','Mate, café negro o cortado con 50 ml de leche descremada.']],
      ['Bowl o Pancake Proteico',['Avena arrollada: {{avena}} en seco.','Whey Protein: 1 scoop colmado (32 g) o 2 huevos + 4 claras.','Leche descremada o yogur natural: 150 ml/g.','Pasta de maní o nueces: 15 g si usaste whey.','Arándanos, frutillas o ½ banana: 80 g.']],
      ['Rápido de Oficina',['Yogur griego/proteico sin azúcar + 1 scoop (30 g) de whey o una lata de atún.','2 tostadas de pan integral (50 g) con 40 g queso untable descremado + 2 huevos duros + 1 manzana chica.']]]},
    lunch:{name:'Almuerzo',time:'12:30–14:00 hs',mac:[45,45,22,558],obj:'45–50 g de proteína magra, alto volumen de verduras y carbohidratos moderados.',opts:[
      ['Bife Magro o Pollo al Plato',['Proteína: 200 g crudo (~150 g cocido) de pollo, peceto, cuadril, bola de lomo, nalga o lomo.','Carbohidrato: {{papa}} de papa/batata o {{arroz}} de arroz crudo (~160 g cocido).','Vegetales libres: 200–250 g.','Aceite de oliva: 10 g o palta: 70 g.']],
      ['Wok / Bowl Completo',['Pollo o cuadril/lomo: 200 g crudo (~150 g cocido).','Arroz: 55 g crudo (~160 g cocido) o 180 g lentejas cocidas.','Morrón, cebolla, zanahoria, brotes y zapallito: 250 g con 10 g de aceite y salsa de soja baja en sodio.']],
      ['Vianda de Atún, Huevo y Choclo',['Atún al natural: 150 g escurridos + 2 huevos duros.','Arroz cocido frío: 120 g (40 g crudo) + choclo 80 g, o 200 g papa.','Tomate, hojas verdes, cebolla morada y 5 g aceite de oliva.']]]},
    snack:{name:'Merienda Pre-Entreno / Tarde',time:'16:30–17:15 hs',mac:[40,70,10,530],obj:'Cero pesadez, vaciamiento rápido y glucógeno listo para la tarde.',opts:[
      ['Licuado de Avena, Whey y Banana',['Whey: 1,5 scoops (45 g) en agua o 200 ml leche.','Avena instantánea: {{avenaSnack}}.','Banana madura: 1 mediana-grande (120 g).','{{extra}}']],
      ['Sólido Salado-Dulce',['Pan lactal blanco/semi-integral: {{panSnack}} tostado.','4 claras + 1 huevo + 60 g jamón cocido magro o 120 g pollo.','1 banana mediana (100–120 g) o 25 g mermelada.']],
      ['Yogur + Tostadas + Huevos',['Yogur descremado: 200 g.','Pan tostado: 60 g con 30 g mermelada + 1 banana de 110 g.','4 claras + 1 huevo o 1 scoop whey.']]]},
    dinner:{name:'Cena Post-Entreno / Cena',time:'20:30–21:45 hs',mac:[50,70,20,660],obj:'Alta proteína, reposición de glucógeno y recuperación nocturna.',opts:[
      ['Pollo/Pescado con Arroz',['Pollo, merluza, atún o salmón: 220 g crudo (~165 g cocido).','Arroz blanco/parboil: {{arrozCena}} crudo (~2,8x cocido).','Vegetales cocidos: 150–200 g.','10 g de aceite o 60 g palta + 1 huevo.']],
      ['Carne Magra con Papa/Batata',['Corte magro: 220 g crudo (~165 g cocido).','Papa o batata pelada: {{papaCena}}.','Ensalada tibia o fresca ligera: 150 g.']],
      ['Cena Rápida de 10 Minutos',['Pastas secas: {{pastaCena}} (~210 g cocidas según día).','200 g pollo ya cocido O 150 g atún + 3 claras + 1 huevo.','Salsa de tomate natural, 20 g queso magro y 1 cucharadita de aceite.']]]}
  };
  function mealFor(code,id){
    const d=nutrition[code], m=mealData[id], x=JSON.parse(JSON.stringify(m));
    const isC=code==='C', isAp=code==='Ap', isB=code==='B';
    x.mac=id==='breakfast'?(isC?[45,35,22,518]:[40,40,20,500]):id==='lunch'?(isC?[50,40,24,576]:[45,45,22,558]):id==='snack'?(isC?[35,25,12,348]:isAp?[40,90,10,610]:isB?[38,85,9,573]:[40,70,10,530]):isC?[45,35,18,482]:isAp?[50,85,20,720]:isB?[52,70,20,668]:[50,70,20,660];
    if(id==='snack'&&isC){
      x.opts=[
        ['Mate o Café + Omelette Proteico',['2 huevos enteros + 3 claras.','1 tostada integral (30 g) con 30 g de queso magro.','1 fruta chica (100 g).']],
        ['Whey + Frutos Secos',['1 scoop de Whey Protein (32 g) + 30 g de frutos secos naturales.','1 tostada integral (30 g) con queso untable magro.','1 fruta chica (100 g).']]
      ];
    }
    const repl={pan:isC?'<mark>60 g (2 rebanadas)</mark>':'<mark>75 g (2–3 rebanadas)</mark>',avena:isC?'<mark>40 g</mark>':'<mark>50 g</mark>',papa:isC?'<mark>170 g</mark>':'<mark>220 g</mark>',arroz:isC?'<mark>45 g</mark>':'<mark>55 g</mark>',avenaSnack:isB?'<mark>40 g</mark>':'50 g',panSnack:isB?'<mark>2 rebanadas</mark>':'3 rebanadas (75–80 g)',arrozCena:isC?'<mark>45 g</mark>':isAp?'<mark>105 g</mark>':'<mark>85 g</mark>',papaCena:isC?'<mark>170 g</mark>':isAp?'<mark>400 g</mark>':'<mark>340 g</mark>',pastaCena:isC?'<mark>45 g</mark>':isAp?'<mark>105 g</mark>':'<mark>85 g</mark>'};
    x.opts=x.opts.map(o=>[o[0],o[1].map(s=>s.replace(/\{\{(\w+)\}\}/g,(_,k)=>repl[k]||'')).filter(Boolean)]);
    if(isAp&&id==='snack')x.opts=x.opts.map(o=>[o[0],[...o[1],'<mark>Plus Modo 85 min (+20 g C):</mark> sumar 1 cda sopera de miel/mermelada (25 g), 3 galletas de arroz con miel o 1 rebanada extra de pan']]);
    return x;
  }
  window.FDZ={NS,$,$$,get,set,del,today,daysAgo,dayCode,escapeHtml,weeks,tempoText,parseSets,backup,download,importBackup,registerSW,toast,timer,getSeq,workout,warm,pnf,nutrition,mealFor};
})();
