// Derived personal insights only. No extra workout writes, targets for load,
// or claims about recovery or muscle damage.
const GymInsights=(()=>{
 const GROUPS=Object.freeze(["Pecho","Espalda","Hombros","Bíceps","Tríceps","Abdominales","Oblicuos","Lumbar","Cuádriceps","Isquiotibiales","Aductores","Abductores","Pantorrillas","Otros"]);
 function dateMs(value){
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
  const d=new Date(value+"T00:00:00Z");
  return Number.isNaN(d.getTime())||d.toISOString().slice(0,10)!==value?null:d.getTime();
 }
 const shift=(date,days)=>dateMs(date)===null?null:new Date(dateMs(date)+days*86400000).toISOString().slice(0,10);
 function weekStart(date){
  const ms=dateMs(date);
  return ms===null?null:shift(date,-((new Date(ms).getUTCDay()+6)%7));
 }
 function records(history,athlete,today){
  if(typeof athlete!=="string"||!athlete||dateMs(today)===null)return [];
  const slots=new Map();
  for(const session of Object.values(history||{})){
   if(session?.person!==athlete||!Array.isArray(session.exercises)||![1,3,5,2,4,6].includes(Number(session.day))||dateMs(session.week)===null||weekStart(session.week)!==session.week)continue;
   const date=recordedTrainingDate(session);
   if(dateMs(date)===null||date>today)continue;
   const slot=session.week+"|"+Number(session.day);
   if(!slots.has(slot))slots.set(slot,{...session,date,day:Number(session.day)});
  }
  return [...slots.values()].sort((a,b)=>a.date.localeCompare(b.date)||a.day-b.day);
 }
 function groupsFor(exercise){
  const parts=Array.isArray(exercise?.parts)&&exercise.parts.length?exercise.parts:[exercise];
  return [...new Set(parts.map(part=>{
   const kind=part?.kind;
   return typeof kind==="string"&&Object.hasOwn(exerciseMuscles,kind)?exerciseMuscles[kind]:"Otros";
  }))];
 }
 function countChecks(exercise){
  return Array.isArray(exercise?.checks)?exercise.checks.filter(done=>done===true).length:0;
 }
 function muscleTotals(sessions,start,end){
  const groups=Object.fromEntries(GROUPS.map(name=>[name,{name,count:0,exercises:[]}]));
  const perGroup=Object.fromEntries(GROUPS.map(name=>[name,new Map()]));
  let total=0;
  for(const session of sessions){
   if((start&&session.date<start)||(end&&session.date>end))continue;
   for(const exercise of session.exercises){
    const count=countChecks(exercise);
    if(!count)continue;
    total+=count;
    for(const group of groupsFor(exercise)){
     if(!Object.hasOwn(groups,group))continue;
     groups[group].count+=count;
     const name=typeof exercise.name==="string"&&exercise.name.trim()?exercise.name.trim():"Ejercicio sin nombre";
     const names=perGroup[group];
     names.set(name,(names.get(name)||0)+count);
    }
   }
  }
  for(const group of GROUPS)groups[group].exercises=[...perGroup[group]].map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,"es"));
  return {groups,total,trained:GROUPS.filter(g=>g!=="Otros"&&groups[g].count>0).length};
 }
 function personal(history,athlete,today,plan){
  const sessions=records(history,athlete,today);
  const current=weekStart(today);
  const active=sessions.filter(s=>s.exercises.some(e=>countChecks(e)>0));
  const dates=[...new Set(active.map(s=>s.date))];
  const weeks=new Set(dates.map(weekStart));
  let consecutive=0,cursor=weeks.has(current)?current:shift(current,-7);
  while(weeks.has(cursor)){consecutive++;cursor=shift(cursor,-7)}
  const planned=[1,3,5,2,4,6].filter(day=>Array.isArray(plan?.days?.[day])&&plan.days[day].some(e=>!e.isExtra&&!e.routineRetired&&Number.isInteger(e.sets)&&e.sets>0));
  const doneDays=planned.filter(day=>active.some(s=>s.week===current&&s.day===day&&s.date>=current&&s.date<=today&&s.exercises.some(e=>!e.isExtra&&!e.routineRetired&&Number.isInteger(e.sets)&&Array.isArray(e.checks)&&e.checks.slice(0,e.sets).some(x=>x===true))));
  // Milestones are reconstructed exclusively from this athlete's history.
  const weekDates=new Map(),movementKinds=new Set(),muscles=new Set(),repsDates=new Set(),loadDates=new Set(),effortDates=new Set(),combinedDates=new Set();
  let bestStreak=0,run=0,lastWeek=null;
  for(const week of [...weeks].sort()){
   run=lastWeek===shift(week,-7)?run+1:1;
   bestStreak=Math.max(bestStreak,run);lastWeek=week;
  }
  for(const s of active){
   const week=weekStart(s.date);
   if(!weekDates.has(week))weekDates.set(week,new Set());
   weekDates.get(week).add(s.date);
   for(const e of s.exercises){
    if(!countChecks(e))continue;
    const parts=e.parts?.length?e.parts:[e];
    for(const group of groupsFor(e))if(group!=="Otros")muscles.add(group);
    if(parts.length>1)combinedDates.add(s.date);
    for(let j=0;j<parts.length;j++){
     const kind=parts[j]?.kind;
     if(typeof kind==="string"&&Object.hasOwn(exerciseMuscles,kind))movementKinds.add(kind);
     e.checks.forEach((checked,i)=>{
      if(checked!==true)return;
      const raw=e.logs?.[i]?.reps?.[j];
      const reps=(typeof raw==="number"||typeof raw==="string"&&/^\s*\d+\s*$/.test(raw))?Number(raw):NaN;
      if(!Number.isSafeInteger(reps)||reps<=0)return;
      repsDates.add(s.date);
      if(GymProgress.positiveLoad(GymLoads.value(e,i,j))!==null)loadDates.add(s.date);
     });
    }
    const effort=typeof GymAdaptive!=="undefined"?GymAdaptive.feedbackInfo(e)?.effort:e.effortFeedback?.effort;
    if(["comfortable","challenging","limit"].includes(effort))effortDates.add(s.date);
   }
  }
  const threeDayWeeks=[...weekDates.values()].filter(d=>d.size>=3).length;
  const milestones=[];
  function badge(id,label,value,target,category,level,description,icon){
   milestones.push({id,label,value,target,category,level,description,icon,unlocked:value>=target});
  }
  badge("day1","Primer pulso",dates.length,1,"Constancia",1,"Primer entrenamiento registrado.","pulse");
  badge("day5","Órbita 5",dates.length,5,"Constancia",1,"5 días con actividad registrada.","orbit");
  badge("day10","Órbita 10",dates.length,10,"Constancia",2,"10 días con actividad registrada.","orbit");
  badge("day25","Motor encendido",dates.length,25,"Constancia",2,"25 días con actividad registrada.","bolt");
  badge("day50","Reactor MOTI",dates.length,50,"Constancia",3,"50 días con actividad registrada.","bolt");
  badge("week3","Señal estable",weeks.size,3,"Constancia",1,"3 semanas distintas con actividad.","signal");
  badge("day100","Centurión",dates.length,100,"Constancia",3,"100 días con actividad registrada.","star");
  badge("week10","Trayectoria",weeks.size,10,"Constancia",2,"10 semanas distintas con actividad.","signal");
  badge("week25","Legado MOTI",weeks.size,25,"Constancia",3,"25 semanas distintas con actividad.","star");
  badge("streak2","Cadencia",bestStreak,2,"Constancia",1,"2 semanas activas consecutivas en tu historial.","pulse");
  badge("streak4","Pulso continuo",bestStreak,4,"Constancia",2,"4 semanas activas consecutivas en tu historial.","pulse");
  badge("streak8","Frecuencia élite",bestStreak,8,"Constancia",3,"8 semanas activas consecutivas en tu historial.","signal");
  badge("trio1","Semana en 3D",threeDayWeeks,1,"Constancia",1,"Una semana con 3 días distintos registrados.","cube");
  badge("trio5","Ritmo orbital",threeDayWeeks,5,"Constancia",2,"5 semanas con 3 días distintos registrados.","orbit");
  badge("atlas3","Atlas inicial",muscles.size,3,"Exploración",1,"3 grupos musculares diferentes registrados.","grid");
  badge("atlas6","Cartógrafo",muscles.size,6,"Exploración",2,"6 grupos musculares diferentes registrados.","grid");
  badge("atlas10","Atlas expandido",muscles.size,10,"Exploración",3,"10 grupos musculares diferentes registrados.","grid");
  badge("moves5","Explorador",movementKinds.size,5,"Exploración",1,"5 tipos de movimiento del catálogo registrados.","cube");
  badge("moves10","Multiverso",movementKinds.size,10,"Exploración",2,"10 tipos de movimiento del catálogo registrados.","cube");
  badge("moves15","Misión expandida",movementKinds.size,15,"Exploración",3,"15 tipos de movimiento del catálogo registrados.","star");
  badge("combo1","Modo dual",combinedDates.size,1,"Exploración",1,"Un día con un ejercicio de varias partes realizado.","cube");
  badge("rep1","Primera señal",repsDates.size,1,"Bitácora",1,"Un día con repeticiones registradas.","signal");
  badge("rep10","Bitácora digital",repsDates.size,10,"Bitácora",2,"10 días con repeticiones registradas.","grid");
  badge("load1","Telemetría",loadDates.size,1,"Bitácora",1,"Un día con carga positiva y repeticiones registradas.","pulse");
  badge("load10","Datos en órbita",loadDates.size,10,"Bitácora",2,"10 días con carga y repeticiones registradas.","orbit");
  badge("load25","Archivo cuántico",loadDates.size,25,"Bitácora",3,"25 días con carga y repeticiones registradas.","grid");
  badge("effort1","Autoconciencia",effortDates.size,1,"Bitácora",1,"Un día con tu exigencia registrada.","heart");
  badge("effort5","Sensor interno",effortDates.size,5,"Bitácora",2,"5 días registrando cómo se sintió el ejercicio.","heart");
  badge("effort15","Conexión total",effortDates.size,15,"Bitácora",3,"15 días registrando cómo se sintió el ejercicio.","heart");
  // Only previously comparable records can produce a new personal best.
  const comparisons=GymProgress.build(sessions,athlete,today);
  const improvements=[];
  let improvedMovements=0;
  for(const item of comparisons){
   const first=item.points[0];
   if(first&&item.points.slice(1).some(p=>p.load>first.load))improvedMovements++;
   const before=item.points.filter(p=>p.date<current),during=item.points.filter(p=>p.date>=current&&p.date<=today);
   if(!before.length||!during.length)continue;
   const previous=Math.max(...before.map(p=>p.load)),latest=Math.max(...during.map(p=>p.load));
   if(latest>previous)improvements.push({name:item.name,previous,latest});
  }
  badge("record1","Evolución detectada",improvedMovements,1,"Evolución",1,"Primer movimiento con una mejora de carga registrada respecto a su primer registro.","trend");
  badge("record3","Óptica de progreso",improvedMovements,3,"Evolución",2,"3 movimientos con una mejora histórica de carga registrada.","trend");
  badge("record8","Historial de evolución",improvedMovements,8,"Evolución",3,"8 movimientos con una mejora histórica de carga registrada.","trend");
  return {days:dates.length,weeks:weeks.size,consecutive,bestStreak,planned,doneDays,milestones,improvements};
 }
 const escape=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const glyphs={
  pulse:'<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  orbit:'<ellipse cx="12" cy="12" rx="10" ry="5" transform="rotate(-38 12 12)"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="6" r="1.5"/>',
  bolt:'<path d="m13 2-8 12h6l-1 8 9-13h-6z"/>',
  signal:'<path d="M4 20v-5m5 5V10m5 10V6m5 14V2"/>',
  star:'<path d="m12 2 3.1 6.6 7.3 1-5.2 5.1 1.2 7.3-6.4-3.5-6.4 3.5 1.2-7.3-5.2-5.1 7.3-1z"/>',
  cube:'<path d="m12 3 9 5v8l-9 5-9-5V8zm0 9 9-4m-9 4L3 8m9 4v9"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  heart:'<path d="M12 21 4 13C-1 8 6 1 12 7c6-6 13 1 8 6z"/><path d="M5 12h4l2-3 2 6 2-3h4"/>',
  trend:'<path d="M3 20V4m0 16h18M6 15l5-5 4 3 6-8m-5 0h5v5"/>'
 };
 function badgeCollection(badges,filter){
  const visible=badges.filter(b=>filter==="earned"?b.unlocked:filter==="pending"?!b.unlocked:true);
  if(!visible.length)return '<p class="muted">'+(filter==="earned"?"Todavía no has desbloqueado logros.":"No quedan logros pendientes.")+'</p>';
  return ["Constancia","Exploración","Bitácora","Evolución"].map(category=>{
   const items=visible.filter(b=>b.category===category);
   if(!items.length)return "";
   return '<h5 class="achievement-category">'+category+' <span>'+badges.filter(b=>b.category===category&&b.unlocked).length+'/'+badges.filter(b=>b.category===category).length+'</span></h5><div class="achievement-grid">'+items.map(b=>'<article class="achievement-badge '+(b.unlocked?"earned":"locked")+'" data-tier="'+b.level+'"><div class="achievement-icon"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">'+glyphs[b.icon]+'</svg></div><span class="achievement-tier">'+(["","Inicial","Avanzado","Épico"][b.level])+'</span><strong>'+escape(b.label)+'</strong><p>'+escape(b.description)+'</p><meter min="0" max="'+b.target+'" value="'+Math.min(b.value,b.target)+'" aria-label="Progreso de '+escape(b.label)+'"></meter><small>'+(b.unlocked?"✓ Desbloqueado":Math.min(b.value,b.target)+" / "+b.target+" · Pendiente")+'</small></article>').join("")+'</div>';
  }).join("");
 }
 function render(root,history,athlete,today,plan,blocked=false){
  if(!root)return;
  if(blocked){root.textContent="Resuelve las diferencias de sincronización para consultar tus logros.";return}
  const info=personal(history,athlete,today,plan);
  const count=info.milestones.filter(x=>x.unlocked).length;
  const next=info.milestones.find(x=>!x.unlocked);
  const planned=info.planned.length;
  root.innerHTML='<div class="insight-kpis"><div><strong>'+info.days+'</strong><small>Días con registros</small></div><div><strong>'+info.consecutive+'</strong><small>Semanas consecutivas activas</small></div><div><strong>'+count+'/'+info.milestones.length+'</strong><small>Logros</small></div></div>'+
   '<section class="insight-goal"><h4>Seguimiento de tu rutina esta semana</h4>'+
   (planned?'<div class="insight-goal-row"><strong>'+info.doneDays.length+' / '+planned+'</strong><span>Sesiones previstas con series registradas</span></div><meter min="0" max="'+planned+'" value="'+info.doneDays.length+'" aria-label="Sesiones previstas registradas"></meter><div class="insight-days">'+info.planned.map(day=>'<span class="'+(info.doneDays.includes(day)?"done":"")+'">'+({1:"Sesión 1",3:"Sesión 2",5:"Sesión 3",2:"Sesión 4",4:"Sesión 5",6:"Sesión 6"}[day])+' <span aria-hidden="true">'+(info.doneDays.includes(day)?"✓":"·")+'</span><span class="insight-sr">'+(info.doneDays.includes(day)?" registrado":" sin registro")+'</span></span>').join("")+'</div>':'<p class="muted">Tu profe todavía no tiene sesiones programadas para tu rutina.</p>')+
   '<p class="muted dash-caption">Se cuenta una sesión al registrar al menos una serie prevista de esa rutina. No es una obligación de entrenar si necesitas descansar.</p></section>'+
   '<section class="moti-achievements"><div class="achievement-heading"><div><h4>Centro de logros</h4><p>Tu colección se desbloquea con tu historial real.</p></div><span class="achievement-rank">'+(count>=24?"Nivel 4":count>=12?"Nivel 3":count>=5?"Nivel 2":"Nivel 1")+'</span></div>'+
   '<div class="achievement-progress"><strong>'+count+' / '+info.milestones.length+' desbloqueados</strong><meter min="0" max="'+info.milestones.length+'" value="'+count+'" aria-label="Logros desbloqueados"></meter><small>Mejor racha: '+info.bestStreak+' semanas activas consecutivas.</small></div>'+
   '<label class="achievement-filter">Colección<select data-achievement-filter><option value="all">Todos</option><option value="earned">Desbloqueados</option><option value="pending">En progreso</option></select></label>'+
   '<div data-achievement-collection>'+badgeCollection(info.milestones,"all")+'</div>'+
   (next?'<p class="muted dash-caption">Próximo logro: '+escape(next.label)+'. '+escape(next.description)+'</p>':'<p class="muted dash-caption">Completaste los logros disponibles.</p>')+
   '<p class="muted dash-caption">Los logros reconocen registros y constancia, no tu nivel físico. No necesitas forzar cargas ni entrenar sin descanso para conseguirlos.</p></section>'+
   '<section class="insight-records"><h4>Récords mejorados esta semana</h4>'+
   (info.improvements.length?'<ul>'+info.improvements.map(item=>'<li><strong>'+escape(item.name)+'</strong><span>'+escape(GymProgress.formatLoad(item.previous))+' → '+escape(GymProgress.formatLoad(item.latest))+'</span></li>').join("")+'</ul>':'<p class="muted">Todavía no hay una mejora de carga comparable respecto a semanas anteriores.</p>')+
   '<p class="muted dash-caption">Los récords describen cargas registradas, no indican que debas aumentar el peso. Solo se usan series realizadas de tu propio historial; no se agregan asistencias manuales antiguas.</p></section>';
  const filter=root.querySelector?.("[data-achievement-filter]");
  if(filter)filter.onchange=()=>{root.querySelector("[data-achievement-collection]").innerHTML=badgeCollection(info.milestones,filter.value)};

 }
 return {GROUPS,dateMs,shift,weekStart,records,groupsFor,countChecks,muscleTotals,personal,render};
})();
