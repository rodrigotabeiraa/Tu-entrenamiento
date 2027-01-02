function renderAthleteDashboard(root, profile, email, history, openRoutine, plan, historyBlocked=false,version=null,initialView="home") {
  const athlete = profileCode(profile);
  const today = dateKey(new Date());
  const trainings = Object.values(history).filter(item =>
    item.person === athlete && completedTraining(item)
  );
  const attendance = trainingAttendance(athlete,trainings,today);
  const firstDate = attendance[0];
  const startLabel = firstDate
    ? dateFrom(firstDate).toLocaleDateString("es-UY",{
        weekday:"long", day:"numeric", month:"long", year:"numeric"
      })
    : "Aún no registrado";

  root.innerHTML = `
    <div class="dashboard athlete-profile">
      <header class="home-welcome">
        <div><p class="home-eyebrow" data-home-kicker>Tu entrenamiento</p><h2>¡Vamos, ${h(profile.display_name)}!</h2></div>
        <button class="plain" type="button" data-open-routine hidden>Mi rutina →</button>
      </header>
      <section class="moti-section-head" data-section-head hidden>
        <button type="button" class="moti-back" data-profile-back>← Perfil</button>
        <h2 data-section-title></h2>
      </section>
      <section id="athleteProfileMenu" class="dashboard profile-menu" data-profile-panel="profile" aria-label="Perfil" hidden>
        <section class="dash-card moti-profile-identity"><div class="moti-avatar" aria-hidden="true">${h(String(profile.display_name||"Atleta").slice(0,1).toUpperCase())}</div><div><h3>${h(profile.display_name)}</h3><p class="muted">Tu perfil de atleta</p></div></section>
        <div data-profile-extras class="dashboard home-dashboard"></div>
        <div data-athlete-feedback></div>
        <a class="moti-admin-entry" href="moti-admin.html" target="_blank" rel="noopener noreferrer"><span>Acceso del propietario</span><strong>MOTI Admin →</strong></a>
        <button class="plain moti-logout" type="button" data-profile-logout>Cerrar sesión</button>
      </section>
      <section id="athleteStart" class="home-dashboard" data-profile-panel="home" aria-label="Inicio"></section>
      <section id="athleteProgress" class="dashboard" data-profile-panel="progress" aria-label="Progreso" hidden>
      <div class="moti-progress-links"><button type="button" class="plain" data-profile-link="insights">Mapa muscular y logros →</button><button type="button" class="plain" data-profile-link="summary">Resumen semanal →</button></div>
      <section class="dash-card adaptive-dashboard moti-coach-detail" data-moti-coach>
        ${GymAdaptive.coachHeading()}
        <div data-adaptive-dashboard></div>
      </section>
      <section class="dash-card moti-review-card" data-moti-review>
        <div class="moti-coach-heading"><span class="moti-coach-mark"><svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="4" width="20" height="24" rx="4"/><path d="M11 13l3 3 7-7M11 21h10"/></svg></span><div><h3>MOTI Review</h3><span>Análisis por entrenamiento</span></div></div>
        <div data-session-reviews></div>
      </section>
      <section class="dash-card">
        <h3>Evolución por ejercicio</h3>
        <div data-progress-history></div>
      </section>
      <section class="dash-card">
        <h3>Actividad de las últimas 4 semanas</h3>
        <p class="muted dash-caption">Primer día registrado: ${h(startLabel)}</p>
        <ul class="dash-bars" data-activity></ul>
      </section>
        <section class="dash-card">
          <h3>Entrenamientos y cargas</h3>
          <div class="dash-fields">
            <label>Período<select data-period>
              <option value="week">Esta semana</option>
              <option value="month" selected>Últimas 4 semanas</option>
              <option value="all">Todo el historial</option>
            </select></label>
            <label>Grupo muscular<select data-muscle></select></label>
          </div>
          <dl class="dash-stats" data-stats></dl>
          <p class="muted dash-caption">Mayor peso registrado por ejercicio en series realizadas. Cada ejercicio se agrupa por su músculo principal.</p>
          <ul class="dash-bars" data-lifts></ul>
          <p class="muted" data-no-lifts hidden>Aún no hay cargas registradas para esta selección.</p>
        </section>
      </section>
      <section id="athleteInsights" class="dashboard" data-profile-panel="insights" aria-label="Mapa y logros" hidden>
        <section class="dash-card moti-monthly-records" data-moti-records><h3>Récords nuevos del mes</h3><div data-monthly-records></div></section>
        <section class="dash-card muscle-card">
          <h3>Mapa muscular</h3>
          <div data-muscle-map></div>
        </section>
        <section class="dash-card personal-insights">
          <h3>Logros y desafíos</h3>
          <div data-personal-insights></div>
        </section>
      </section>
      <section id="athleteRecovery" class="dashboard" data-profile-panel="recovery" aria-label="Recuperación personal" hidden>
        <section class="dash-card recovery-journal"><h3>Diario de recuperación</h3><div data-recovery-journal></div></section>
      </section>
      <section id="athleteMessages" class="dashboard" data-profile-panel="messages" aria-label="Mi profe" hidden><section class="dash-card"><div data-athlete-conversation></div></section></section>
      <section id="athleteBody" class="dash-columns" data-profile-panel="body" aria-label="Datos corporales" hidden>
        <section class="dash-card">
          <h3>Mis datos corporales</h3>
          <form data-body-form>
            <fieldset>
              <div class="dash-fields">
                <label>Peso (kg)<input name="weight_kg" type="number" inputmode="decimal" min="1" max="500" step="0.1" required></label>
                <label>Altura (cm)<input name="height_cm" type="number" inputmode="decimal" min="30" max="300" step="0.1" required></label>
                <label>Edad (años)<input name="age" type="number" inputmode="numeric" min="1" max="120"></label>
                <label>Sexo<select name="sex">
                  <option value="">Prefiero no indicar</option><option value="female">Femenino</option>
                  <option value="male">Masculino</option><option value="other">Otro</option>
                </select></label>
              </div>
              <button type="submit" class="plain">Guardar datos</button>
            </fieldset>
            <p class="dash-result"><strong data-bmi>IMC —</strong></p>
            <p class="muted dash-caption">Índice de masa corporal = peso (kg) ÷ altura (m)².</p>
            <p class="muted dash-caption" role="status" data-body-status></p>
          </form>
        </section>
        <section class="dash-card">
          <h3>Historial de mediciones</h3>
          <div data-body-history aria-live="polite"></div>
        </section>
      </section>
      <section id="athleteAccount" class="dash-columns" data-profile-panel="account" aria-label="Mi cuenta" hidden>
        <section class="dash-card">
          <h3>Mi cuenta</h3>
          <dl class="account-identity">
            <div><dt>Nombre</dt><dd>${h(profile.display_name)}</dd></div>
            <div data-account-alias hidden><dt>Usuario</dt><dd></dd></div>
            ${email?`<div><dt>Correo</dt><dd>${h(email)}</dd></div>`:""}
          </dl>
        </section>
        <section class="dash-card">
          <h3>Cambiar contraseña</h3>
          ${accountPasswordMarkup()}
        </section>
      </section>
    </div>`;

  const find = selector => root.querySelector(selector);
  const overview=GymAthleteHome.build(plan,history,athlete,monday(),today,version,historyBlocked);
  const homePanel=find("#athleteStart");
  const homeInsights=GymAthleteHome.extraInsights(plan,history,athlete,overview.week,today,historyBlocked);
  // The focus and its evidence are shared by Inicio and Progreso; no new data
  // is collected and routine completion is the same reconciled home model.
  homeInsights.coach.focus=GymAdaptive.weeklyFocus(homeInsights.coach,overview);
  find("[data-home-kicker]").textContent=overview.weekComplete?"Tu semana de entrenamiento":overview.pending.length?"Tu próximo entrenamiento":"Tu entrenamiento"; 
  const homeHeader=document.getElementById("motiHomeActions"),bell=homeHeader.querySelector("[data-home-bell]");
  const service=GymCoachWorkspace.api(gymSupabase,GYM_SUPABASE_URL,GYM_SUPABASE_KEY,profile.id);
  bell.dataset.unread="false";bell.setAttribute("aria-label","Novedades del profe");
  let activeView="home",noticeToken=0,noticeBusy=false;
  const homeGuard=()=>homePanel.isConnected&&authUser?.id===profile.id&&screen==="home";
  async function refreshNotices(){
    if(!homeGuard()||noticeBusy)return;
    const token=++noticeToken,container=find("[data-home-notices]"),button=find("[data-home-refresh]");
    noticeBusy=true;button.disabled=true;
    try{
      const [messages,decisions]=await Promise.all([service.latestCoachMessage(profile.id,homeGuard),service.recentDecisions(profile.id,homeGuard)]);
      if(!homeGuard()||token!==noticeToken)return;
      let seen={};try{seen=GymAthleteHome.readSeen(localStorage,profile.id)}catch{}
      const rows=GymAthleteHome.noticeRows(messages[0],decisions.find(d=>d.decided_at),seen);
      GymAthleteHome.renderNotices(container,rows);
      bell.dataset.unread=String(rows.messageNew||rows.decisionNew);
      bell.setAttribute("aria-label",rows.messageNew||rows.decisionNew?"Novedades del profe, hay respuestas nuevas":"Novedades del profe");
    }catch{if(homeGuard()&&token===noticeToken)container.textContent="No se pudieron consultar las respuestas. Actualiza cuando tengas conexión."}
    finally{noticeBusy=false;if(button.isConnected)button.disabled=false}
  }
  const openPanel=view=>view==="summary"?document.getElementById("summaryButton").click():openAnalysisPanel(view);
  function openAnalysisPanel(view){
    if(view==="review"){
      showProfileView("progress");
      find("[data-moti-review]")?.scrollIntoView({block:"start"});
    }else if(view==="coach"||view==="records"){
      showProfileView(view==="coach"?"progress":"insights");
      find(view==="coach"?"[data-moti-coach]":"[data-moti-records]")?.scrollIntoView({block:"start"});
    }else showProfileView(view);
  }
  GymAthleteHome.render(homePanel,overview,openRoutine,openPanel,homeInsights,find("[data-profile-extras]"));
  find("[data-home-refresh]").onclick=refreshNotices;
  find("[data-open-routine]").onclick = ()=>openRoutine(overview.target.day);
  if(typeof GymFeedback!=="undefined"){
    const holder=find("[data-athlete-feedback]"),guard=()=>homeGuard()&&holder.isConnected;
    GymFeedback.mount(holder,GymFeedback.api(gymSupabase,GYM_SUPABASE_URL,GYM_SUPABASE_KEY,profile.id,guard),guard);
  }
  find("[data-profile-logout]").onclick=()=>document.getElementById("logout").click();
  find("[data-profile-back]").onclick=()=>showProfileView(activeView==="insights"?"progress":"profile");
  root.querySelectorAll("[data-profile-link]").forEach(b=>b.onclick=()=>openPanel(b.dataset.profileLink));
  const panels = [...root.querySelectorAll("[data-profile-panel]")];
  let bodyLoaded = false, insightsLoaded = false, recoveryLoaded = false, messagesLoaded=false,progressLoaded=false,accountLoaded=false;
  function showProfileView(view) {
    const titles={profile:"Perfil",progress:"Progreso",insights:"Mapa muscular y logros",recovery:"Recuperación",messages:"Mi profe",body:"Datos corporales",account:"Mi cuenta"};
    if(view!=="home"&&!Object.hasOwn(titles,view))view="home";
    activeView=view;
    find(".home-welcome").hidden=view!=="home";
    find("[data-open-routine]").hidden=true;
    find("[data-section-head]").hidden=view==="home";
    find("[data-section-title]").textContent=titles[view]||"";
    find("[data-profile-back]").hidden=["home","profile","progress"].includes(view);
    find("[data-profile-back]").textContent=view==="insights"?"← Progreso":"← Perfil";
    root.querySelector(".athlete-profile").dataset.view=view;
    document.body.classList.toggle("moti-athlete-home",view==="home");
    homeHeader.hidden=false;
    motiSetNav(view==="home"?"home":view==="progress"||view==="insights"?"progress":"profile");
    window.scrollTo(0,0);
    if(view==="home"||view==="profile")refreshNotices();
    panels.forEach(panel=>{panel.hidden=panel.dataset.profilePanel!==view});
    if(view==="progress"&&!progressLoaded){progressLoaded=true;setupProgress()}
    if(view==="account"&&!accountLoaded){accountLoaded=true;setupPasswordForm(find("[data-password-form]"));showAccountAlias(find("[data-account-alias]"),profile.id)}
    if(view==="insights"&&!insightsLoaded){
      insightsLoaded=true;
      find("[data-monthly-records]").innerHTML=GymAthleteHome.recordsMarkup(homeInsights.records,today);
      GymMuscleMap.render(find("[data-muscle-map]"),history,athlete,today,historyBlocked);
      GymInsights.render(find("[data-personal-insights]"),history,athlete,today,plan,historyBlocked);
    }
    if(view==="recovery"&&!recoveryLoaded){
      recoveryLoaded=true;
      GymRecoveryJournal.render(find("[data-recovery-journal]"),profile.id,today);
    }
    if(view==="messages"&&!messagesLoaded){
      messagesLoaded=true;
      const panel=find("[data-athlete-conversation]");
      GymCoachWorkspace.renderConversation(panel,service,profile.id,{guard:()=>authUser?.id===profile.id&&screen==="home",viewerId:profile.id,
        onSeen:latest=>{if(activeView==="messages"&&homeGuard())try{GymAthleteHome.markSeen(localStorage,profile.id,latest)}catch{}}
      });
    }else if(view==="messages"&&messagesLoaded){find("[data-workspace-refresh]")?.click()}
    if(view==="body"&&!bodyLoaded){
      bodyLoaded=true;
      setupBodyMetrics(find("[data-body-form]"),find("[data-body-history]"),profile.id);
    }
  }
  showProfileView(initialView);
  function setupProgress(){
  GymAdaptive.dashboard(find("[data-adaptive-dashboard]"),plan,history,athlete,overview.week,historyBlocked,homeInsights.coach);
  GymAthleteHome.renderReviews(find("[data-session-reviews]"),homeInsights.reviews);
  GymProgress.render(find("[data-progress-history]"),history,athlete,today,historyBlocked);
  const period = find("[data-period]");
  const muscle = find("[data-muscle]");
  const groups = [...new Set(Object.values(exerciseMuscles))].sort((a,b) => a.localeCompare(b,"es"));
  muscle.replaceChildren(new Option("Todos"), ...[...groups, "Otros"].map(group => new Option(group)));

  const recentWeeks = [3,2,1,0].map(offset => {
    const start = dateFrom(monday());
    start.setDate(start.getDate() - 7 * offset);
    return dateKey(start);
  });
  const weekCounts = recentWeeks.map(week => attendance.filter(date =>
    monday(dateFrom(date)) === week
  ).length);
  find("[data-activity]").innerHTML = recentWeeks.map((week, index) =>
    dashboardBar(dateFrom(week).toLocaleDateString("es-UY",{day:"numeric",month:"short"}),
      weekCounts[index], 7, weekCounts[index] === 1 ? "1 día" : weekCounts[index] + " días")
  ).join("");

  function renderStats() {
    const start = period.value === "week" ? monday() : recentWeeks[0];
    const selected = trainings.filter(item => period.value === "all" || recordedTrainingDate(item) >= start);
    const lifts = new Map();
    let series = 0;
    let repetitions = 0;
    for (const training of selected) {
      for (const exercise of training.exercises) {
        const moves = movements(exercise);
        (exercise.checks || []).forEach((done, set) => {
          if (!done) return;
          series++;
          moves.forEach((move, index) => {
            const entry = exercise.logs?.[set]?.reps?.[index];
            if (entry !== "" && entry != null && Number.isFinite(Number(entry))) repetitions += Number(entry);
            const kind = exercise.parts?.[index]?.kind || exercise.kind;
            const group = exerciseMuscles[kind] || "Otros";
            const value = weightValue(exercise, set, index);
            if (value === "" || !Number.isFinite(Number(value)) || Number(value) < 0) return;
            const key = JSON.stringify([group,move.label]);
            const best = lifts.get(key);
            if (!best || Number(value) > best.weight) lifts.set(key,{group,name:move.label,weight:Number(value)});
          });
        });
      }
    }
    const dates = period.value === "all" ? attendance : attendance.filter(date => date >= start);
    const last = dates.at(-1);
    find("[data-stats]").innerHTML = [
      ["Días entrenados", dates.length], ["Series realizadas", series],
      ["Reps. registradas", repetitions], ["Último entrenamiento", last ? dateFrom(last).toLocaleDateString("es-UY",{day:"numeric",month:"short"}) : "—"]
    ].map(([label,value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join("");
    const visible = [...lifts.values()].filter(lift => muscle.selectedIndex === 0 || lift.group === muscle.value)
      .sort((a,b) => b.weight - a.weight);
    const ceiling = Math.max(1, ...visible.map(lift => lift.weight));
    find("[data-lifts]").innerHTML = visible.map(lift =>
      dashboardBar(lift.name, lift.weight, ceiling, lift.weight + " lb · " + kg(lift.weight) + " kg")
    ).join("");
    find("[data-no-lifts]").hidden = visible.length > 0;
  }
  period.onchange = muscle.onchange = renderStats;
  renderStats();
  }
  return {showProfileView,openRoutine:()=>openRoutine(overview.target.day)};
}

async function showAccountAlias(row, profileId) {
  try {
    const {data,error}=await gymSupabase.from("gym_profiles").select("login_name").eq("id",profileId).maybeSingle();
    if (!error&&data?.login_name) {
      row.querySelector("dd").textContent=data.login_name;
      row.hidden=false;
    }
  } catch {}
}

function dashboardBar(label, value, max, display) {
  return `<li><div class="dash-bar-label"><span>${h(label)}</span><strong>${h(display)}</strong></div>
    <meter min="0" max="${max}" value="${value}" aria-label="${h(label + ": " + display)}"></meter></li>`;
}

async function setupBodyMetrics(form, history, profileId) {
  const legacyKey = "gym-body-metrics-" + profileId;
  const pendingKey = "gym-body-measurements-pending-" + profileId;
  const fields = ["weight_kg","height_cm","age","sex"];
  const status = form.querySelector("[data-body-status]");
  const controls = form.querySelector("fieldset");
  const output = form.querySelector("[data-bmi]");
  const local = read(legacyKey,null);
  let pending = read(pendingKey,[]);
  const rows = new Map(pending.map(row=>[row.id,row]));

  function legacyMeasurement(values,id) {
    const timestamp = new Date(values.updated_at);
    const row = {id,profile_id:profileId,measured_at:timestamp.toISOString(),measured_on:dateKey(timestamp)};
    for (const field of fields) row[field] = values[field] ?? null;
    return row;
  }
  function savePending(exclude = new Set()) {
    const stored = new Map([...read(pendingKey,[]),...pending].map(row=>[row.id,row]));
    for (const id of exclude) stored.delete(id);
    pending = [...stored.values()];
    localStorage.setItem(pendingKey,JSON.stringify(pending));
  }
  async function syncPending() {
    if (!pending.length) return true;
    const sent = pending.slice();
    const {error} = await gymSupabase.from("gym_body_measurements")
      .upsert(sent,{onConflict:"id",ignoreDuplicates:true});
    if (error) return false;
    const synced = new Set(sent.map(row=>row.id));
    pending = pending.filter(row=>!synced.has(row.id));
    for (const row of sent) rows.set(row.id,row);
    try { savePending(synced); } catch {}
    return true;
  }
  function renderHistory() {
    renderBodyMeasurements(history,[...rows.values()],new Set(pending.map(row=>row.id)));
  }
  function fill(values) {
    for (const field of fields) form.elements[field].value = values?.[field] ?? "";
    updateBMI();
  }
  function updateBMI() {
    const weight = form.elements.weight_kg;
    const height = form.elements.height_cm;
    const valid = weight.validity.valid && height.validity.valid && weight.value && height.value;
    const bmi = valid ? Number(weight.value) / ((Number(height.value) / 100) ** 2) : null;
    output.textContent = "IMC " + (bmi == null ? "—" : bmi.toLocaleString("es-UY",{maximumFractionDigits:1}));
  }
  form.oninput = updateBMI;
  form.onsubmit = async event => {
    event.preventDefault();
    const now = new Date();
    const values = {id:crypto.randomUUID(),profile_id:profileId,measured_at:now.toISOString(),measured_on:dateKey(now)};
    for (const field of fields) {
      const value = form.elements[field].value;
      values[field] = value === "" ? null : field === "sex" ? value : Number(value);
    }
    controls.disabled = true;
    status.textContent = "Guardando…";
    pending.push(values);
    let storedLocally = false;
    try {
      try { savePending(); storedLocally = true; } catch {}
      const synced = await syncPending();
      if (synced || storedLocally) {
        rows.set(values.id,values);
        renderHistory();
        status.textContent = synced ? "Medición guardada en tu cuenta."
          : "Medición guardada en este dispositivo. Se sincronizará cuando vuelvas a abrir el panel con conexión.";
      } else {
        pending = pending.filter(row=>row.id!==values.id);
        status.textContent = "No se pudo guardar la medición.";
      }
    } catch {
      if (storedLocally) {
        rows.set(values.id,values);
        renderHistory();
      } else {
        pending = pending.filter(row=>row.id!==values.id);
      }
      status.textContent = storedLocally ? "Medición guardada en este dispositivo. Sincronización pendiente."
        : "No se pudo guardar la medición.";
    } finally {
      controls.disabled = false;
    }
  };
  controls.disabled = true;
  status.textContent = "Cargando mediciones…";
  try {
    if (local) {
      const oldRow = legacyMeasurement(local,crypto.randomUUID());
      const sameRecord = row => Date.parse(row.measured_at) === Date.parse(oldRow.measured_at);
      if (![...rows.values()].some(sameRecord)) {
        pending.push(oldRow);
        rows.set(oldRow.id,oldRow);
      }
      try { savePending(); localStorage.removeItem(legacyKey); } catch {}
    }
    const cloud = await loadBodyMeasurements(gymSupabase,"gym_body_measurements",
      "id,measured_at,measured_on,weight_kg,height_cm,age,sex",profileId);
    for (const row of cloud) rows.set(row.id,row);
    status.textContent = await syncPending() ? "" : "Hay mediciones pendientes de sincronizar.";
  } catch {
    status.textContent = "No se pudo consultar el historial en línea. Puedes guardar mediciones en este dispositivo.";
    try {
      const {data} = await gymSupabase.from("gym_body_metrics")
        .select("weight_kg,height_cm,age,sex,updated_at").eq("profile_id",profileId).maybeSingle();
      if (data) rows.set(profileId,legacyMeasurement(data,profileId));
    } catch {}
  } finally {
    controls.disabled = false;
    fill(sortBodyMeasurements([...rows.values()])[0]);
    renderHistory();
  }
}
