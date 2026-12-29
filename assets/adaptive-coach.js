// Local, explainable training insights. No API, automatic load changes,
// body metrics, or assumptions that auto-filled repetitions really happened.
const GymAdaptive = (() => {
  const DAYS = {1:"Sesión 1",3:"Sesión 2",5:"Sesión 3",2:"Sesión 4",4:"Sesión 5",6:"Sesión 6"};
  const EFFORT = {
    comfortable:"Cómodo · 3 o más reps de margen",
    challenging:"Exigente · 1–2 reps de margen",
    limit:"Al límite · sin margen o técnica difícil"
  };
  const DAY_MS = 86400000;
  const number = value => {
    if (!["number","string"].includes(typeof value) || String(value).trim() === "") return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  };
  const name = exercise => String(exercise?.name || "").trim().toLocaleLowerCase("es");
  const identity = exercise => exercise?.planExerciseId || exercise?.id || null;
  function prescription(exercise) {
    if (!exercise || exercise.isExtra || exercise.routineRetired || exercise.parts?.length ||
        typeof exercise.kind !== "string" || !exercise.kind.trim() ||
        typeof exercise.name !== "string" || !name(exercise) ||
        !["string","number"].includes(typeof exercise.reps) ||
        (exercise.parts!=null && !Array.isArray(exercise.parts)) || !Number.isInteger(exercise.sets) ||
        exercise.sets < 1 || exercise.sets > 30) return null;
    const match = String(exercise.reps).trim().match(/^(\d+)\s*(?:[-–—]\s*(\d+))?$/);
    if (!match) return null;
    const min = Number(match[1]), max = Number(match[2] || match[1]);
    if (min < 1 || max < min || max > 100) return null;
    return {min,max,sets:exercise.sets};
  }
  function dateMs(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const date = new Date(value+"T00:00:00Z"), ms = date.getTime();
    return Number.isFinite(ms) && date.toISOString().slice(0,10) === value ? ms : null;
  }
  function sameMovement(a,b) {
    return Boolean(typeof a?.kind==="string" && a.kind && a.kind === b?.kind &&
      typeof a.name==="string" && typeof b?.name==="string" && name(a) === name(b) &&
      !a.parts?.length && !b.parts?.length);
  }
  function matchingExercise(exercise,previous) {
    const candidates = (Array.isArray(previous) ? previous : [])
      .filter(item => item && !item.isExtra && !item.routineRetired && sameMovement(exercise,item));
    const id = identity(exercise);
    const exact = id ? candidates.filter(item => identity(item) === id) : [];
    if (exact.length) return exact.length === 1 ? exact[0] : null;
    const legacy = candidates.filter(item => !identity(item));
    // Legacy names alone can be ambiguous; never mix two planned IDs.
    return legacy.length === 1 && candidates.length === 1 ? legacy[0] : null;
  }
  function samePrescription(a,b) {
    const x = prescription(a), y = prescription(b);
    return Boolean(x && y && x.min === y.min && x.max === y.max && x.sets === y.sets);
  }
  function weight(exercise,set) {
    // Match the application's inherited-weight semantics exactly.
    for (let i=set;i>=0;i--) {
      const weights = exercise.logs?.[i]?.weights;
      if (weights!=null && !Array.isArray(weights)) return null;
      const value = weights?.[0];
      if (value !== undefined && value !== null && value !== "") return number(value);
      if (exercise.logs?.[i]?.weightNoReference?.[0]===true)return null;
    }
    return null;
  }
  function observation(exercise) {
    const target = prescription(exercise);
    if (!target || !Array.isArray(exercise.checks) || !Array.isArray(exercise.logs)) return null;
    const series = [];
    for (let i=0;i<target.sets;i++) {
      if (exercise.checks[i] !== true || !Array.isArray(exercise.logs[i]?.reps)) return null;
      const load = weight(exercise,i), reps = number(exercise.logs?.[i]?.reps?.[0]);
      if (!(load > 0) || !Number.isInteger(reps) || reps < 0 || reps > 1000) return null;
      series.push([load,reps]);
    }
    const loads = series.map(item=>item[0]), reps = series.map(item=>item[1]);
    const minLoad = Math.min(...loads), maxLoad = Math.max(...loads);
    const signature = JSON.stringify([name(exercise),exercise.kind,target,series]);
    const feedback = exercise.adaptiveFeedback;
    const effort = feedback?.signature === signature && typeof feedback.effort==="string" && Object.hasOwn(EFFORT,feedback.effort) &&
      (!subjectiveEffort(exercise)||subjectiveEffort(exercise)===feedback.effort)
      ? feedback.effort : null;
    return {series,minLoad,maxLoad,uniform:minLoad===maxLoad,signature,effort,
      met:reps.every(rep=>rep>=target.min),full:reps.every(rep=>rep>=target.max)};
  }
  function confirm(exercise,effort) {
    const obs = observation(exercise);
    if (!obs || typeof effort!=="string" || !Object.hasOwn(EFFORT,effort)) return null;
    return {effort,signature:obs.signature};
  }
  function history(exercise,records,athlete,day,beforeWeek) {
    const current = dateMs(beforeWeek);
    if (current===null || !athlete || !prescription(exercise)) return [];
    const seen = new Set();
    const sessions = Object.values(records || {}).filter(s => {
      const week = dateMs(s?.week);
      return s?.person === athlete && Number(s.day) === Number(day) &&
        week !== null && week < current && current-week <= 56*DAY_MS;
    }).sort((a,b)=>b.week.localeCompare(a.week));
    const result = [];
    for (const session of sessions) {
      if (seen.has(session.week)) continue;
      seen.add(session.week);
      const previous = matchingExercise(exercise,session.exercises);
      if (!previous || !Array.isArray(previous.checks) || !previous.checks.some(done=>done===true)) continue;
      // A completed but differently prescribed exercise, or incomplete data,
      // interrupts the sequence instead of silently cherry-picking old wins.
      if (!samePrescription(exercise,previous)) break;
      const obs = observation(previous);
      // Old ID-less sessions may show a reference, but never certify a
      // specific planned exercise for progression.
      if (obs && (!identity(exercise) || identity(exercise)!==identity(previous))) obs.effort=null;
      result.push({week:session.week,observation:obs});
      if (result.length===4) break;
    }
    return result;
  }
  function assess(exercise,records,athlete,day,beforeWeek,blocked=false) {
    if (!prescription(exercise)) return {status:"unsupported",title:"Sin análisis de carga",message:"Por ahora se analizan ejercicios individuales con objetivos de repeticiones numéricos.",history:[]};
    const samples = history(exercise,records,athlete,day,beforeWeek);
    const latest = samples[0], prior = samples[1], first = latest?.observation, second = prior?.observation;
    const output = (status,title,message)=>({status,title,message,history:samples});
    if (exercise.routineTargetPreserved) return output("collect","Objetivo anterior","El profe modificó este objetivo. Conserva tus registros y evalúa la progresión en la próxima sesión con la nueva programación.");
    if (blocked) return output("collect","Historial pendiente","Resuelve las diferencias de sincronización antes de evaluar una progresión.");
    if (!first?.effort) return output("collect","Construyendo tu referencia","Confirma las cargas y repeticiones reales y registra cómo se sintió el ejercicio. Los datos antiguos sin confirmar solo sirven de referencia.");
    if (dateMs(beforeWeek)-dateMs(latest.week)>21*DAY_MS)
      return output("collect","Referencia antigua","Registra una sesión reciente con estas mismas condiciones antes de revisar la carga.");
    if (!first.met || first.effort==="limit")
      return output("review","Revisar con el profe","La última sesión confirmada quedó por debajo del objetivo o fue al límite. Prioriza la técnica; no aumentes la carga automáticamente.");
    const comparable = second?.effort && first.uniform && second.uniform &&
      first.minLoad===second.minLoad && dateMs(latest.week)-dateMs(prior.week)<=21*DAY_MS;
    if (comparable && first.full && second.full &&
        first.effort==="comfortable" && second.effort==="comfortable") {
      return output("ready","Posible progresión","Dos sesiones confirmadas con la misma carga, todas las repeticiones objetivo y margen. Consulta al profe si corresponde el siguiente incremento disponible; usa el mismo equipo y una técnica controlada.");
    }
    const third = samples[2]?.observation;
    if (comparable && third?.effort && third.uniform && third.minLoad===first.minLoad &&
        first.met && second.met && third.met &&
        dateMs(latest.week)-dateMs(samples[2].week)<=42*DAY_MS)
      return output("stable","Carga estable","Tres sesiones confirmadas con la misma carga y objetivo mínimo alcanzado. Mantener el peso también puede ser progreso; revisa la tendencia con tu profe.");
    return output("maintain","Consolidar la referencia","La última sesión confirmada alcanzó el objetivo mínimo. Mantén el registro y revisa la progresión con el profe cuando haya datos comparables.");
  }
  const escape = value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const format = n=>n.toLocaleString("es-UY",{maximumFractionDigits:2});
  function loadLabel(obs) {
    if (!obs) return "Datos incompletos";
    const unit = n=>format(n)+" lb ("+format(n*0.45359237)+" kg)";
    return obs.uniform ? unit(obs.minLoad) : format(obs.minLoad)+"–"+format(obs.maxLoad)+" lb ("+format(obs.minLoad*0.45359237)+"–"+format(obs.maxLoad*0.45359237)+" kg)";
  }
  function timeline(samples) {
    if (!samples.length) return '<p class="adaptive-muted">Sin sesiones anteriores comparables.</p>';
    return '<ul class="adaptive-timeline" aria-label="Últimas sesiones comparables">'+samples.map(sample=>{
      const obs = sample.observation;
      const date = new Date(sample.week+"T00:00:00Z").toLocaleDateString("es-UY",{day:"numeric",month:"short",timeZone:"UTC"});
      return '<li><span>Sem. '+escape(date)+'</span><strong>'+escape(loadLabel(obs))+'</strong><small>'+
        (obs?.effort?"Confirmada":obs?"Sin confirmar":"Incompleta")+'</small></li>';
    }).join("")+'</ul>';
  }
  function card(result) {
    if (result.status==="unsupported") return '';
    return '<div class="adaptive-insight" data-adaptive-state="'+result.status+'">'+
      '<p class="adaptive-kicker">Entrenador adaptativo</p><h3>'+escape(result.title)+'</h3>'+
      '<p>'+escape(result.message)+'</p>'+timeline(result.history.slice(0,3))+'</div>';
  }
  // Subjective effort is independent from recording completed series.
  // A load recommendation still requires an exact verified observation.
  function subjectiveEffort(exercise) {
    const effort=exercise?.effortFeedback?.effort;
    return typeof effort==="string" && Object.hasOwn(EFFORT,effort)?effort:null;
  }
  function invalidateConfirmation(exercise) {
    const previous=observation(exercise)?.effort;
    if(previous&&!subjectiveEffort(exercise))exercise.effortFeedback={effort:previous};
    delete exercise.adaptiveFeedback;
  }
  function feedbackInfo(exercise) {
    const confirmed=observation(exercise)?.effort;
    const subjective=subjectiveEffort(exercise);
    const effort=confirmed||subjective;
    return effort?{effort,label:EFFORT[effort],confirmed:Boolean(confirmed)}:null;
  }
  function feedbackMarkup(exercise) {
    if (!exercise || exercise.routineRetired) return "";
    const obs=observation(exercise),info=feedbackInfo(exercise);
    const expected=Number.isInteger(exercise.sets)?exercise.sets:0;
    const complete=(exercise.checks||[]).slice(0,expected).filter(done=>done===true).length;
    const remaining=Math.max(0,expected-complete);
    const text=obs
      ?"Antes de elegir, verifica que las cargas y repeticiones coincidan con las que realmente hiciste. Las reps sugeridas no cuentan como confirmadas hasta este paso. Tu profe verá la confirmación."
      :remaining
        ? "Faltan "+remaining+" series previstas por marcar como realizadas. Puedes registrar tu sensación ahora; no se confirmarán series ni cargas hasta que las registres."
        : "Puedes registrar tu sensación aunque las cargas, repeticiones o el tipo de ejercicio no permitan analizar la progresión.";
    const status=info?.confirmed?"Cargas, reps y sensación confirmadas.":info
      ?(obs?"Sensación guardada. Vuelve a pulsar una opción para confirmar tus cargas y reps actuales.":"Sensación guardada. Las cargas y reps no están confirmadas."):"";
    return '<fieldset class="adaptive-feedback"><legend>¿Cómo se sintió este ejercicio?</legend>'+
      '<p class="adaptive-muted">'+escape(text)+'</p>'+
      '<div class="adaptive-options" role="group" aria-label="Sensación de esfuerzo">'+
      Object.entries(EFFORT).map(([value,label])=>'<button type="button" data-adaptive-effort="'+value+'" aria-pressed="'+(info?.effort===value)+'">'+escape(label)+'</button>').join("")+
      '</div>'+(info?'<div class="adaptive-feedback-saved"><small role="status">'+escape(status)+'</small><button type="button" class="plain" data-adaptive-clear>Quitar confirmación</button></div>':'')+
      '</fieldset>';
  }
  function renderFeedback(root,exercise,onChange) {
    if (!root) return;
    root.innerHTML = feedbackMarkup(exercise);
    root.querySelectorAll("[data-adaptive-effort]").forEach(button=>button.onclick=()=>{
      const value=button.dataset.adaptiveEffort;
      if(typeof value!=="string"||!Object.hasOwn(EFFORT,value)||exercise.routineRetired)return;
      exercise.effortFeedback={effort:value};
      const feedback=confirm(exercise,value);
      if(feedback)exercise.adaptiveFeedback=feedback;
      else delete exercise.adaptiveFeedback;
      onChange();
      renderFeedback(root,exercise,onChange);
      root.querySelector('[data-adaptive-effort="'+value+'"]')?.focus({preventScroll:true});
    });
    const clear=root.querySelector("[data-adaptive-clear]");
    if (clear) clear.onclick=()=>{
      delete exercise.effortFeedback;
      delete exercise.adaptiveFeedback;
      onChange();
      renderFeedback(root,exercise,onChange);
      root.querySelector("[data-adaptive-effort]")?.focus({preventScroll:true});
    };
  }
  function dashboard(root,plan,records,athlete,beforeWeek,blocked) {
    if (!root) return;
    const entries = [];
    for (const day of [1,3,5,2,4,6]) for (const exercise of plan?.days?.[day] || []) {
      if (!prescription(exercise)) continue;
      entries.push({name:exercise.name,day,result:assess(exercise,records,athlete,day,beforeWeek,blocked)});
    }
    if (!entries.length) {
      root.innerHTML='<p class="adaptive-muted">Las recomendaciones aparecerán cuando tengas ejercicios compatibles en tu rutina.</p>';
      return;
    }
    const counts={ready:0,review:0,stable:0,maintain:0,collect:0};
    for (const entry of entries) counts[entry.result.status]++;
    const rank={review:0,ready:1,stable:2,maintain:3,collect:4};
    entries.sort((a,b)=>rank[a.result.status]-rank[b.result.status]);
    const active = entries.filter(entry=>entry.result.status!=="collect").slice(0,3);
    const remaining = entries.filter(entry=>!active.includes(entry));
    const item = ({name,day,result})=>'<li class="adaptive-dashboard-item"><div class="adaptive-item-title"><strong>'+escape(name)+'</strong><small>'+DAYS[day]+'</small></div><span class="adaptive-state" data-adaptive-state="'+result.status+'">'+escape(result.title)+'</span><p>'+escape(result.message)+'</p>'+timeline(result.history.slice(0,2))+'</li>';
    root.innerHTML='<div class="adaptive-counts"><div><strong>'+counts.ready+'</strong><span>Revisar progresión</span></div><div><strong>'+counts.review+'</strong><span>Consultar al profe</span></div><div><strong>'+counts.collect+'</strong><span>Recopilando datos</span></div><div><strong>'+(counts.stable+counts.maintain)+'</strong><span>Consolidar carga</span></div></div>'+
      (active.length?'<ul class="adaptive-dashboard-list">'+active.map(item).join("")+'</ul>':'<p class="adaptive-muted">Completa tus entrenamientos y confirma las reps y la sensación al terminar cada ejercicio para obtener recomendaciones personalizadas.</p>')+
      (remaining.length?'<details class="adaptive-all"><summary>Ver '+(active.length?"otros ":"")+'ejercicios ('+remaining.length+')</summary><ul class="adaptive-dashboard-list">'+remaining.map(item).join("")+'</ul></details>':'');
  }
  function feedbackLabel(exercise) {
    const info=feedbackInfo(exercise);
    return info?info.label+(info.confirmed?"":" · Solo sensación; cargas y reps sin confirmar"):null;
  }
  return {prescription,observation,confirm,history,assess,card,feedbackMarkup,renderFeedback,dashboard,feedbackLabel,feedbackInfo,invalidateConfirmation};
})();
