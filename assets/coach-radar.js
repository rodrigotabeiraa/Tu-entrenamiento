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
  function summarize({athletes,plans,reports,week,today,unpublished=new Set()}){
    if(dateMs(week)===null||dateMs(today)===null)return [];
    const nextWeek=addDays(week,7),lookback=addDays(today,-14),result=[];
    for(const athlete of athletes||[]){
      if(athlete.active===false)continue;
      const key=athlete.key,plan=plans?.[key],records={};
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
      for(const s of current){
        const stats=series(s);
        if(!stats.done)attention.push({kind:"record",day:Number(s.day),week:s.week,text:DAYS[s.day]+": sesión registrada sin series marcadas."});
        else if(stats.plannedDone<stats.planned)attention.push({kind:"record",day:Number(s.day),week:s.week,text:DAYS[s.day]+": "+stats.plannedDone+"/"+stats.planned+" series previstas registradas."});
        for(const e of s.exercises){
          const info=GymAdaptive.feedbackInfo(e);
          if(info?.effort==="limit")attention.push({kind:"effort",day:Number(s.day),week:s.week,text:e.name+": reportó esfuerzo al límite."+(info.confirmed?"":" Solo sensación.")});
        }
      }
      if(!last||last<lookback){
        attention.push({kind:"activity",week,text:last?"Sin series registradas en los últimos 14 días.":"Aún no hay series registradas en el historial."});
      }
      if(!unpublished.has(key)){
        for(const day of [1,3,5,2,4,6])for(const e of plan?.days?.[day]||[]){
          const insight=GymAdaptive.assess(e,records,key,day,nextWeek,false);
          const latest=insight.history[0],obs=latest?.observation;
          if(insight.status==="ready"&&obs){
            proposals.push({day,exercise:e.name,load:obs.minLoad,week:latest.week,text:insight.message});
          }else if(insight.status==="review"&&obs&&latest){
            // A current subjective alert for this exercise already covers
            // that event; otherwise retain the conservative review signal.
            const sameEvent=attention.some(a=>a.kind==="effort"&&a.week===latest.week&&a.day===day&&a.text.startsWith(e.name+":"));
            if(!sameEvent)attention.push({kind:"exercise",day,week:latest.week,text:e.name+": "+insight.message});
          }else if(insight.status==="stable"||insight.status==="maintain")consolidating.push({day,exercise:e.name});
        }
      }
      const urgent=attention.some(a=>["record","effort","exercise"].includes(a.kind));
      const status=urgent?"review":proposals.length?"ready":trained?"steady":"collect";
      result.push({key,name:athlete.name||plan?.name||"Atleta",status,trained,scheduled,done,last,attention,proposals,consolidating,draft:unpublished.has(key)});
    }
    const priority={review:0,ready:1,collect:2,steady:3};
    return result.sort((a,b)=>priority[a.status]-priority[b.status]||a.name.localeCompare(b.name,"es"));
  }
  function render(root,items,{openReport,openPlan}){
    if(!root)return;
    const counts={review:0,ready:0,steady:0,collect:0};
    items.forEach(a=>counts[a.status]++);
    if(!items.length){root.innerHTML='<p class="adaptive-muted">No hay atletas activos para analizar.</p>';return}
    const titles={review:"Revisar registros",ready:"Posible progresión",steady:"Actividad registrada",collect:"Recopilando datos"};
    const fmt=n=>n.toLocaleString("es-UY",{maximumFractionDigits:2});
    root.innerHTML='<div class="radar-counts">'+
      [["review","Por revisar"],["ready","Posible progresión"],["steady","Actividad registrada"],["collect","Recopilando datos"]].map(([key,label])=>'<div><strong>'+counts[key]+'</strong><span>'+label+'</span></div>').join("")+'</div>'+
      '<div class="radar-grid">'+items.map((a,i)=>'<article class="radar-card" data-radar-status="'+a.status+'"><header><h4>'+escape(a.name)+'</h4><span class="radar-status" data-radar-status="'+a.status+'">'+titles[a.status]+'</span></header>'+
      '<p class="radar-metrics"><strong>'+a.trained+'</strong> de '+a.scheduled+' sesiones previstas con series registradas · <strong>'+a.done+'</strong> series esta semana</p>'+
      '<p class="adaptive-muted">'+(a.last?"Última fecha con series: "+escape(a.last.split("-").reverse().join("/")):"Sin series registradas todavía")+'</p>'+
      (a.attention.length?'<ul class="radar-alerts">'+a.attention.slice(0,3).map(x=>'<li>'+escape(x.text)+'</li>').join("")+'</ul>'+(a.attention.length>3?'<details><summary>Ver '+(a.attention.length-3)+' observaciones más</summary><ul class="radar-alerts">'+a.attention.slice(3).map(x=>'<li>'+escape(x.text)+'</li>').join("")+'</ul></details>':''):'')+
      (a.proposals.length?'<details class="radar-proposals" open><summary>'+a.proposals.length+' '+(a.proposals.length===1?"propuesta para revisar":"propuestas para revisar")+'</summary><ul>'+a.proposals.map(p=>'<li><strong>'+escape(p.exercise)+'</strong><small>'+DAYS[p.day]+' · '+fmt(p.load)+' lb ('+fmt(p.load*0.45359237)+' kg)</small><p>'+escape(p.text)+'</p></li>').join("")+'</ul></details>':'')+
      (a.consolidating.length?'<p class="adaptive-muted">'+a.consolidating.length+' ejercicios con datos confirmados para consolidar carga.</p>':'')+
      (a.draft?'<p class="adaptive-muted">Hay una rutina sin publicar; se pausa la evaluación de progresiones.</p>':'')+
      '<div class="radar-actions"><button type="button" class="plain" data-radar-report="'+i+'">Ver informes</button><button type="button" class="plain" data-radar-plan="'+i+'">Revisar rutina</button></div></article>').join("")+'</div>';
    root.querySelectorAll("[data-radar-report]").forEach(b=>b.onclick=()=>openReport(items[Number(b.dataset.radarReport)]));
    root.querySelectorAll("[data-radar-plan]").forEach(b=>b.onclick=()=>openPlan(items[Number(b.dataset.radarPlan)]));
  }
  return {summarize,render,series,sessionDate};
})();
