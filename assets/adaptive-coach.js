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
    if (!samples.length) return '<p class="adaptive-muted">Sin sesiones comparables.</p>';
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
      '<p class="adaptive-kicker">MOTI Coach · Análisis automático</p><h3>'+escape(result.title)+'</h3>'+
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
      ?"Antes de elegir, verifica que las cargas y repeticiones coincidan con las que realmente hiciste. Las reps sugeridas no cuentan como confirmadas hasta este paso. MOTI Coach usará estos datos para analizar tu progreso. Tu profe también verá la confirmación."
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
  // Analysis cards are deterministic and read-only. No chat model, API or
  // medical conclusions; a new observation can update the next-session review.
  const TIPS = [
    ["Compara condiciones","Usa la misma máquina, ajuste y técnica cuando compares tus cargas."],
    ["Repeticiones reales","Corrige las reps sugeridas antes de confirmar el ejercicio; así el análisis refleja lo que hiciste."],
    ["Técnica primero","Una carga diferente no siempre significa más progreso. Mantén el movimiento controlado."],
    ["Registra la sensación","Marca cómo se sintió el ejercicio incluso cuando no tengas una carga para anotar."],
    ["Constancia","Organiza las sesiones pendientes según tu disponibilidad y sigue la rutina que te asignó el profe."],
    ["No persigas el récord","No todas las sesiones necesitan un récord personal. También importa cumplir la programación."],
    ["Contexto importa","Si cambias de máquina o variante, registra el movimiento correcto para no mezclar comparaciones."],
    ["Series verificadas","Marca las series cuando realmente las completes; no marques las que falten para cerrar el entrenamiento."],
    ["Descanso entre series","Respeta las pausas indicadas por tu profe para comparar sesiones en condiciones similares."],
    ["Referencia inicial","La primera carga registrada es un punto de partida, no un récord nuevo."],
    ["Rango de repeticiones","Si tu rutina tiene un rango, registra cuántas reps hiciste en cada serie, no solo el máximo."],
    ["Revisa tu historial","Compara varias sesiones del mismo ejercicio y no solo el último peso."],
    ["Preparación","Antes de registrar una serie, revisa el ejercicio, el ajuste de la máquina y el objetivo indicado."],
    ["Dudas de progresión","Si un ejercicio se siente al límite, coméntalo con tu profe antes de cambiar la carga."],
    ["Tu registro es personal","Compara tus cargas con tus propios registros, no con los de otros atletas."],
    ["Carga y repeticiones","Anota ambas: dos sesiones con el mismo peso pueden tener repeticiones distintas."],
    ["Sin adivinar","Si desconoces el peso, deja el registro sin referencia en lugar de inventar un valor."],
    ["Una variante es distinta","Registra las alternativas como ejercicios distintos para conservar un historial comparable."],
    ["Semana a semana","Consulta las sesiones completas y las pendientes; una semana parcial no equivale a una semana completa."],
    ["Confirma los cambios","Si corriges una carga o reps, vuelve a elegir la sensación para confirmar el registro actualizado."],
    ["Comunicación","Usa Mi profe para consultar dudas sobre la rutina o compartir cómo te fue."]
  ];
  function dailyTip(today){
    const ms=dateMs(today),index=ms===null?0:((Math.floor(ms/DAY_MS)%TIPS.length)+TIPS.length)%TIPS.length;
    const [title,text]=TIPS[index];return {title,text};
  }
  function shift(date,days){return new Date(dateMs(date)+days*DAY_MS).toISOString().slice(0,10)}
  const rank={review:0,ready:1,stable:2,maintain:3,collect:4};
  function coachOverview(plan,records,athlete,week,today,blocked=false){
    const tip=dailyTip(today);
    if(blocked||dateMs(week)===null||dateMs(today)===null)return {blocked:true,entries:[],tip,title:"Sincronización pendiente",message:"Resuelve las diferencias para consultar tus tendencias."};
    // Caller supplies deduplicated actual-date records; independently enforce
    // ownership and temporal boundaries for the automatic analysis.
    const scope=Object.values(records||{}).filter(s=>s?.person===athlete&&Array.isArray(s.exercises)&&
      Object.hasOwn(DAYS,s.day)&&dateMs(s.week)!==null&&s.week<=week&&dateMs(s.date)!==null&&s.date<=today);
    const current=scope.filter(s=>s.date>=week),previous=scope.filter(s=>s.date>=shift(week,-7)&&s.date<=shift(today,-7));
    function stats(sessions){
      let active=0,series=0,complete=0,confirmable=0,confirmed=0,met=0,limit=0,activeExercises=0,effortRecorded=0,effortLimit=0;
      const effortLimitNames=new Set();
      for(const s of sessions){
        let logged=0;
        for(const e of s.exercises){
          const done=Array.isArray(e?.checks)?e.checks.filter(x=>x===true).length:0;
          if(!done)continue;
          logged+=done;
          // Subjective feedback is useful even for an unsupported or partial
          // exercise. It never confirms the load or prescribes an increase.
          if(!e.routineRetired){
            activeExercises++;
            const info=feedbackInfo(e);
            if(info){
              effortRecorded++;
              if(info.effort==="limit"){
                effortLimit++;
                if(typeof e.name==="string"&&e.name.trim()&&effortLimitNames.size<2)effortLimitNames.add(e.name.trim());
              }
            }
          }
          const target=prescription(e);
          if(!target||!e.checks.slice(0,target.sets).every(x=>x===true)||e.checks.length<target.sets)continue;
          complete++;
          const obs=observation(e);
          if(obs)confirmable++;
          if(obs?.effort){confirmed++;if(obs.met)met++;if(obs.effort==="limit")limit++}
        }
        if(logged){active++;series+=logged}
      }
      return {sessions:active,series,complete,confirmable,confirmed,met,limit,activeExercises,effortRecorded,effortLimit,effortLimitNames:[...effortLimitNames]};
    }
    const now=stats(current),prior=stats(previous),entries=[];
    for(const day of [1,3,5,2,4,6]){
      for(const exercise of plan?.days?.[day]||[]){
        if(!prescription(exercise))continue;
        const currentExercise=scope.filter(s=>s.week===week&&Number(s.day)===day).map(s=>matchingExercise(exercise,s.exercises)).find(e=>e?.checks?.some(x=>x===true));
        // The next occurrence can be reviewed immediately after this week's
        // recorded session; the advice inside the workout remains unchanged.
        const result=assess(exercise,scope,athlete,day,currentExercise?shift(week,7):week,false);
        entries.push({name:exercise.name,day,result});
      }
    }
    entries.sort((a,b)=>rank[a.result.status]-rank[b.result.status]);
    const highlight=entries.find(e=>e.result.status!=="collect");
    let title,message;
    if(highlight?.result.status==="review"||highlight?.result.status==="ready"){
      title=highlight.name+" · "+highlight.result.title;message=highlight.result.message;
    }else if(now.confirmable>now.confirmed){
      title="Completa tus confirmaciones";
      const missing=now.confirmable-now.confirmed;
      message="Esta semana hay "+missing+" "+(missing===1?"ejercicio terminado sin confirmación":"ejercicios terminados sin confirmar")+". Revisa las cargas y reps reales y registra cómo se sintió cada uno.";
    }else if(highlight){
      title=highlight.name+" · "+highlight.result.title;message=highlight.result.message;
    }else if(now.complete>now.confirmable){
      title="Registros para revisar";message="Hay ejercicios terminados que todavía no tienen carga y reps válidas para comparar. Si usaste carga, registra la real; en ejercicios sin carga puedes guardar tu sensación sin inventar peso.";
    }else if(now.series){
      title="Tu semana ya tiene actividad";message="Registraste "+now.series+" series en "+now.sessions+" "+(now.sessions===1?"sesión":"sesiones")+". Continúa registrando tus entrenamientos; para revisar cargas se necesitan ejercicios comparables confirmados.";
    }else if(prior.series){
      title="Una nueva semana para continuar";message="En el mismo tramo de la semana pasada registraste "+prior.series+" series. Cuando entrenes esta semana, registra tus cargas y reps reales.";
    }else{
      title="Construyendo tu referencia";message="Registra tus series y cargas reales. Al terminar cada ejercicio, confirma tus reps y sensación para que MOTI Coach pueda analizarlas.";
    }
    return {blocked:false,now,prior,entries,tip,title,message};
  }
  // Focus is based on the same weekly plan and actual-date history shown in
  // the athlete dashboard. Never set a new quota, award strength points,
  // infer readiness, require a workout, or persist a change.
  function weeklyFocus(model,overview){
    if(!model||!overview||model.blocked||overview.blocked||!model.now)return null;
    const now=model.now,goals=[],actions=[];
    const validCount=n=>Number.isSafeInteger(n)&&n>=0;
    const planned=overview.plannedSlots,completed=overview.completedSlots;
    const validPlan=validCount(planned)&&planned<=6&&validCount(completed)&&completed<=planned&&planned>0;
    const scheduled=validPlan?(overview.slots||[]).filter(s=>s.planned>0).length:0;
    if(validPlan){
      goals.push({label:"Sesiones previstas",done:completed,total:planned,description:"Sesiones con todas las series previstas registradas. El objetivo lo define tu profe."});
    }
    if(validCount(now.activeExercises)&&now.activeExercises>0&&validCount(now.effortRecorded)&&now.effortRecorded<=now.activeExercises){
      goals.push({label:"Sensaciones registradas",done:now.effortRecorded,total:now.activeExercises,description:"Registros de ejercicio con series realizadas y sensación voluntaria."});
    }
    if(validCount(now.confirmable)&&now.confirmable>0&&validCount(now.confirmed)&&now.confirmed<=now.confirmable){
      goals.push({label:"Confirmaciones de carga y reps",done:now.confirmed,total:now.confirmable,description:"Ejercicios individuales terminados con datos que permiten confirmar."});
    }
    const entries=Array.isArray(model.entries)?model.entries:[];
    const count=status=>entries.filter(e=>e?.result?.status===status).length;
    const review=count("review"),ready=count("ready");
    const examples=names=>names.length?" Por ejemplo: "+names.join(", ")+".":"";
    const namesFor=status=>[...new Set(entries.filter(e=>e?.result?.status===status&&typeof e.name==="string"&&e.name.trim()).map(e=>e.name.trim()))].slice(0,2);
    const add=(key,title,evidence,action)=>actions.push({key,title,evidence,action});
    if(now.effortLimit>0){
      add("limit","Revisá las sensaciones al límite",now.effortLimit+" "+(now.effortLimit===1?"registro de ejercicio indica":"registros de ejercicio indican")+" sensación al límite esta semana."+examples(now.effortLimitNames||[]),
        "Comentá cómo te sentiste con tu profe antes de cambiar las cargas; el registro no mide tu recuperación.");
    }else if(review){
      add("review","Conversá con tu profe",review+" "+(review===1?"ejercicio de la rutina necesita":"ejercicios de la rutina necesitan")+" revisión según sus últimas confirmaciones."+examples(namesFor("review")),
        "Consultá las recomendaciones por ejercicio y decidí los cambios con tu entrenador.");
    }
    if(now.confirmable>now.confirmed){
      const missing=now.confirmable-now.confirmed;
      add("confirm","Mejorá la calidad de tus registros",missing+" "+(missing===1?"ejercicio terminado aún sin confirmar":"ejercicios terminados aún sin confirmar")+".",
        "Si ya entrenaste, revisá las cargas y reps reales y confirma la sensación. No marques series que no hiciste.");
    }
    if(now.activeExercises>now.effortRecorded){
      const missing=now.activeExercises-now.effortRecorded;
      add("effort","Registrá cómo te sentiste",missing+" "+(missing===1?"registro todavía no tiene":"registros todavía no tienen")+" sensación de esfuerzo.",
        "Cuando revises esos ejercicios, registrá la sensación si la recordás. No hace falta inventar una carga ni una sensación.");
    }
    // Do not foreground progression while any review or limit signal exists.
    if(ready&&!review&&!now.effortLimit){
      add("progress","Revisá una posible progresión",ready+" "+(ready===1?"ejercicio tiene":"ejercicios tienen")+" dos sesiones comparables confirmadas con margen."+examples(namesFor("ready")),
        "Revisá el detalle con tu profe; MOTI Coach no autoriza ni aplica cambios de carga.");
    }
    if(validPlan&&completed===planned){
      add("complete","Semana registrada",completed+" de "+planned+" sesiones con sus series previstas registradas.",
        "Podés revisar el resumen y respetar tu descanso. No necesitás sumar sesiones para mejorar esta meta.");
    }else if(validPlan&&completed<planned){
      if(scheduled<planned){
        add("planning","Revisá la programación",scheduled+" de "+planned+" sesiones semanales tienen ejercicios planificados.",
          "Si faltan sesiones, consultá a tu profe. No hace falta crear ejercicios por tu cuenta.");
      }else {
        add("routine","Seguí tu planificación",completed+" de "+planned+" sesiones previstas con su registro completo.",
          "Organizá las sesiones pendientes según tu disponibilidad, la rutina del profe y tu descanso.");
      }
    }else if(!validPlan){
      add("no-plan","Consultá tu rutina","No hay un objetivo semanal de sesiones disponible.","Consultá la programación de tu profe; podés revisar el historial sin fijar una meta nueva.");
    }
    if(!actions.length){
      add("reference","Construí tu referencia","Todavía no hay suficientes registros comparables.","Cuando entrenes, registrá lo que realmente hagas y, si podés, cómo se sintió.");
    }
    return {goals,actions:actions.slice(0,3)};
  }
  function focusMarkup(focus,compact=false){
    if(!focus||!focus.actions?.length)return "";
    const action=f=>'<div class="moti-focus-action"><strong>'+escape(f.title)+'</strong><p>'+escape(f.evidence)+'</p><small>'+escape(f.action)+'</small></div>';
    const validGoals=(focus.goals||[]).filter(g=>Number.isSafeInteger(g?.done)&&Number.isSafeInteger(g?.total)&&g.done>=0&&g.total>0&&g.done<=g.total);
    const goals=compact?validGoals.filter(g=>g.label==="Sesiones previstas"):validGoals;
    const markup=goals.length?'<div class="moti-focus-goals">'+goals.map(g=>'<div class="moti-focus-goal"><div><span>'+escape(g.label)+'</span><strong>'+g.done+' / '+g.total+'</strong></div><meter min="0" max="'+g.total+'" value="'+g.done+'" aria-label="'+escape(g.label)+'"></meter>'+(!compact?'<small>'+escape(g.description)+'</small>':'')+'</div>').join("")+'</div>':"";
    return '<section class="moti-focus" aria-label="Enfoque semanal"><h4>Tu enfoque semanal</h4>'+action(focus.actions[0])+markup+
      (!compact&&focus.actions.length>1?'<div class="moti-focus-next"><h5>También podés revisar</h5>'+focus.actions.slice(1).map(action).join("")+'</div>':'')+
      (!compact?'<p class="moti-coach-footnote">Objetivos de registro, no una evaluación de tu rendimiento ni una exigencia de entrenar más. No modifican la rutina.</p>':'')+'</section>';
  }
  function coachHeading(){
    // Small circuit/spark identity, not a claim of a generative AI service.
    return '<div class="moti-coach-heading"><span class="moti-coach-mark"><svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="7" width="18" height="18" rx="5"/><path d="M12 7V3m8 4V3m-8 26v-4m8 4v-4M7 12H3m4 8H3m26-8h-4m4 8h-4M16 10l1.9 4.1L22 16l-4.1 1.9L16 22l-1.9-4.1L10 16l4.1-1.9Z"/></svg></span><div><h3>MOTI Coach</h3><span>Asistente inteligente · Análisis automático</span></div></div>';
  }
  function tipMarkup(tip){
    return '<div class="moti-coach-tip"><span>TIP DEL DÍA</span><strong>'+escape(tip.title)+'</strong><p>'+escape(tip.text)+'</p></div>';
  }
  function overviewMarkup(model,compact=false){
    const now=model.now,prior=model.prior;
    const summary='<div class="moti-coach-summary"><strong>'+escape(model.title)+'</strong><p>'+escape(model.message)+'</p></div>';
    const metrics=model.blocked?"":'<p class="moti-coach-period">Esta semana</p><div class="moti-coach-metrics"><div><strong>'+now.sessions+'</strong><span>Sesiones activas</span></div><div><strong>'+now.series+'</strong><span>Series registradas</span></div><div><strong>'+(now.confirmable?now.confirmed+'/'+now.confirmable:'—')+'</strong><span>Ejercicios confirmados*</span></div></div>';
    const detail=model.blocked||compact?"":'<div class="moti-coach-evidence"><h4>Lectura de tus registros</h4><ul>'+
      '<li>'+ (now.confirmed?"Alcanzaste el objetivo mínimo en "+now.met+" de "+now.confirmed+" ejercicios confirmados.":"Aún no hay ejercicios con cargas, reps y sensación confirmadas esta semana.")+'</li>'+
      (now.complete>now.confirmable?'<li>'+ (now.complete-now.confirmable)+' ejercicios terminados no tienen datos de carga y reps suficientes para comparar; los ejercicios sin carga también se pueden registrar.</li>':'')+
      (model.records>0?'<li>Este mes superaste tu carga anterior en '+model.records+' '+(model.records===1?'ejercicio':'ejercicios')+'. Consulta Récords nuevos para ver el detalle.</li>':'')+
      (now.limit?'<li>'+now.limit+' '+(now.limit===1?"ejercicio confirmado se sintió":"ejercicios confirmados se sintieron")+' al límite. Coméntalo con el profe antes de cambiar cargas.</li>':'')+
      (prior.series?'<li>En el mismo tramo de la semana pasada registraste '+prior.series+' series; ahora llevas '+now.series+'. Las series no miden fuerza por sí solas.</li>':'')+
      '</ul></div>';
    const focus=model.blocked?"":focusMarkup(model.focus,compact);
    return focus+(focus&&compact?"":summary)+metrics+(!model.blocked?'<p class="moti-coach-footnote">*Ejercicios individuales terminados con carga y reps registradas.</p>':'')+detail+tipMarkup(model.tip);
  }
  function dashboard(root,plan,records,athlete,beforeWeek,blocked,model=null) {
    if (!root) return;
    const prefix=model?overviewMarkup(model)+ '<p class="moti-coach-footnote">MOTI Coach analiza los registros automáticamente mediante reglas. Las indicaciones de tu profe están en Mi profe; la rutina no se modifica.</p>':"";
    if(blocked){root.innerHTML=prefix||'<p class="adaptive-muted">Resuelve las diferencias de sincronización para consultar tus recomendaciones.</p>';return}
    const entries = model?model.entries.slice():[];
    if(!model)for (const day of [1,3,5,2,4,6]) for (const exercise of plan?.days?.[day] || []) {
      if (!prescription(exercise)) continue;
      entries.push({name:exercise.name,day,result:assess(exercise,records,athlete,day,beforeWeek,blocked)});
    }
    if (!entries.length) {
      root.innerHTML=prefix+'<p class="adaptive-muted">Las recomendaciones de carga aparecerán cuando tengas ejercicios compatibles en tu rutina.</p>';
      return;
    }
    const counts={ready:0,review:0,stable:0,maintain:0,collect:0};
    for (const entry of entries) counts[entry.result.status]++;
    entries.sort((a,b)=>rank[a.result.status]-rank[b.result.status]);
    const active = entries.filter(entry=>entry.result.status!=="collect").slice(0,3);
    const remaining = entries.filter(entry=>!active.includes(entry));
    const item = ({name,day,result})=>'<li class="adaptive-dashboard-item"><div class="adaptive-item-title"><strong>'+escape(name)+'</strong><small>'+DAYS[day]+'</small></div><span class="adaptive-state" data-adaptive-state="'+result.status+'">'+escape(result.title)+'</span><p>'+escape(result.message)+'</p>'+timeline(result.history.slice(0,2))+'</li>';
    root.innerHTML=prefix+'<h4 class="moti-coach-section-title">Recomendaciones por ejercicio</h4><div class="adaptive-counts"><div><strong>'+counts.ready+'</strong><span>Revisar progresión</span></div><div><strong>'+counts.review+'</strong><span>Consultar al profe</span></div><div><strong>'+counts.collect+'</strong><span>Recopilando datos</span></div><div><strong>'+(counts.stable+counts.maintain)+'</strong><span>Consolidar carga</span></div></div>'+
      (active.length?'<ul class="adaptive-dashboard-list">'+active.map(item).join("")+'</ul>':'<p class="adaptive-muted">Al terminar un ejercicio, revisa peso y reps reales y selecciona cómo se sintió. Aquí aparecerán las recomendaciones automáticas en cuanto haya datos comparables.</p>')+
      (remaining.length?'<details class="adaptive-all"><summary>Ver '+(active.length?"otros ":"")+'ejercicios ('+remaining.length+')</summary><ul class="adaptive-dashboard-list">'+remaining.map(item).join("")+'</ul></details>':'');
  }
  function feedbackLabel(exercise) {
    const info=feedbackInfo(exercise);
    return info?info.label+(info.confirmed?"":" · Solo sensación; cargas y reps sin confirmar"):null;
  }
  return {prescription,observation,confirm,history,assess,card,feedbackMarkup,renderFeedback,dashboard,feedbackLabel,feedbackInfo,invalidateConfirmation,coachOverview,coachHeading,overviewMarkup,dailyTip,weeklyFocus,focusMarkup};
})();
