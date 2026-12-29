// Shared coach workspace. Server policies, not this UI, enforce ownership and
// decision permissions. No local cache of conversations or approvals.
const GymCoachWorkspace=(()=>{
 const DAYS=[1,3,5,2,4,6],labels={1:"Sesión 1",3:"Sesión 2",5:"Sesión 3",2:"Sesión 4",4:"Sesión 5",6:"Sesión 6"},statusLabels={pending:"Pendiente",approved:"Aprobada",rejected:"Rechazada"};
 const tables={templates:"gym_routine_templates",messages:"gym_coach_messages",requests:"gym_alternative_requests",radar:"gym_radar_reviews"};
 const safe=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const uuid=()=>crypto.randomUUID();
 // Unsaved message drafts are kept only in this signed-in page session.
 // Never write message content to localStorage or another account's draft.
 const messageDrafts=new Map();
 const draftKey=(viewer,target)=>viewer+"|"+target;
 function saveMessageDraft(viewer,target,value,sendId=null){
  if(!viewer||!target)return;
  const key=draftKey(viewer,target);
  if(value)messageDrafts.set(key,{value,sendId});else messageDrafts.delete(key);
 }
 function messageDraft(viewer,target){return messageDrafts.get(draftKey(viewer,target))||{value:"",sendId:null}}
 function clearDrafts(viewer){for(const key of messageDrafts.keys())if(key.startsWith(viewer+"|"))messageDrafts.delete(key)}
 const point=(row,field)=>row?.id&&typeof row[field]==="string"?{id:row.id,time:row[field]}:null;
 const date=value=>new Date(value).toLocaleString("es-UY",{dateStyle:"short",timeStyle:"short"});
 const text=(value,max)=>{const s=String(value??"").trim();if(!s||s.length>max)throw Error("Completa un texto válido (máximo "+max+" caracteres).");return s};
 // Only copy the exercise prescription, never athlete names, weights, logs,
 // feedback, account identifiers, or the source routine's exercise IDs.
 function cleanExercise(exercise){
  if(!isGymRoutineExercise(exercise))throw Error("Revisa los ejercicios de la rutina.");
  if(typeof exercise.reps==="number"&&(!Number.isFinite(exercise.reps)||exercise.reps<1))throw Error("Revisa las repeticiones.");
  const clean={name:text(exercise.name,150),kind:text(exercise.kind,100),sets:exercise.sets,
   reps:typeof exercise.reps==="number"?exercise.reps:text(exercise.reps,100),
   steps:exercise.steps.slice()};
  if(exercise.parts?.length)clean.parts=exercise.parts.map(p=>({kind:text(p.kind,100),label:text(p.label,150)}));
  return clean;
 }
 function templateDays(plan){
  if(!isGymRoutinePlan(plan))throw Error("La rutina todavía no es válida.");
  const result=Object.fromEntries((Number.isInteger(plan.sessionCount)?DAYS:[1,3,5]).map(day=>[day,(plan.days[day]||[]).map(cleanExercise)]));
  if(!DAYS.some(day=>result[day].length))throw Error("Agrega al menos un ejercicio antes de crear una plantilla.");
  if(new TextEncoder().encode(JSON.stringify(result)).length>110000)throw Error("La plantilla es demasiado grande.");
  return result;
 }
 function applyTemplate(template,current,makeId=()=> "ex-"+uuid()){
  const count=Number.isInteger(template.session_count)?template.session_count:3;
  const input={name:"Plantilla",days:template.days};
  if(Number.isInteger(template.session_count)||Object.hasOwn(template.days||{},"2")){
   input.sessionCount=count;input.days=Object.fromEntries(DAYS.map(d=>[d,template.days[d]||[]]));
  }
  const clean=templateDays(input),existing=normalizeGymRoutine(current);
  const plan=Number.isInteger(template.session_count)||Number.isInteger(current.sessionCount)?
   {...gymCreateRoutine(current.name,count),days:Object.fromEntries(DAYS.map(d=>[d,clean[d]||[]]))}:{name:current.name,days:clean};
  const used=new Set();
  // Reuse identity only for a unique same-day original movement/name,
  // otherwise create a new ID so old weights cannot attach to a new movement.
  for(const day of DAYS)for(const item of (plan.days[day]||[])){
   const key=gymLegacyExerciseKey(item);
   const matches=(existing.days[day]||[]).filter(e=>gymLegacyExerciseKey(e)===key);
   const repeats=(plan.days[day]||[]).filter(e=>gymLegacyExerciseKey(e)===key);
   const same=matches.length===1&&repeats.length===1&&!used.has(matches[0].id);
   item.id=same?matches[0].id:makeId();used.add(item.id);
  }
  return normalizeGymRoutine(plan);
 }
 function requestFields(session,version,original,candidate,sets,reps){
  if(!session||!DAYS.includes(Number(session.day))||!Number.isSafeInteger(version)||version<1||!gymPlanExerciseId(original)||
    !Number.isInteger(sets)||sets<1||sets>30||!Number.isInteger(reps)||reps<1||reps>100)throw Error("Actualiza la rutina y revisa las series y repeticiones.");
  return {week_start:session.week,training_day:Number(session.day),routine_version:version,original_id:gymPlanExerciseId(original),
   original_name:text(original.name,150),original_kind:text(original.kind,100),candidate_name:text(candidate.name,150),
   candidate_kind:text(candidate.kind,100),sets,reps};
 }
 const matchesRequest=(row,fields,profileId)=>row?.profile_id===profileId&&Object.entries(fields).every(([key,value])=>row[key]===value);
 const exactRequest=(rows,fields,profileId)=>rows.find(row=>matchesRequest(row,fields,profileId))||null;
 function api(client,base,key,uid,fetcher=fetch){
  async function call(table,{method="GET",filters={},row,offset=0,limit=50,order="created_at.desc,id.desc",signalKeys=null,guard=()=>true}={}){
   if(!Object.values(tables).includes(table)||!uid||!guard())throw Error("La sesión cambió. Vuelve a abrir esta pantalla.");
   const {data,error}=await client.auth.getSession();
   if(error||data.session?.user?.id!==uid||!guard())throw Error("Inicia sesión nuevamente.");
   const params=new URLSearchParams();
   for(const [column,value] of Object.entries(filters))params.set(column,"eq."+String(value));
   if(signalKeys){if(table!==tables.radar||!signalKeys.length||signalKeys.length>50||signalKeys.some(k=>!(/^[0-9a-f]{16}$/).test(k)))throw Error("Selección de radar no válida.");params.set("signal_key","in.("+signalKeys.join(",")+")") }
   if(method==="GET"){params.set("select","*");params.set("order",order);params.set("offset",String(offset));params.set("limit",String(limit))}
   let response;
   try{response=await fetcher(base+"/rest/v1/"+table+"?"+params,{method,headers:{apikey:key,Authorization:"Bearer "+data.session.access_token,
    ...(method!=="GET"?{"Content-Type":"application/json",Prefer:"return=representation"}:{})},...(row?{body:JSON.stringify(row)}:{})})}
   catch{throw Error("No se pudo conectar. Comprueba internet y actualiza antes de volver a intentar.")}
   const result=await response.json().catch(()=>null);
   if(!guard())throw Error("La pantalla cambió.");
   if(!response.ok||!Array.isArray(result))throw Error(response.status===409?"Ya existe una solicitud o registro igual. Actualiza para consultarlo.":"No se pudo completar la operación. Revisa permisos, conexión o versión de la rutina.");
   if(method!=="GET"&&result.length!==1)throw Error("El registro cambió o no está disponible. Actualiza antes de continuar.");
   return result;
  }
  return {
   radarReviews:async(keys,guard)=>{const result=[];for(let i=0;i<keys.length;i+=50)result.push(...await call(tables.radar,{signalKeys:keys.slice(i,i+50),limit:100,guard}));return result},
   radarHistory:(guard)=>call(tables.radar,{limit:50,guard}),
   reviewRadar:(row,guard)=>call(tables.radar,{method:"POST",row,guard}),
   templates:(offset,guard)=>call(tables.templates,{offset,guard}),
   createTemplate:(row,guard)=>call(tables.templates,{method:"POST",row,guard}),
   removeTemplate:(id,guard)=>call(tables.templates,{method:"DELETE",filters:{id},guard}),
   messages:(id,offset,guard)=>call(tables.messages,{filters:{profile_id:id},offset,guard}),
   latestCoachMessage:(id,guard)=>call(tables.messages,{filters:{profile_id:id,sender_role:"coach"},limit:1,guard}),
   messageById:(id,profileId,guard)=>call(tables.messages,{filters:{id,profile_id:profileId},limit:1,guard}),
   recentDecisions:(id,guard)=>call(tables.requests,{filters:{profile_id:id},limit:5,order:"decided_at.desc.nullslast,id.desc",guard}),
   send:(row,guard)=>call(tables.messages,{method:"POST",row,guard}),
   requests:(id,offset,guard)=>call(tables.requests,{filters:{...(id?{profile_id:id}:{})},offset,guard}),
   pending:(id,guard)=>call(tables.requests,{filters:{status:"pending",...(id?{profile_id:id}:{})},limit:100,order:"created_at.asc,id.asc",guard}),
   // Query the complete immutable key, not just the first page of requests.
   exact:(id,fields,guard)=>call(tables.requests,{filters:{profile_id:id,...fields},limit:2,guard}),
   request:(row,guard)=>call(tables.requests,{method:"POST",row,guard}),
   decide:(id,status,note,guard)=>call(tables.requests,{method:"PATCH",filters:{id,status:"pending"},row:{status,decision_note:note},guard})
  };
 }
 function createNode(tag,value,cls){const n=document.createElement(tag);if(value!=null)n.textContent=value;if(cls)n.className=cls;return n}
 function requestCard(row,coach,decide){
  const card=createNode("article",null,"workspace-entry");
  card.append(createNode("strong",row.original_name+" → "+row.candidate_name),
   createNode("p",labels[row.training_day]+" · Semana "+row.week_start+" · Rutina v"+row.routine_version+" · "+row.sets+" series de "+row.reps+" reps","muted"),
   createNode("span",statusLabels[row.status]||"Estado desconocido","workspace-state workspace-"+row.status));
  if(row.decision_note)card.append(createNode("p",row.decision_note,"workspace-message"));
  if(row.decided_at)card.append(createNode("small","Decisión: "+date(row.decided_at),"muted"));
  if(coach&&row.status==="pending"){
   const actions=createNode("div",null,"workspace-actions"),note=createNode("textarea");
   note.maxLength=1000;note.placeholder="Indicaciones (opcional)";note.setAttribute("aria-label","Indicaciones para esta solicitud");
   card.append(note);
   for(const [value,label] of [["approved","Aprobar"],["rejected","No aprobar"]]){
    const button=createNode("button",label,value==="approved"?"next":"plain");button.type="button";
    button.onclick=async()=>{if(!confirm((value==="approved"?"¿Aprobar":"¿Rechazar")+" esta alternativa con estas series y repeticiones?"))return;
     [...actions.querySelectorAll("button")].forEach(b=>b.disabled=true);
     try{await decide(row,value,note.value.trim())}finally{[...actions.querySelectorAll("button")].forEach(b=>b.disabled=false)}};
    actions.append(button);
   }
   card.append(actions);
  }
  return card;
 }
 function renderConversation(root,service,profileId,{coach=false,guard=()=>true,version=null,viewerId=profileId,onSeen=()=>{}}={}){
  if(!root)return;
  root.innerHTML='<div class="workspace-heading"><h3>Mensajes</h3><button class="plain" type="button" data-workspace-refresh>Actualizar</button></div><p class="muted dash-caption">Conversación privada entre esta cuenta y los profes autorizados. No envía notificaciones externas.</p>'+
   '<form data-workspace-message><label>Nuevo mensaje<textarea name="body" required maxlength="2000" rows="3" placeholder="Escribe una observación o consulta…"></textarea></label><button type="submit" class="next">Enviar mensaje</button></form>'+
   '<p role="status" class="note" data-workspace-status></p><div data-workspace-thread></div><button type="button" class="plain" hidden data-workspace-more-messages>Ver mensajes anteriores</button>'+
   '<h3>Solicitudes de alternativas</h3><p class="muted dash-caption">'+(coach?"Revisa el movimiento y las series y repeticiones antes de decidir.":"Solicita una alternativa desde tu rutina. Aquí puedes consultar la respuesta del profe.")+'</p><div data-workspace-recent></div><div data-workspace-pending></div><div data-workspace-requests></div><button type="button" class="plain" hidden data-workspace-more-requests>Ver solicitudes anteriores</button>';
  const $=s=>root.querySelector(s),status=$("[data-workspace-status]"),form=$("[data-workspace-message]"),thread=$("[data-workspace-thread]"),requests=$("[data-workspace-requests]"),moreMessages=$("[data-workspace-more-messages]"),moreRequests=$("[data-workspace-more-requests]");
  const current=()=>root.isConnected&&guard();
  let messageOffset=0,requestOffset=0,busy=false,epoch=0,unsent=null,recentIds=new Set();
  const savedDraft=messageDraft(viewerId,profileId);form.elements.body.value=savedDraft.value;
  if(savedDraft.sendId)unsent={id:savedDraft.sendId,profile_id:profileId,sender_role:coach?"coach":"athlete",body:savedDraft.value.trim()};
  form.elements.body.oninput=()=>{unsent=null;saveMessageDraft(viewerId,profileId,form.elements.body.value)};

  const report=s=>{if(current())status.textContent=s};
  function appendMessage(row){
   const box=createNode("article",null,"workspace-entry workspace-message-"+row.sender_role);
   box.append(createNode("strong",row.sender_role==="coach"?(coach?"Profe":"Tu profe"):(coach?"Atleta":"Vos")),
    createNode("p",row.body,"workspace-message"),createNode("small",date(row.created_at),"muted"));thread.append(box);
  }
  function appendRequest(row,target=requests){
   const card=requestCard(row,coach,async(r,decision,note)=>{
    if(!current())return;
    try{
     if(decision==="approved"&&version!=null&&r.routine_version!==version)throw Error("Esta solicitud corresponde a una versión anterior. No la apruebes; pide una nueva.");
     await service.decide(r.id,decision,note,current);await refresh();report("Decisión guardada.");
    }catch(error){report(error.message)}
   });
   if(coach&&row.status==="pending"&&version!=null&&row.routine_version!==version)card.append(createNode("p","Rutina anterior: rechaza la solicitud e indica que debe actualizarse.","note"));
   target.append(card);
  }
  async function loadMessages(reset=false){
   const token=epoch,offset=reset?0:messageOffset,rows=await service.messages(profileId,offset,current);
   if(!current()||token!==epoch)return;
   if(reset)thread.replaceChildren();rows.forEach(appendMessage);messageOffset=offset+rows.length;moreMessages.hidden=rows.length<50;
   if(!messageOffset)thread.append(createNode("p","Todavía no hay mensajes.","muted"));
   if(!coach&&reset)onSeen({message:point(rows.find(r=>r.sender_role==="coach"),"created_at")});
   return rows;
  }
  async function loadRequests(reset=false){
   const token=epoch,offset=reset?0:requestOffset,rows=await service.requests(profileId,offset,current);
   if(!current()||token!==epoch)return;
   if(reset)requests.replaceChildren();
   if(coach){
    // Old pending requests should not disappear behind a page of decisions.
    const pendingRoot=$("[data-workspace-pending]");
    if(reset){const pending=await service.pending(profileId,current);if(!current()||token!==epoch)return;
     pendingRoot.replaceChildren();pendingRoot.append(createNode("h4","Pendientes ("+pending.length+(pending.length===100?"+":"")+")"));
     pending.forEach(row=>appendRequest(row,pendingRoot));
     if(!pending.length)pendingRoot.append(createNode("p","No hay solicitudes pendientes.","muted"));
    }
    rows.filter(row=>row.status!=="pending").forEach(row=>appendRequest(row));
   }else {
    if(reset){
     const recent=(await service.recentDecisions(profileId,current)).filter(row=>row.decided_at);
     if(!current()||token!==epoch)return;
     const recentRoot=$("[data-workspace-recent]");recentRoot.replaceChildren();recentIds=new Set(recent.map(r=>r.id));
     if(recent.length){recentRoot.append(createNode("h4","Respuestas recientes"));recent.forEach(row=>appendRequest(row,recentRoot));onSeen({decision:point(recent[0],"decided_at")})}
    }
    rows.filter(row=>!recentIds.has(row.id)).forEach(row=>appendRequest(row));
   }
   requestOffset=offset+rows.length;moreRequests.hidden=rows.length<50;
   if(!requestOffset)requests.append(createNode("p","Todavía no hay solicitudes.","muted"));
  }
  async function refresh(){
   if(!current()||busy)return;
   busy=true;epoch++;report("Actualizando…");
   try{await Promise.all([loadMessages(true),loadRequests(true)]);report("Actualizado.")}
   catch(error){report(error.message)}
   finally{busy=false}
  }
  $("[data-workspace-refresh]").onclick=refresh;
  moreMessages.onclick=async()=>{if(busy)return;busy=true;try{await loadMessages()}catch(e){report(e.message)}finally{busy=false}};
  moreRequests.onclick=async()=>{if(busy)return;busy=true;try{await loadRequests()}catch(e){report(e.message)}finally{busy=false}};
  form.onsubmit=async event=>{
   event.preventDefault();if(!current())return;
   const button=form.querySelector("button"),value=form.elements.body.value;
   button.disabled=true;
   try{
    const body=text(value,2000);
    if(!unsent||unsent.body!==body)unsent={id:uuid(),profile_id:profileId,sender_role:coach?"coach":"athlete",body};
    const attempt=unsent;saveMessageDraft(viewerId,profileId,value,attempt.id);
    try{await service.send(attempt,current)}
    catch(error){
     // Recover an ambiguous response by exact message ID rather than the
     // most recent page. Never send the same uncertain draft under a new ID.
     const rows=await service.messageById(attempt.id,profileId,current);
     if(!rows.some(row=>row.id===attempt.id&&row.body===body))throw error;
    }
    if(messageDraft(viewerId,profileId).sendId===attempt.id)saveMessageDraft(viewerId,profileId,"");
    if(unsent===attempt)unsent=null;
    if(current()&&form.elements.body.value===value)form.reset();
    await refresh();report("Mensaje enviado.");
   }catch(error){report(error.message)}
   finally{button.disabled=false}
  };
  refresh();
 }
 function renderTemplates(root,service,{athletes,guard,apply}){
  root.innerHTML='<section class="dash-card"><h2>Biblioteca de rutinas</h2><p class="muted">Guarda una programación como plantilla. Cargarla solo prepara un borrador del atleta seleccionado, nunca publica ni copia sus registros.</p>'+
   '<form data-template-form><label>Tomar ejercicios de<select name="source" required></select></label><label>Nombre de la plantilla<input name="title" maxlength="80" placeholder="Ej. Full body · 3 sesiones" required></label><button class="next" type="submit">Guardar plantilla</button></form><p class="note" role="status" data-template-status></p></section>'+
   '<section class="dash-card"><div class="workspace-heading"><h3>Plantillas guardadas</h3><button type="button" class="plain" data-template-refresh>Actualizar</button></div><label>Preparar rutina para<select data-template-target></select></label><div data-template-list></div><button type="button" class="plain" hidden data-template-more>Cargar más</button></section>';
  const $=s=>root.querySelector(s),form=$("[data-template-form]"),status=$("[data-template-status]"),list=$("[data-template-list]"),target=$("[data-template-target]"),more=$("[data-template-more]");
  const current=()=>root.isConnected&&guard(),report=s=>{if(current())status.textContent=s};
  for(const select of [form.elements.source,target])select.replaceChildren(...athletes.map(a=>new Option(a.name,a.key)));
  form.querySelector("button").disabled=!athletes.length;
  let offset=0,busy=false;
  async function load(reset=true){
   if(busy||!current())return;busy=true;
   try{
    const rows=await service.templates(reset?0:offset,current);if(!current())return;
    if(reset){list.replaceChildren();offset=0}
    for(const row of rows){
     const box=createNode("article",null,"workspace-entry"),summary=createNode("p",DAYS.slice(0,gymRoutineCount({sessionCount:row.session_count})).map(day=>labels[day]+": "+(row.days?.[day]?.length||0)).join(" · "),"muted"),
      actions=createNode("div",null,"workspace-actions"),use=createNode("button","Cargar como borrador","next"),remove=createNode("button","Eliminar plantilla","plain");
     box.append(createNode("strong",row.title),summary);
     const preview=createNode("details");preview.append(createNode("summary","Ver ejercicios"));
     for(const day of DAYS.slice(0,gymRoutineCount({sessionCount:row.session_count}))){preview.append(createNode("h4",labels[day]));for(const e of row.days?.[day]||[])preview.append(createNode("p",e.name+" · "+e.sets+" × "+e.reps,"muted"))}
     box.append(preview);use.type=remove.type="button";use.disabled=!athletes.length;
     use.onclick=()=>{try{if(current()&&target.value)apply(row,target.value)}catch(error){report(error.message)}};
     remove.onclick=async()=>{if(!current()||!confirm("¿Eliminar solo esta plantilla? No se modifica ninguna rutina publicada."))return;remove.disabled=true;
      try{await service.removeTemplate(row.id,current);await load();report("Plantilla eliminada.")}catch(e){report(e.message)}finally{remove.disabled=false}};
     actions.append(use,remove);box.append(actions);list.append(box);
    }
    offset+=rows.length;more.hidden=rows.length<50;
    if(!offset)list.append(createNode("p","Todavía no hay plantillas guardadas.","muted"));
   }catch(error){report(error.message)}finally{busy=false}
  }
  form.onsubmit=async event=>{
   event.preventDefault();if(!current())return;
   const button=form.querySelector("button");button.disabled=true;
   try{const source=athletes.find(a=>a.key===form.elements.source.value);if(!source)throw Error("Selecciona la rutina de origen.");
    await service.createTemplate({id:uuid(),title:text(form.elements.title.value,80),days:templateDays(source.plan),session_count:gymRoutineCount(source.plan)},current);
    if(current()){form.elements.title.value="";await load();report("Plantilla guardada.")}
   }catch(error){report(error.message)}finally{button.disabled=!athletes.length}
  };
  $("[data-template-refresh]").onclick=()=>load();more.onclick=()=>load(false);load();
 }
 function renderCoachInbox(root,service,athletes,guard,viewerId){
  root.innerHTML='<section class="dash-card"><div class="workspace-heading"><h2>Mensajes y alternativas</h2><button type="button" class="plain" data-inbox-pending-refresh>Actualizar pendientes</button></div><div data-inbox-pending role="status"></div><label>Atleta<select data-inbox-athlete></select></label><div data-inbox-content></div></section>';
  const select=root.querySelector("[data-inbox-athlete]"),panel=root.querySelector("[data-inbox-content]");
  select.replaceChildren(...athletes.map(a=>new Option(a.name,a.key)));if(!athletes.length){panel.textContent="No hay atletas activos.";return}
  let selection=0;
  const render=()=>{const athlete=athletes.find(a=>a.key===select.value),token=++selection;
   if(athlete)renderConversation(panel,service,athlete.id,{coach:true,viewerId,version:athlete.version,guard:()=>guard()&&selection===token})};
  select.onchange=render;render();
  const pend=root.querySelector("[data-inbox-pending]");
  async function pending(){
   pend.textContent="Consultando solicitudes pendientes…";
   try{const rows=await service.pending(null,guard);if(!guard())return;
    const counts=new Map();for(const row of rows)counts.set(row.profile_id,(counts.get(row.profile_id)||0)+1);
    pend.replaceChildren(createNode("p",rows.length+" solicitud"+(rows.length===1?"":"es")+" pendiente"+(rows.length===1?"":"s")+(rows.length===100?" o más":""),"muted"));
    for(const a of athletes.filter(a=>counts.has(a.id))){
     const b=createNode("button",a.name+" · "+counts.get(a.id),"plain");b.type="button";b.onclick=()=>{select.value=a.key;render()};pend.append(b);
    }
   }catch(e){if(guard())pend.textContent=e.message}
  }
  root.querySelector("[data-inbox-pending-refresh]").onclick=pending;pending();
 }
 return {templateDays,applyTemplate,requestFields,matchesRequest,exactRequest,api,renderConversation,renderTemplates,renderCoachInbox,statusLabels,saveMessageDraft,messageDraft,clearDrafts};
})();
