function accountPasswordMarkup(){
  return `<form class="account-password-form" data-password-form>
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
  </form>`;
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
