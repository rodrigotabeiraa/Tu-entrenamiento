// Read-only home summary. Uses current-week slot records; no writes, no
// inferred exercise completion, no automatic workload recommendation.
const GymAthleteHome=(()=>{
 const days=[1,3,5,2,4,6],labels={1:"Sesión 1",3:"Sesión 2",5:"Sesión 3",2:"Sesión 4",4:"Sesión 5",6:"Sesión 6"};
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
 // A record is a new best only if there is an earlier, comparable load.
 // Count distinct exercise identities, not every set or first-ever record.
 function monthlyBest(items,today){
  const start=today.slice(0,7)+"-01";
  return items.flatMap(item=>{
   let prior=null,improved=null;
   for(const point of item.points){
    if(point.date>today)continue;
    if(point.date>=start&&prior!==null&&point.load>prior)improved={name:item.name,previous:improved?.previous??prior,latest:point.load};
    prior=prior===null?point.load:Math.max(prior,point.load);
   }
   return improved?[improved]:[];
  });
 }
 function weeklyStreak(records,week){
  const weeks=new Set(records.filter(r=>r.exercises.some(e=>(e.checks||[]).some(x=>x===true))).map(r=>GymInsights.weekStart(r.date)).filter(Boolean));
  let cursor=weeks.has(week)?week:offset(week,-7),count=0;
  while(weeks.has(cursor)){count++;cursor=offset(cursor,-7)}
  return count;
 }
 function extraInsights(plan,history,athlete,week,today,blocked){
  if(blocked)return {records:null,streak:null,chart:null,coach:{title:"Sincronización pendiente",message:"Resuelve las diferencias para consultar tus tendencias."}};
  const slots=GymInsights.records(history,athlete,today);
  const items=GymProgress.build(slots,athlete,today);
  const records=monthlyBest(items,today);
  const chart=items.find(x=>new Set(x.points.map(p=>p.date)).size>1)||items[0]||null;
  const insightCandidates=days.flatMap(day=>(plan?.days?.[day]||[]).filter(GymAdaptive.prescription).map(exercise=>({name:exercise.name,result:GymAdaptive.assess(exercise,history,athlete,day,week,false)})));
  const highlight=insightCandidates.find(x=>x.result.status==="review")||insightCandidates.find(x=>x.result.status==="ready");
  const first=records[0];
  const coach=highlight?{title:highlight.name+" · "+highlight.result.title,message:highlight.result.message}:
   first?{title:"Nuevo récord registrado",message:"Superaste tu carga registrada anterior en "+first.name+". Compara las mismas condiciones y revisa la progresión con tu profe."}:
   {title:"Construyendo tu progreso",message:"Registra tus series y confirma cómo se sintió cada ejercicio para consultar tus tendencias con el profe."};
  return {records,streak:weeklyStreak(slots,week),chart,coach};
 }
 function build(plan,history,athlete,week,today,version,blocked=false){
  const records=Object.values(history||{}).filter(r=>r?.person===athlete&&Array.isArray(r.exercises));
  const activeDays=gymRoutineSlots(plan);
  const visibleDays=days.filter(day=>activeDays.includes(day)||records.some(r=>r.week===week&&Number(r.day)===day&&recordedTrainingDate(r)<=today&&r.exercises.some(e=>(e.checks||[]).some(c=>c===true))));
  const slots=visibleDays.map(day=>{
   const planned=plan?.days?.[day]||[];
   const stored=records.find(r=>r.week===week&&Number(r.day)===day&&recordedTrainingDate(r)<=today);
   // Reconcile a copy only, to describe the same expected series as opening the
   // workout. Never persist from the home screen.
   let exercises=stored?.exercises||planned.map(e=>gymPlannedExercise(e,version));
   if(stored&&Number.isSafeInteger(version)&&version>0)exercises=reconcileGymRoutineSession(stored.exercises,planned,version);
   const c=counts(exercises),completion=c.expected>0&&c.done===c.expected;
   const hasRecords=c.done+c.extras>0;
   const groupNames=[...new Set(planned.flatMap(e=>(e.parts?.length?e.parts:[e]).map(part=>exerciseMuscles[part.kind]||"Otros")))];
   return {day,label:labels[day],ordinal:days.indexOf(day)+1,date:hasRecords&&stored?.date?stored.date:null,planned:planned.length,groups:groupNames,
    ...c,hasRecords,completion,available:planned.length>0||hasRecords,phase:completion?"complete":hasRecords?"started":planned.length?"planned":"empty"};
  });
  // Slot IDs 1/3/5 are stable storage identifiers, not weekday assignments.
  // A partially logged planned slot takes precedence; completed slots are
  // never suggested again merely because their former weekday is approaching.
  const pending=slots.filter(s=>s.planned>0&&!s.completion);
  const explicit=Number.isInteger(plan?.sessionCount),plannedSlots=explicit?activeDays.length:slots.filter(s=>s.planned).length;
  const completedSlots=slots.filter(s=>s.planned&&s.completion).length;
  const weekComplete=plannedSlots>0&&completedSlots===plannedSlots;
  const lastRecorded=slots.filter(s=>s.hasRecords).sort((a,b)=>(b.date||"").localeCompare(a.date||"")||b.ordinal-a.ordinal)[0];
  const target=pending.find(s=>s.hasRecords)||pending[0]||lastRecorded||slots.find(s=>s.available)||slots[0];
  const attendance=trainingAttendance(athlete,records,today);
  const actualWeek=records.filter(r=>{const d=recordedTrainingDate(r);return d>=week&&d<=today});
  const actualSeries=actualWeek.reduce((sum,r)=>{const c=counts(r.exercises);return sum+c.done+c.extras},0);
  return {week,today,slots,target,pending,weekComplete,attendance:attendance.length,weekAttendance:attendance.filter(d=>d>=week&&d<=today).length,
   trainedSlots:slots.filter(s=>s.planned&&s.hasRecords).length,completedSlots,plannedSlots,actualSeries,blocked};
 }
 function chartMarkup(item,blocked){
  if(blocked)return '<p class="home-secondary">Consulta la evolución al resolver la sincronización.</p>';
  if(!item)return '<p class="home-secondary">Registra cargas en series realizadas para ver tu evolución.</p>';
  const points=item.points.slice(-8),toKg=n=>n*0.45359237,format=n=>n.toLocaleString("es-UY",{maximumFractionDigits:1});
  const latest=points.at(-1),label='<p class="home-chart-subtitle">'+safe(item.name)+' · kg registrados</p>';
  if(points.length<2)return label+'<div class="home-chart-single"><strong>'+safe(format(toKg(latest.load)))+' kg</strong><p class="home-secondary">Una sesión registrada; todavía no hay una tendencia.</p></div>';
  const loads=points.map(p=>toKg(p.load)),low=Math.min(...loads),high=Math.max(...loads);
  const rawStep=Math.max(1,(high-low)/3),scale=10**Math.floor(Math.log10(rawStep));
  const step=([1,2,5,10].find(n=>n*scale>=rawStep)||10)*scale;
  const min=Math.max(0,Math.floor(low/step)*step),max=Math.max(min+3*step,Math.ceil(high/step)*step);
  const left=39,right=299,top=12,bottom=105;
  const y=n=>bottom-(n-min)/(max-min)*(bottom-top);
  const coords=loads.map((n,i)=>[left+i*(right-left)/(loads.length-1),y(n)]);
  const marks=Array.from({length:Math.round((max-min)/step)+1},(_,i)=>min+i*step);
  const description=points.map(p=>pretty(p.date)+": "+format(toKg(p.load))+" kg").join("; ");
  const grid=marks.map(n=>'<text x="2" y="'+(y(n)+4)+'" class="home-chart-axis">'+safe(format(n))+'</text><path d="M'+left+' '+y(n)+' H'+right+'" class="home-chart-grid"/>').join("");
  const line=coords.map(c=>c.join(",")).join(" ");
  return label+'<svg class="home-chart" viewBox="0 0 310 116" role="img" aria-label="'+safe("Cargas registradas: "+description)+'">'+grid+'<polygon points="'+left+','+bottom+' '+line+' '+right+','+bottom+'" class="home-chart-area"/><polyline points="'+line+'" class="home-chart-line"/>'+coords.map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="3.6" class="home-chart-dot"/>').join("")+'</svg><div class="home-chart-dates"><span>'+safe(points[0].date.slice(5).split("-").reverse().join("/"))+'</span><span>'+safe(latest.date.slice(5).split("-").reverse().join("/"))+'</span></div><p class="home-chart-caption">Cargas máximas registradas.</p>';
 }
 function render(root,data,openRoutine,openPanel,insights,extrasRoot){
  if(!root)return;
  const t=data.target,has=t.available,complete=data.weekComplete,hasPending=data.pending.length>0;
  const status=complete?"Semana completada":!hasPending&&data.plannedSlots>data.completedSlots?"Sesiones por planificar":hasPending?(t.hasRecords?"Sesión en curso":"Próxima sesión"):has?"Sesión registrada":"Sin rutina disponible";
  const button=complete?"Ver resumen semanal":hasPending?(t.hasRecords?"Continuar entrenamiento":"Comenzar entrenamiento"):has?"Ver sesión registrada":"Consultar rutina";
  const groupTitle=complete?"¡Objetivo semanal cumplido!":t.groups.length?t.groups.map((g,i)=>i===0?g:g.toLocaleLowerCase("es-UY")).join(t.groups.length===2?" y ":" · "):has?t.label:"Tu rutina";
  const detail=complete?data.completedSlots+" de "+data.plannedSlots+" sesiones completas":has?t.label+" · "+t.planned+" "+(t.planned===1?"ejercicio":"ejercicios")+" · "+t.expected+" series":"Todavía no hay ejercicios programados.";
  const percentage=t.expected?Math.min(100,Math.round(t.done/t.expected*100)):0;
  const icon='<svg viewBox="0 0 24 24" width="25" height="25" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="4" height="10" rx="1"/><rect x="17" y="7" width="4" height="10" rx="1"/><path d="M7 12h10M1 10v4M23 10v4"/></svg>';
  const spark='<svg viewBox="0 0 24 24" width="25" height="25" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 2 14.8 9.2 22 12 14.8 14.8 12 22 9.2 14.8 2 12 9.2 9.2Z"/></svg>';
  root.innerHTML='<section class="home-training"><div class="home-hero-top"><span class="home-availability">'+safe(status)+'</span>'+icon+'</div><h2>'+safe(groupTitle)+'</h2><p class="home-detail">'+safe(detail)+'</p>'+
   (complete?'<p class="home-training-date">Tus sesiones previstas están registradas. Podés revisar tu progreso o descansar.</p>':hasPending?'<p class="home-training-date">Entrená los días que te queden mejor, a tu ritmo.</p>':t.date?'<p class="home-training-date">Registrada el '+safe(pretty(t.date))+'</p>':'')+
   (!complete&&t.hasRecords&&t.expected?'<div class="home-series-label"><span>Series previstas realizadas</span><strong>'+t.done+'/'+t.expected+'</strong></div><div class="home-progress-track" role="progressbar" aria-label="Series previstas realizadas" aria-valuemin="0" aria-valuemax="'+t.expected+'" aria-valuenow="'+Math.min(t.done,t.expected)+'"><span style="width:'+percentage+'%"></span></div>':'')+
   (!complete&&t.extras?'<p class="home-extra">+'+t.extras+' series extra registradas</p>':'')+
   (data.blocked?'<p class="home-warning">Hay diferencias de sincronización pendientes. Los datos visibles son los de este navegador.</p>':'')+
   '<button type="button" class="home-cta" data-home-start>'+safe(button)+'</button>'+
   '<div class="home-week home-sequence"><div class="home-section-heading"><h3>Sesiones de la semana</h3><span>'+safe(data.week.split("-").reverse().slice(0,2).join("/"))+' – '+safe(offset(data.week,6).split("-").reverse().slice(0,2).join("/"))+'</span></div><div class="home-week-days">'+data.slots.map(s=>
    '<button type="button" class="home-day" data-home-day="'+s.day+'" data-state="'+s.phase+'" '+(hasPending&&s.day===t.day?'aria-current="step"':"")+'><span>'+safe(s.label)+'</span><strong aria-hidden="true">'+(s.phase==="complete"?"✓":s.ordinal)+'</strong><small>'+(s.phase==="complete"?"Completa":s.phase==="started"?s.done+"/"+s.expected+" series":s.phase==="planned"?"Pendiente":s.hasRecords?"Registrada":"Sin plan")+'</small>'+(s.date?'<small>'+safe(s.date.split("-").reverse().slice(0,2).join("/"))+'</small>':'')+'</button>'
   ).join("")+'</div><p class="home-secondary home-week-note">'+data.weekAttendance+' días activos · '+data.actualSeries+' series registradas esta semana</p></div></section>'+
   '<section class="home-kpis" aria-label="Resumen de tu progreso"><button class="home-kpi" type="button" data-home-panel="summary"><span>Esta semana</span><strong>'+(data.plannedSlots?data.completedSlots+'/'+data.plannedSlots:'—')+'</strong><small>Sesiones completas</small></button><button class="home-kpi" type="button" data-home-panel="insights"><span>Récords nuevos</span><strong class="home-accent">'+(insights.records===null?"—":"+"+insights.records.length)+'</strong><small>Este mes</small></button><button class="home-kpi" type="button" data-home-panel="insights"><span>Constancia</span><strong>'+(insights.streak===null?"—":insights.streak)+'</strong><small>Semanas seguidas</small></button></section>'+
   '<section class="dash-card home-coach"><div class="home-card-title">'+spark+'<h3>MOTI Coach</h3></div><p class="home-coach-observation"><strong>'+safe(insights.coach.title)+'.</strong> '+safe(insights.coach.message)+'</p><button class="home-text-action" type="button" data-home-panel="progress">Ver análisis y recomendaciones <span aria-hidden="true">→</span></button></section>'+
   '<section class="dash-card home-chart-card"><div class="home-section-heading"><h3>Evolución de fuerza</h3><button class="home-text-action" type="button" data-home-panel="progress">Ver todo →</button></div>'+chartMarkup(insights.chart,data.blocked)+'</section>'+
   '<section class="dash-card home-news"><div class="home-section-heading"><h3>Mi profe</h3><button class="home-text-action" type="button" data-home-refresh>Actualizar</button></div><div data-home-notices role="status" aria-live="polite"><p class="muted">Consultando respuestas…</p></div><button class="home-text-action home-news-link" type="button" data-home-panel="messages">Ir a mensajes y alternativas →</button></section>'+
   '<section class="home-shortcuts"><h3>Mi entrenamiento</h3><div class="home-shortcut-grid">'+[
    ["summary","▤","Resumen semanal","Sesiones e informes"],["insights","◎","Mapa y logros","Actividad por músculo"],["recovery","◷","Recuperación","Diario personal"],["body","◇","Datos corporales","Mis mediciones"],["account","○","Mi cuenta","Acceso y contraseña"]
   ].map(([key,symbol,title,subtitle])=>'<button class="home-shortcut" type="button" data-home-panel="'+key+'"><span class="home-shortcut-symbol" aria-hidden="true">'+symbol+'</span><strong>'+title+'</strong><small>'+subtitle+'</small></button>').join("")+'</div></section>';
  root.querySelector("[data-home-start]").onclick=()=>complete?openPanel("summary"):openRoutine(t.day);
  root.querySelectorAll("[data-home-day]").forEach(b=>b.onclick=()=>openRoutine(Number(b.dataset.homeDay)));
  root.querySelectorAll("[data-home-panel]").forEach(b=>b.onclick=()=>openPanel(b.dataset.homePanel));
  if(extrasRoot){
   // Keep other features accessible from Perfil, not in the initial dashboard.
   for(const selector of [".home-shortcuts",".home-news"]){
    const section=root.querySelector(selector);
    if(section)extrasRoot.append(section);
   }
  }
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
 return {build,counts,render,point,readSeen,markSeen,noticeRows,renderNotices,newer,monthlyBest,weeklyStreak,extraInsights,chartMarkup};
})();
