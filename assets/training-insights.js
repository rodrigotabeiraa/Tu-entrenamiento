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
   if(session?.person!==athlete||!Array.isArray(session.exercises)||![1,3,5].includes(Number(session.day))||dateMs(session.week)===null||weekStart(session.week)!==session.week)continue;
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
  const planned=[1,3,5].filter(day=>Array.isArray(plan?.days?.[day])&&plan.days[day].some(e=>!e.isExtra&&!e.routineRetired&&Number.isInteger(e.sets)&&e.sets>0));
  const doneDays=planned.filter(day=>active.some(s=>s.week===current&&s.day===day&&s.date>=current&&s.date<=today&&s.exercises.some(e=>!e.isExtra&&!e.routineRetired&&Number.isInteger(e.sets)&&Array.isArray(e.checks)&&e.checks.slice(0,e.sets).some(x=>x===true))));
  const milestones=[{label:"Primer entrenamiento registrado",value:dates.length,target:1},{label:"5 días registrados",value:dates.length,target:5},{label:"10 días registrados",value:dates.length,target:10},{label:"25 días registrados",value:dates.length,target:25},{label:"50 días registrados",value:dates.length,target:50},{label:"3 semanas con actividad registrada",value:weeks.size,target:3}].map(x=>({...x,unlocked:x.value>=x.target}));
  // Only previously comparable records can produce a new personal best.
  const comparisons=GymProgress.build(sessions,athlete,today);
  const improvements=[];
  for(const item of comparisons){
   const before=item.points.filter(p=>p.date<current),during=item.points.filter(p=>p.date>=current&&p.date<=today);
   if(!before.length||!during.length)continue;
   const previous=Math.max(...before.map(p=>p.load)),latest=Math.max(...during.map(p=>p.load));
   if(latest>previous)improvements.push({name:item.name,previous,latest});
  }
  return {days:dates.length,weeks:weeks.size,consecutive,planned,doneDays,milestones,improvements};
 }
 const escape=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 function render(root,history,athlete,today,plan,blocked=false){
  if(!root)return;
  if(blocked){root.textContent="Resuelve las diferencias de sincronización para consultar tus logros.";return}
  const info=personal(history,athlete,today,plan);
  const count=info.milestones.filter(x=>x.unlocked).length;
  const next=info.milestones.find(x=>!x.unlocked);
  const planned=info.planned.length;
  root.innerHTML='<div class="insight-kpis"><div><strong>'+info.days+'</strong><small>Días con registros</small></div><div><strong>'+info.consecutive+'</strong><small>Semanas consecutivas activas</small></div><div><strong>'+count+'/'+info.milestones.length+'</strong><small>Logros</small></div></div>'+
   '<section class="insight-goal"><h4>Seguimiento de tu rutina esta semana</h4>'+
   (planned?'<div class="insight-goal-row"><strong>'+info.doneDays.length+' / '+planned+'</strong><span>Días programados con series registradas</span></div><meter min="0" max="'+planned+'" value="'+info.doneDays.length+'" aria-label="Días programados registrados"></meter><div class="insight-days">'+info.planned.map(day=>'<span class="'+(info.doneDays.includes(day)?"done":"")+'">'+({1:"Lun",3:"Mié",5:"Vie"}[day])+' <span aria-hidden="true">'+(info.doneDays.includes(day)?"✓":"·")+'</span><span class="insight-sr">'+(info.doneDays.includes(day)?" registrado":" sin registro")+'</span></span>').join("")+'</div>':'<p class="muted">Tu profe todavía no tiene días programados para tu rutina.</p>')+
   '<p class="muted dash-caption">Se cuenta un día al registrar al menos una serie de la rutina. No es una obligación de entrenar si necesitas descansar.</p></section>'+
   '<h4>Logros personales</h4><div class="insight-badges">'+info.milestones.map(m=>'<div class="insight-badge '+(m.unlocked?"unlocked":"locked")+'"><span class="insight-medal" aria-hidden="true">'+(m.unlocked?"✓":"○")+'</span><div><strong>'+escape(m.label)+'</strong><small>'+(m.unlocked?"Conseguido":Math.min(m.value,m.target)+" de "+m.target)+'</small></div></div>').join("")+'</div>'+
   (next?'<p class="muted dash-caption">Próximo logro: '+escape(next.label)+'.</p>':'<p class="muted dash-caption">Completaste los logros disponibles.</p>')+
   '<section class="insight-records"><h4>Récords mejorados esta semana</h4>'+
   (info.improvements.length?'<ul>'+info.improvements.map(item=>'<li><strong>'+escape(item.name)+'</strong><span>'+escape(GymProgress.formatLoad(item.previous))+' → '+escape(GymProgress.formatLoad(item.latest))+'</span></li>').join("")+'</ul>':'<p class="muted">Todavía no hay una mejora de carga comparable respecto a semanas anteriores.</p>')+
   '<p class="muted dash-caption">Los récords describen cargas registradas, no indican que debas aumentar el peso. Solo se usan series realizadas de tu propio historial; no se agregan asistencias manuales antiguas.</p></section>';
 }
 return {GROUPS,dateMs,shift,weekStart,records,groupsFor,countChecks,muscleTotals,personal,render};
})();
