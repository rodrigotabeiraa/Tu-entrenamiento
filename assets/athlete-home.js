// Read-only home summary. Uses current-week slot records; no writes, no
// inferred exercise completion, no automatic workload recommendation.
const GymAthleteHome=(()=>{
 const days=[1,3,5],labels={1:"Lunes",3:"Miércoles",5:"Viernes"};
 const short={1:"Lun",3:"Mié",5:"Vie"};
 const safe=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const offset=(week,n)=>{const date=new Date(week+"T12:00:00Z");date.setUTCDate(date.getUTCDate()+n);return date.toISOString().slice(0,10)};
 const pretty=date=>new Date(date+"T12:00:00Z").toLocaleDateString("es-UY",{weekday:"long",day:"numeric",month:"long",timeZone:"UTC"});
 function counts(exercises){
  let expected=0,done=0,extras=0;
  for(const e of exercises||[]){
   expected+=gymExpectedSeries(e);
   for(const [i,checked] of (e.checks||[]).entries()){
    if(checked!==true)continue;
    if(e.isExtra||i>=e.sets)extras++;else done++;
   }
  }
  return {expected,done,extras};
 }
 function build(plan,history,athlete,week,today,version,blocked=false){
  const records=Object.values(history||{}).filter(r=>r?.person===athlete&&Array.isArray(r.exercises));
  const slots=days.map(day=>{
   const scheduledDate=offset(week,day-1),planned=plan?.days?.[day]||[];
   const stored=records.find(r=>r.week===week&&Number(r.day)===day&&recordedTrainingDate(r)<=today);
   // Reconcile a copy only, to describe the same expected series as opening the
   // workout. Never persist from the home screen.
   let exercises=stored?.exercises||planned.map(e=>gymPlannedExercise(e,version));
   if(stored&&Number.isSafeInteger(version)&&version>0)exercises=reconcileGymRoutineSession(stored.exercises,planned,version);
   const c=counts(exercises),completion=c.expected>0&&c.done===c.expected;
   const hasRecords=c.done+c.extras>0;
   const groupNames=[...new Set(planned.flatMap(e=>(e.parts?.length?e.parts:[e]).map(part=>exerciseMuscles[part.kind]||"Otros")))];
   return {day,label:labels[day],short:short[day],date:scheduledDate,planned:planned.length,groups:groupNames,
    ...c,hasRecords,completion,available:planned.length>0||hasRecords,phase:completion?"complete":hasRecords?"started":planned.length?"planned":"empty"};
  });
  const todaySlot=slots.find(s=>s.date===today&&s.available);
  const upcoming=slots.find(s=>s.date>today&&s.planned>0);
  const target=todaySlot||upcoming||[...slots].reverse().find(s=>s.available)||slots[0];
  const attendance=trainingAttendance(athlete,records,today);
  const actualWeek=records.filter(r=>{const d=recordedTrainingDate(r);return d>=week&&d<=today});
  const actualSeries=actualWeek.reduce((sum,r)=>{const c=counts(r.exercises);return sum+c.done+c.extras},0);
  return {week,today,slots,target,todaySlot,upcoming,attendance:attendance.length,weekAttendance:attendance.filter(d=>d>=week&&d<=today).length,
   trainedSlots:slots.filter(s=>s.planned&&s.hasRecords).length,plannedSlots:slots.filter(s=>s.planned).length,actualSeries,blocked};
 }
 function render(root,data,openRoutine,openPanel){
  if(!root)return;
  const t=data.target,active=Boolean(data.todaySlot),next=Boolean(!active&&data.upcoming),has=t.available;
  const title=active?(t.completion?"Entrenamiento de hoy registrado":t.hasRecords?"Continuá tu entrenamiento":"Tu entrenamiento de hoy"):next?"Próximo día de rutina":has?"Tu rutina de esta semana":"Tu rutina";
  const button=active&&t.hasRecords&&!t.completion?"Continuar entrenamiento":active&&t.completion?"Ver entrenamiento de hoy":"Ver rutina";
  const detail=has?t.label+" · "+t.planned+" "+(t.planned===1?"ejercicio":"ejercicios")+(t.groups.length?" · "+t.groups.join(" / "):""):"Todavía no hay ejercicios programados.";
  const percentage=t.expected?Math.min(100,Math.round(t.done/t.expected*100)):0;
  root.innerHTML='<section class="home-training"><div class="home-date">'+safe(pretty(data.today))+'</div><div class="home-hero-content"><div><h2>'+safe(title)+'</h2><p class="home-detail">'+safe(detail)+'</p></div>'+
   (has?'<div class="home-hero-progress"><strong>'+t.done+'<span>/'+t.expected+'</span></strong><small>series previstas</small></div>':'')+'</div>'+
   (has?'<div class="home-progress-track" role="progressbar" aria-label="Series previstas realizadas" aria-valuemin="0" aria-valuemax="'+Math.max(1,t.expected)+'" aria-valuenow="'+Math.min(t.done,Math.max(1,t.expected))+'"><span style="width:'+percentage+'%"></span></div>':'')+
   (t.extras?'<p class="home-extra">+'+t.extras+' series extra registradas</p>':'')+
   (data.blocked?'<p class="home-warning">Hay diferencias de sincronización pendientes. Los datos visibles son los de este navegador.</p>':'')+
   '<button type="button" class="next home-cta" data-home-start>'+safe(button)+' →</button></section>'+
   '<section class="dash-card home-week"><div class="home-section-heading"><h3>Tu semana</h3><span>'+safe(data.week.split("-").reverse().slice(0,2).join("/"))+' – '+safe(offset(data.week,6).split("-").reverse().slice(0,2).join("/"))+'</span></div><div class="home-week-days">'+data.slots.map(s=>
    '<button type="button" class="home-day" data-home-day="'+s.day+'" data-state="'+s.phase+'" '+(s.date===data.today?'aria-current="date"':"")+'><span>'+s.short+'</span><strong>'+s.date.slice(-2)+'</strong><small>'+ (s.phase==="complete"?"Completo":s.phase==="started"?s.done+"/"+s.expected+" series":s.phase==="planned"?s.planned+" ejercicios":"Sin plan")+'</small></button>'
   ).join("")+'</div><div class="home-metrics"><div><strong>'+data.weekAttendance+'</strong><span>Días activos esta semana</span></div><div><strong>'+data.actualSeries+'</strong><span>Series registradas</span></div><div><strong>'+data.attendance+'</strong><span>Días de entrenamiento</span></div></div></section>'+
   '<section class="dash-card home-news"><div class="home-section-heading"><h3>Mi profe</h3><button class="plain" type="button" data-home-refresh>Actualizar</button></div><div data-home-notices role="status" aria-live="polite"><p class="muted">Consultando respuestas…</p></div><button class="plain home-news-link" type="button" data-home-panel="messages">Ir a mensajes y alternativas →</button></section>'+
   '<section class="home-shortcuts"><h3>Mi entrenamiento</h3><div class="home-shortcut-grid">'+[
    ["progress","↗","Mi progreso","Cargas y evolución"],["insights","◎","Mapa y logros","Actividad por músculo"],["recovery","◷","Recuperación","Diario personal"],["body","◇","Datos corporales","Mis mediciones"],["account","○","Mi cuenta","Acceso y contraseña"]
   ].map(([key,symbol,title,subtitle])=>'<button class="plain home-shortcut" type="button" data-home-panel="'+key+'"><span class="home-shortcut-symbol" aria-hidden="true">'+symbol+'</span><strong>'+title+'</strong><small>'+subtitle+'</small></button>').join("")+'</div></section>';
  root.querySelector("[data-home-start]").onclick=()=>openRoutine(t.day);
  root.querySelectorAll("[data-home-day]").forEach(b=>b.onclick=()=>openRoutine(Number(b.dataset.homeDay)));
  root.querySelectorAll("[data-home-panel]").forEach(b=>b.onclick=()=>openPanel(b.dataset.homePanel));
 }
 // Local visit markers only, not message bodies, not server read receipts.
 const seenKey=id=>"gym-home-seen-v1:"+id;
 const point=(row,field)=>row?.id&&typeof row[field]==="string"?{id:row.id,time:row[field]}:null;
 function readSeen(storage,id){try{return JSON.parse(storage.getItem(seenKey(id)))||{}}catch{return {}}}
 function newer(candidate,previous){return Boolean(candidate&&(!previous||candidate.time>previous.time||candidate.time===previous.time&&candidate.id>previous.id))}
 function markSeen(storage,id,latest){
  try{const old=readSeen(storage,id);for(const k of ["message","decision"])if(newer(latest[k],old[k]))old[k]=latest[k];storage.setItem(seenKey(id),JSON.stringify(old));return true}catch{return false}
 }
 function noticeRows(message,decision,seen){
  return {message:point(message,"created_at"),decision:point(decision,"decided_at"),
   messageNew:newer(point(message,"created_at"),seen.message),decisionNew:newer(point(decision,"decided_at"),seen.decision),
   decisionStatus:decision?.status};
 }
 function renderNotices(root,rows){
  root.replaceChildren();
  const item=(title,caption,newFlag)=>{
   const entry=document.createElement("div");entry.className="home-notice";
   const text=document.createElement("div"),strong=document.createElement("strong"),small=document.createElement("small");strong.textContent=title;small.textContent=caption;text.append(strong,small);entry.append(text);
   if(newFlag){const badge=document.createElement("span");badge.className="home-new";badge.textContent="Nueva";entry.append(badge)}
   root.append(entry);
  };
  if(rows.message)item("Mensaje del profe","Último mensaje · "+new Date(rows.message.time).toLocaleDateString("es-UY"),rows.messageNew);
  if(rows.decision)item("Alternativa "+(rows.decisionStatus==="approved"?"aprobada":"no aprobada"),"Decisión · "+new Date(rows.decision.time).toLocaleDateString("es-UY"),rows.decisionNew);
  if(!rows.message&&!rows.decision){const p=document.createElement("p");p.className="muted";p.textContent="No hay respuestas del profe todavía.";root.append(p)}
 }
 return {build,counts,render,point,readSeen,markSeen,noticeRows,renderNotices,newer};
})();
