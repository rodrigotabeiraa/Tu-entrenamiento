function renderAthleteDashboard(root, profile, email, history, openRoutine) {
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
      <section class="dash-card dash-welcome">
        <div>
          <h2>Bienvenido, ${h(profile.display_name)}</h2>
          <p class="dash-training-number">Llevas <strong>${attendance.length} ${attendance.length === 1 ? "día" : "días"} de entrenamiento</strong></p>
          <p class="muted">Fecha de inicio: ${h(startLabel)}</p>
        </div>
        <button class="next" type="button" data-open-routine>Ir a mi rutina →</button>
      </section>
      <nav class="athlete-nav" aria-label="Perfil del atleta">
        <button type="button" data-profile-view="progress" aria-controls="athleteProgress">Progreso</button>
        <button type="button" data-profile-view="body" aria-controls="athleteBody">Datos corporales</button>
        <button type="button" data-profile-view="account" aria-controls="athleteAccount">Mi cuenta</button>
      </nav>
      <section id="athleteProgress" class="dashboard" data-profile-panel="progress" aria-label="Progreso">
      <section class="dash-card">
        <h3>Actividad de las últimas 4 semanas</h3>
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
          <form class="account-password-form" data-password-form>
            ${accountPasswordField("accountCurrentPassword","Contraseña actual","current-password")}
            ${accountPasswordField("accountNewPassword","Contraseña nueva","new-password",8)}
            ${accountPasswordField("accountConfirmPassword","Repetir contraseña nueva","new-password",8)}
            <p class="muted dash-caption" id="accountPasswordHint">La nueva contraseña debe tener al menos 8 caracteres.</p>
            <div class="account-password-code" data-password-code hidden>
              <label for="accountPasswordCode">Código de verificación</label>
              <input id="accountPasswordCode" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="12" disabled>
              <button class="plain" type="button" data-send-password-code>Enviar código</button>
            </div>
            <div class="account-password-actions">
              <button type="submit" class="next">Guardar contraseña</button>
              <p class="muted dash-caption" role="status" data-password-status></p>
            </div>
          </form>
        </section>
      </section>
    </div>`;

  const find = selector => root.querySelector(selector);
  find("[data-open-routine]").onclick = openRoutine;
  const viewButtons = [...root.querySelectorAll("[data-profile-view]")];
  const panels = [...root.querySelectorAll("[data-profile-panel]")];
  let bodyLoaded = false;
  function showProfileView(view) {
    viewButtons.forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.profileView===view)));
    panels.forEach(panel=>{panel.hidden=panel.dataset.profilePanel!==view});
    if(view==="body"&&!bodyLoaded){
      bodyLoaded=true;
      setupBodyMetrics(find("[data-body-form]"),find("[data-body-history]"),profile.id);
    }
  }
  viewButtons.forEach(button=>button.onclick=()=>showProfileView(button.dataset.profileView));
  showProfileView("progress");
  setupPasswordForm(find("[data-password-form]"));
  showAccountAlias(find("[data-account-alias]"),profile.id);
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

async function showAccountAlias(row, profileId) {
  try {
    const {data,error}=await gymSupabase.from("gym_profiles").select("login_name").eq("id",profileId).maybeSingle();
    if (!error&&data?.login_name) {
      row.querySelector("dd").textContent=data.login_name;
      row.hidden=false;
    }
  } catch {}
}

function accountPasswordField(id,label,autocomplete,minLength) {
  return `<div>
    <label for="${id}">${label}</label>
    <div class="account-password-field">
      <input id="${id}" name="${id}" type="password" autocomplete="${autocomplete}" ${minLength?`minlength="${minLength}" maxlength="128" aria-describedby="accountPasswordHint"`:""} required>
      <button class="plain" type="button" data-password-toggle aria-controls="${id}" aria-label="Mostrar ${label.toLowerCase()}" aria-pressed="false">Ver</button>
    </div>
  </div>`;
}

function setupPasswordForm(form) {
  const current=form.elements.accountCurrentPassword;
  const next=form.elements.accountNewPassword;
  const confirmation=form.elements.accountConfirmPassword;
  const status=form.querySelector("[data-password-status]");
  const submit=form.querySelector("[type=submit]");
  const codeBox=form.querySelector("[data-password-code]");
  const sendCode=form.querySelector("[data-send-password-code]");
  const code=form.elements.code;
  const toggles=[...form.querySelectorAll("[data-password-toggle]")];

  for(const button of toggles){
    const field=form.querySelector("#"+button.getAttribute("aria-controls"));
    const label=button.getAttribute("aria-label").slice("Mostrar ".length);
    function setVisible(visible){
      field.type=visible?"text":"password";
      button.textContent=visible?"Ocultar":"Ver";
      button.setAttribute("aria-label",(visible?"Ocultar ":"Mostrar ")+label);
      button.setAttribute("aria-pressed",String(visible));
    }
    button.onclick=()=>setVisible(field.type==="password");
    form.addEventListener("reset",()=>setVisible(false));
  }

  function showStatus(message,error=false){
    status.textContent=message;
    status.classList.toggle("account-error",error);
  }
  function setBusy(busy){
    for(const field of [current,next,confirmation])field.readOnly=busy;
    submit.disabled=busy;
    sendCode.disabled=busy;
  }
  function explain(error) {
    if(error.code==="invalid_credentials"||error.code==="current_password_invalid")return "La contraseña actual no es correcta.";
    if(error.code==="same_password")return "Elige una contraseña distinta de la actual.";
    if(error.code==="weak_password")return "La contraseña nueva no cumple los requisitos de seguridad.";
    if(error.code==="reauthentication_not_valid")return "El código es incorrecto o venció. Puedes pedir otro.";
    if(error.code==="session_not_found"||error.code==="session_expired"||error.status===401)return "Tu sesión venció. Vuelve a iniciar sesión.";
    if(error.status===429)return "Hubo demasiados intentos. Espera un momento y vuelve a intentar.";
    return "No se pudo completar la solicitud. Vuelve a intentar.";
  }
  sendCode.onclick=async()=>{
    setBusy(true);
    showStatus("Enviando código…");
    try{
      const {error}=await gymSupabase.auth.requestPasswordCode();
      showStatus(error?explain(error):"Revisa tu correo e ingresa el código que recibiste.",Boolean(error));
      if(!error)code.focus();
    }finally{setBusy(false)}
  };
  form.onsubmit=async event=>{
    event.preventDefault();
    if(next.value!==confirmation.value){
      showStatus("Las contraseñas nuevas no coinciden.",true);
      confirmation.focus();
      return;
    }
    if(next.value===current.value){
      showStatus("Elige una contraseña distinta de la actual.",true);
      next.focus();
      return;
    }
    setBusy(true);
    showStatus("Guardando contraseña…");
    try {
      const {error}=await gymSupabase.auth.changePassword({
        currentPassword:current.value,newPassword:next.value,code:code.value.trim()
      });
      if(error?.code==="reauthentication_needed"){
        codeBox.hidden=false;
        code.disabled=false;
        code.required=true;
        showStatus("Para completar el cambio, pide un código de verificación.");
      }else if(error){
        showStatus(explain(error),true);
      }else{
        form.reset();
        codeBox.hidden=true;
        code.disabled=true;
        code.required=false;
        forgetPreviousPassword();
        showStatus("Contraseña cambiada.");
      }
    }finally{setBusy(false)}
  };
}

function forgetPreviousPassword() {
  try {
    const key="gym-moti-remembered-login";
    const saved=JSON.parse(localStorage.getItem(key)||"null");
    const identifier=saved?.identifier||saved?.email;
    if(identifier)localStorage.setItem(key,JSON.stringify({identifier}));
    else localStorage.removeItem(key);
  } catch {}
  const password=document.querySelector("#loginPassword");
  if(password)password.value="";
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
