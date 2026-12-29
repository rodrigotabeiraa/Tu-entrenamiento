// Read-only radar for the authenticated coach. It uses cloud-origin reports
// and the loaded published plan; it never approves or publishes changes.
const CoachRadar = (() => {
  const DAYS={1:"Sesión 1",3:"Sesión 2",5:"Sesión 3",2:"Sesión 4",4:"Sesión 5",6:"Sesión 6"};
  const dateMs=value=>{
    if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
    const d=new Date(value+"T00:00:00Z");
    return Number.isNaN(d.getTime())||d.toISOString().slice(0,10)!==value?null:d.getTime();
  };
  const addDays=(value,n)=>new Date(dateMs(value)+n*86400000).toISOString().slice(0,10);
  const escape=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  function sessionDate(session){
    if(dateMs(session.date)!==null)return session.date;
    return dateMs(session.week)!==null&&[1,3,5].includes(Number(session.day))?addDays(session.week,Number(session.day)-1):null;
  }
  function series(session){
    let done=0,planned=0,plannedDone=0;
    for(const exercise of session.exercises||[]){
      const checks=Array.isArray(exercise.checks)?exercise.checks:[];
      done+=checks.filter(value=>value===true).length;
      if(exercise.isExtra||exercise.routineRetired)continue;
      const sets=Number.isInteger(exercise.sets)?exercise.sets:0;
      planned+=sets;
      plannedDone+=checks.slice(0,sets).filter(value=>value===true).length;
    }
    return {done,planned,plannedDone};
  }
  // Stable key for an observation, not a permission token. New evidence produces
  // a new key; reviewing one event never hides a later or materially changed one.
  function digest(value){
    let hash=14695981039346656037n;
    for(const ch of JSON.stringify(value)){hash^=BigInt(ch.codePointAt(0));hash=BigInt.asUintN(64,hash*1099511628211n)}
    return hash.toString(16).padStart(16,"0");
  }
  function signal(profile,kind,source,fields,evidence){
    return {...fields,kind,signalKey:digest([profile,kind,source,evidence])};
  }
  const evidence=samples=>samples.map(s=>[s.week,s.observation?.signature,s.observation?.effort]);
  const flatProgress=samples=>{
    const last=samples.slice(0,3);
    if(last.length!==3||!last.every(s=>s.observation?.effort&&s.observation.uniform&&s.observation.met))return false;
    if(dateMs(last[0].week)-dateMs(last[2].week)>42*86400000)return false;
    return last.every(s=>s.observation.signature===last[0].observation.signature)&&last.some(s=>s.observation.effort!=="comfortable");
  };
  function summarize({athletes,plans,reports,week,today,unpublished=new Set()}){
    if(dateMs(week)===null||dateMs(today)===null)return [];
    const nextWeek=addDays(week,7),lookback=addDays(today,-14),result=[];
    for(const athlete of athletes||[]){
      if(athlete.active===false)continue;
      const key=athlete.key,profile=athlete.id||key,plan=plans?.[key],records={};
      for(const report of reports||[]){
        if(report.person!==key||report.imported||dateMs(report.week)===null)continue;
        for(const original of report.sessions||[]){
          const s={...original,person:key,week:report.week};
          const date=sessionDate(s);
          if(!date||date>today||!Array.isArray(s.exercises)||![1,3,5,2,4,6].includes(Number(s.day)))continue;
          records[s.week+"|"+s.day]=s;
        }
      }
      const all=Object.values(records).sort((a,b)=>b.week.localeCompare(a.week)||Number(b.day)-Number(a.day));
      const current=all.filter(s=>s.week===week);
      const done=current.reduce((n,s)=>n+series(s).done,0);
      const trained=current.filter(s=>plan?.days?.[s.day]?.length&&series(s).plannedDone>0).length;
      const scheduled=Number.isInteger(plan?.sessionCount)?plan.sessionCount:[1,3,5,2,4,6].filter(day=>plan?.days?.[day]?.length).length;
      const last=all.filter(s=>series(s).done>0).map(sessionDate).sort().at(-1)||null;
      const attention=[],proposals=[],consolidating=[];
      const add=(kind,source,fields,proof)=>attention.push(signal(profile,kind,source,fields,proof));
      for(const s of current){
        const stats=series(s);
        if(!stats.done)add("record",[s.week,s.day],{day:Number(s.day),week:s.week,title:DAYS[s.day],text:"Sesión registrada sin series marcadas."},stats);
        else if(stats.plannedDone<stats.planned)add("record",[s.week,s.day],{day:Number(s.day),week:s.week,title:DAYS[s.day],text:stats.plannedDone+"/"+stats.planned+" series previstas registradas."},stats);
        for(const [index,e] of s.exercises.entries()){
          const info=GymAdaptive.feedbackInfo(e);
          if(info?.effort==="limit")add("effort",[s.week,s.day,e.planExerciseId||e.id||index],{day:Number(s.day),week:s.week,title:e.name,text:e.name+": reportó esfuerzo al límite."+(info.confirmed?"":" Solo sensación.")},[info,e.checks,e.logs]);
        }
      }
      if(!last||last<lookback){
        add("activity",[week,last],{week,title:"Seguimiento de asistencia",text:last?"Sin series registradas en los últimos 14 días.":"Aún no hay series registradas en el historial."},last);
      }
      if(!unpublished.has(key)){
        for(const day of [1,3,5,2,4,6])for(const e of plan?.days?.[day]||[]){
          const insight=GymAdaptive.assess(e,records,key,day,nextWeek,false);
          const latest=insight.history[0],obs=latest?.observation;
          if(insight.status==="ready"&&obs){
            proposals.push(signal(profile,"proposal",[day,e.id||e.name],{day,exercise:e.name,title:e.name,load:obs.minLoad,week:latest.week,text:insight.message},evidence(insight.history.slice(0,2))));
          }else if(insight.status==="review"&&obs&&latest){
            // A current subjective alert for this exercise already covers
            // that event; otherwise retain the conservative review signal.
            const sameEvent=attention.some(a=>a.kind==="effort"&&a.week===latest.week&&a.day===day&&a.text.startsWith(e.name+":"));
            if(!sameEvent)add("exercise",[day,e.id||e.name],{day,week:latest.week,title:e.name,text:e.name+": "+insight.message},evidence(insight.history.slice(0,1)));
          }else if(insight.status==="stable"||insight.status==="maintain"){
            consolidating.push({day,exercise:e.name});
            if(insight.status==="stable"&&flatProgress(insight.history))add("trend",[day,e.id||e.name],{day,week:latest.week,title:e.name,text:"Tres sesiones confirmadas con carga y repeticiones iguales. Conviene conversar sobre la evolución; no demuestra un estancamiento."},evidence(insight.history.slice(0,3)));
          }
        }
      }
      const urgent=attention.some(a=>["record","effort","exercise","trend"].includes(a.kind));
      const status=urgent?"review":proposals.length?"ready":trained?"steady":"collect";
      result.push({key,id:profile,name:athlete.name||plan?.name||"Atleta",status,trained,scheduled,done,last,attention,proposals,consolidating,draft:unpublished.has(key)});
    }
    const priority={review:0,ready:1,collect:2,steady:3};
    return result.sort((a,b)=>priority[a.status]-priority[b.status]||a.name.localeCompare(b.name,"es"));
  }
  const kinds={record:"Registro",effort:"Esfuerzo",exercise:"Rendimiento",activity:"Asistencia",trend:"Tendencia estable",proposal:"Posible progresión"};
  const decisions={reviewed:"Revisada",accepted:"Para próxima sesión",edited:"Propuesta ajustada",dismissed:"Descartada"};
  const pending=(items,rows=[])=>{
    const reviewed=new Set(rows.map(r=>r.profile_id+"|"+r.signal_key));
    const open=(a,x)=>!reviewed.has(a.id+"|"+x.signalKey);
    const ranked=items.map(a=>{
      const attention=a.attention.filter(x=>open(a,x)),proposals=a.proposals.filter(x=>open(a,x));
      const priority=attention.some(x=>x.kind==="effort"||x.kind==="exercise")?3:attention.some(x=>x.kind!=="activity")?2:proposals.length?1:attention.length?1:0;
      const status=attention.length?"review":proposals.length?"ready":a.trained?"steady":"collect";
      const reviewedCount=a.attention.length+a.proposals.length-attention.length-proposals.length;
      return {...a,attention,proposals,priority,status,reviewedCount};
    });
    return ranked.sort((a,b)=>b.priority-a.priority||b.attention.length-a.attention.length||b.proposals.length-a.proposals.length||a.name.localeCompare(b.name,"es"));
  };
  function reviewRow(athlete,event,action,note,notify,id){
    const valid=event.kind==="proposal"?["accepted","edited","dismissed"]:["reviewed"];
    if(!valid.includes(action)||!athlete.id||!event.signalKey)throw Error("Decisión no válida.");
    const text=String(note||"").trim();
    if(text.length>1000||action==="edited"&&!text)throw Error("Escribe una indicación (máximo 1000 caracteres).");
    if(action==="dismissed"&&notify)throw Error("Una propuesta descartada no se envía al atleta.");
    return {id,profile_id:athlete.id,signal_key:event.signalKey,kind:event.kind,
      signal_title:String(event.title||event.exercise||kinds[event.kind]).slice(0,150),signal_text:String(event.text).slice(0,650),
      source_week:event.week,training_day:event.day||null,action,note:text,notify_athlete:!!notify};
  }
  function render(root,items,{openReport,openPlan,saveReview,rows=[],history=[],loading=false,error="",retry=()=>{},filter="all",search=""}={}){
    if(!root)return;
    const ranked=pending(items,rows),counts={review:0,ready:0,steady:0,collect:0};
    ranked.forEach(a=>counts[a.status]++);
    const pendingCount=ranked.reduce((n,a)=>n+a.attention.length,0),proposalsCount=ranked.reduce((n,a)=>n+a.proposals.length,0);
    const labels={review:"Por revisar",ready:"Con propuestas",steady:"Sin alertas",collect:"Sin actividad"};
    const fmt=n=>n.toLocaleString("es-UY",{maximumFractionDigits:2});
    const actionEnabled=typeof saveReview==="function"&&!loading&&!error;
    const options={openReport,openPlan,saveReview,rows,history,loading,error,retry,filter,search};
    const again=changes=>render(root,items,{...options,...changes});
    const filtered=ranked.filter(a=>(filter==="all"||filter==="review"&&a.attention.length||filter==="ready"&&a.proposals.length||filter==="steady"&&a.status==="steady"||filter==="collect"&&a.status==="collect")&&a.name.toLocaleLowerCase("es").includes(search.toLocaleLowerCase("es")));
    const eventRef=[];
    const markup=(a,x)=>{
      const i=eventRef.push({a,x})-1,proposal=x.kind==="proposal";
      const detail=proposal?"Carga registrada: "+fmt(x.load)+" lb · "+fmt(x.load*0.45359237)+" kg":DAYS[x.day]||"Seguimiento semanal";
      const body=x.text.startsWith(x.title+": ")?x.text.slice(x.title.length+2):x.text;
      return '<div class="radar-event" data-kind="'+x.kind+'"><div class="radar-event-top"><span class="radar-kind">'+kinds[x.kind]+'</span><small>'+escape(detail)+'</small></div><strong>'+escape(x.title)+'</strong><p>'+escape(body)+'</p>'+
      (actionEnabled?'<button type="button" class="'+(proposal?'next':'plain')+' radar-event-action" data-radar-event="'+i+'">'+(proposal?'Evaluar propuesta':'Revisar alerta')+' →</button>':'')+'</div>';
    };
    root.innerHTML='<div class="radar-summary"><div class="radar-stat" data-stat="review"><span>Alertas pendientes</span><strong>'+pendingCount+'</strong><small>'+counts.review+' atletas por revisar</small></div><div class="radar-stat" data-stat="ready"><span>Posible progresión</span><strong>'+proposalsCount+'</strong><small>Propuestas para evaluar</small></div><div class="radar-stat"><span>Atletas activos</span><strong>'+ranked.length+'</strong><small>'+counts.steady+' sin alertas ni propuestas</small></div><div class="radar-stat" data-stat="done"><span>Revisiones recientes</span><strong>'+(loading||error?"—":history.length)+'</strong><small>'+(history.length>=50?'Últimas 50':'Historial guardado')+'</small></div></div>'+
      (loading?'<p class="radar-sync" role="status">Consultando revisiones guardadas…</p>':error?'<div class="radar-sync" role="status">'+escape(error)+' <button class="plain" type="button" data-radar-retry>Reintentar</button></div>':'')+
      '<div class="radar-tools"><div class="radar-filters" aria-label="Filtrar atletas">'+[["all","Todos"],["review","Alertas"],["ready","Propuestas"],["steady","Sin alertas"],["collect","Sin actividad"]].map(([value,label])=>'<button type="button" class="plain" aria-pressed="'+(filter===value)+'" data-radar-filter="'+value+'">'+label+'</button>').join("")+'</div><label class="radar-search"><span>Buscar atleta</span><input type="search" placeholder="Nombre del atleta" value="'+escape(search)+'" data-radar-search></label></div>'+
      '<div class="radar-grid">'+filtered.map(a=>{
        const i=ranked.indexOf(a),initials=a.name.trim().split(/\s+/).slice(0,2).map(s=>s[0]).join("").toUpperCase(),pct=a.scheduled?Math.min(100,Math.round(a.trained/a.scheduled*100)):0;
        const title=a.priority===3?"Prioridad alta":a.priority===2?"Revisar registros":a.status==="review"?"Seguimiento":a.status==="ready"?"Posible progresión":labels[a.status];
        return '<article class="radar-card" data-radar-status="'+a.status+'" data-priority="'+a.priority+'"><header><div class="radar-person"><span class="radar-avatar">'+escape(initials)+'</span><div><h4>'+escape(a.name)+'</h4><small>'+(a.last?"Último registro · "+escape(a.last.split("-").reverse().join("/")):"Sin registros todavía")+'</small></div></div><span class="radar-status" data-radar-status="'+a.status+'">'+title+'</span></header>'+
        '<div class="radar-training"><div><span>Sesiones esta semana</span><strong>'+a.trained+'<small> / '+a.scheduled+'</small></strong><meter min="0" max="100" value="'+pct+'" aria-label="Sesiones registradas: '+a.trained+' de '+a.scheduled+'"></meter></div><div><span>Series hechas</span><strong>'+a.done+'</strong></div></div>'+
        (a.attention.length?'<div class="radar-event-group"><h5>Alertas <span>'+a.attention.length+'</span></h5>'+a.attention.slice(0,3).map(x=>markup(a,x)).join("")+(a.attention.length>3?'<details><summary>Ver '+(a.attention.length-3)+' alertas más</summary>'+a.attention.slice(3).map(x=>markup(a,x)).join("")+'</details>':'')+'</div>':'')+
        (a.proposals.length?'<div class="radar-event-group"><h5>Progresiones <span>'+a.proposals.length+'</span></h5>'+a.proposals.slice(0,3).map(x=>markup(a,x)).join("")+(a.proposals.length>3?'<details><summary>Ver '+(a.proposals.length-3)+' propuestas más</summary>'+a.proposals.slice(3).map(x=>markup(a,x)).join("")+'</details>':'')+'</div>':'')+
        (!a.attention.length&&!a.proposals.length?'<p class="radar-clear">'+(a.reviewedCount?'Todas las señales actuales fueron revisadas.':a.trained?'Sin señales pendientes de revisión.':'Todavía se necesitan registros.')+'</p>':'')+
        (a.consolidating.length?'<p class="radar-caption">'+a.consolidating.length+' ejercicios para consolidar carga.</p>':'')+
        (a.reviewedCount?'<p class="radar-caption">'+a.reviewedCount+' señales actuales revisadas.</p>':'')+
        (a.draft?'<p class="radar-caption">Hay un borrador; las progresiones están pausadas.</p>':'')+
        '<div class="radar-actions"><button type="button" class="plain" data-radar-report="'+i+'">Ver informes</button><button type="button" class="plain" data-radar-plan="'+i+'">Revisar rutina</button></div></article>';
      }).join("")+(filtered.length?"":'<p class="radar-clear">No hay atletas para este filtro.</p>')+'</div>'+
      '<details class="radar-history"><summary>Historial de intervenciones <span>'+history.length+'</span></summary>'+
      (history.length?history.map(r=>'<article class="radar-history-item"><div><strong>'+escape(items.find(a=>a.id===r.profile_id)?.name||"Atleta")+' · '+escape(r.signal_title)+'</strong><small>'+escape(new Date(r.created_at).toLocaleString("es-UY",{dateStyle:"short",timeStyle:"short"}))+'</small></div><span class="radar-kind">'+escape(decisions[r.action]||r.action)+'</span><p class="radar-caption">'+escape(r.signal_text)+'</p>'+(r.note?'<p>'+escape(r.note)+'</p>':'')+(r.notify_athlete?'<small>Mensaje enviado al atleta</small>':'')+'</article>').join(""):'<p class="radar-caption">Todavía no hay intervenciones guardadas.</p>')+'</details>'+
      '<dialog class="coach-dialog radar-dialog" data-radar-dialog><form data-radar-form></form></dialog>';
    root.querySelectorAll("[data-radar-report]").forEach(b=>b.onclick=()=>openReport(ranked[Number(b.dataset.radarReport)]));
    root.querySelectorAll("[data-radar-plan]").forEach(b=>b.onclick=()=>openPlan(ranked[Number(b.dataset.radarPlan)]));
    root.querySelectorAll("[data-radar-filter]").forEach(b=>b.onclick=()=>again({filter:b.dataset.radarFilter}));
    root.querySelectorAll("[data-radar-search]").forEach(b=>b.oninput=()=>{const value=b.value,pos=b.selectionStart;again({search:value});const next=root.querySelector("[data-radar-search]");next.focus();if(pos!==null)try{next.setSelectionRange(pos,pos)}catch{}});
    root.querySelectorAll("[data-radar-retry]").forEach(b=>b.onclick=retry);
    root.querySelectorAll("[data-radar-event]").forEach(b=>b.onclick=()=>{
      const {a,x}=eventRef[Number(b.dataset.radarEvent)],dialog=root.querySelector("[data-radar-dialog]"),form=dialog.querySelector("form"),proposal=x.kind==="proposal";
      form.innerHTML='<h2>'+escape(proposal?"Evaluar propuesta":"Revisar alerta")+'</h2><p class="radar-caption">'+escape(a.name)+' · '+escape(x.title)+'</p><p>'+escape(x.text)+'</p>'+
      '<label>Decisión<select name="action">'+(proposal?'<option value="accepted">Aceptar para próxima sesión</option><option value="edited">Editar propuesta</option><option value="dismissed">Descartar propuesta</option>':'<option value="reviewed">Marcar revisada</option>')+'</select></label>'+
      '<label>Observación<textarea name="note" rows="4" maxlength="1000" placeholder="Indicaciones del profe (opcional)"></textarea></label><label class="radar-notify"><input type="checkbox" name="notify"> Enviar también un mensaje al atleta</label><p class="radar-caption">No modifica pesos, series, rutinas ni entrenamientos. El mensaje aparece en Mi profe; no es una notificación push.</p><p role="status" data-review-status></p><div class="radar-actions"><button class="plain" type="button" data-cancel-review>Cancelar</button><button class="next" type="submit">Guardar decisión</button></div>';
      const action=form.elements.action,note=form.elements.note,notify=form.elements.notify,status=form.querySelector("[data-review-status]"),submit=form.querySelector('[type="submit"]'),cancel=form.querySelector("[data-cancel-review]");
      let busy=false;dialog.oncancel=e=>{if(busy)e.preventDefault()};
      action.onchange=()=>{note.required=action.value==="edited";notify.disabled=action.value==="dismissed";if(notify.disabled)notify.checked=false};
      cancel.onclick=()=>dialog.close();
      form.onsubmit=async e=>{e.preventDefault();if(busy)return;let row;
        try{row=reviewRow(a,x,action.value,note.value,notify.checked,crypto.randomUUID())}catch(err){status.textContent=err.message;return}
        busy=true;submit.disabled=cancel.disabled=action.disabled=note.disabled=notify.disabled=true;status.textContent="Guardando…";
        try{const saved=await saveReview(row);if(!root.isConnected)return;dialog.close();again({rows:[saved,...rows],history:[saved,...history.filter(r=>r.id!==saved.id)].slice(0,50)})}
        catch(err){if(root.isConnected)status.textContent=err.message+" Si la decisión ya se guardó, actualiza el radar.";busy=false;submit.disabled=cancel.disabled=action.disabled=note.disabled=false;notify.disabled=action.value==="dismissed";}
      };
      dialog.showModal();
    });
  }
  return {summarize,render,series,pending,reviewRow,flatProgress};
})();
