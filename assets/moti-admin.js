// Separate in-memory sign-in. Never adopt or overwrite the athlete/coach storage.
const GymPilotAdmin=(()=>{
 const URL_BASE="https://sqfziboliplkftfwwfxk.supabase.co";
 const PUBLIC_KEY="sb_publishable_JhwNpnlHPjwhuQqykb1aow_AD-nS-7z";
 function client(base,key,fetcher=fetch){
  let token=null;
  async function auth(path,body,method="POST",current=token){
   const result=await fetcher(base+"/auth/v1/"+path,{method,cache:"no-store",headers:{apikey:key,
    ...(current?{Authorization:"Bearer "+current}:{}),...(body===undefined?{}:{"Content-Type":"application/json"})},
    ...(body===undefined?{}:{body:JSON.stringify(body)})});
   if(!result.ok){
    let errorCode="";try{errorCode=(await result.json())?.error_code||""}catch{}
    const messages={
     mfa_factor_name_conflict:"Hay una configuración pendiente. Inicia sesión nuevamente y prepara una nueva clave.",
     mfa_verification_failed:"El código no coincide. Usa el código actual de la clave más reciente.",
     mfa_challenge_expired:"El código venció. Ingresa el nuevo código de tu autenticador.",
     insufficient_aal:"Ya existe un autenticador verificado. Inicia sesión nuevamente con él."
    };
    throw Error(messages[errorCode]||"No se pudo verificar el acceso. Revisa tus datos o intenta nuevamente.");
   }
   if(result.status===204)return null;return result.json();
  }
  async function logout(){
   const current=token;token=null;if(current)try{await auth("logout?scope=local",undefined,"POST",current)}catch{}
  }
  async function rpc(name,body){if(!token)throw Error("Inicia sesión.");return GymFeedback.rpc(base,key,token,name,body,fetcher)}
  async function login(email,password){
   if(token)await logout();
   try{
    const data=await auth("token?grant_type=password",{email,password},"POST",null);
    if(!data?.access_token)throw Error("No se pudo iniciar sesión.");
    token=data.access_token;
    if(await rpc("moti_pilot_owner_ready",{})!==true)throw Error("Esta cuenta no tiene acceso administrativo.");
    const user=await auth("user",undefined,"GET");
    return (Array.isArray(user?.factors)?user.factors:[]).filter(f=>f.factor_type==="totp"&&f.status==="verified");
   }catch(error){await logout();throw error}
  }
  async function beginSetup(accessToken){
   if(token)await logout();
   token=accessToken;
   try{if(await rpc("moti_pilot_owner_ready",{})!==true)throw Error("Enlace no autorizado.");return true}
   catch(error){await logout();throw error}
  }
  async function setPassword(password){
   if(!token||await rpc("moti_pilot_owner_ready",{})!==true)throw Error("Enlace no autorizado.");
   if(typeof password!=="string"||password.length<12||password.length>128)throw Error("Usa entre 12 y 128 caracteres.");
   const data=await auth("user",{password},"PUT");
   if(!data?.id)throw Error("No se pudo establecer la contraseña.");
   await logout();return true;
  }
  async function recover(email,redirect){
   if(!email||!redirect)throw Error("Revisa el correo.");
   return auth("recover?redirect_to="+encodeURIComponent(redirect),{email},"POST",null);
  }
  async function enroll(){
   if(!token||await rpc("moti_pilot_owner_ready",{})!==true)throw Error("Acceso no autorizado.");
   // An interrupted setup leaves an unverified factor whose name is still reserved.
   // Only the owner's explicitly restarted, unverified MOTI Admin setup is removed.
   // Auth independently requires AAL2 to remove a verified factor.
   const user=await auth("user",undefined,"GET");
   const factors=Array.isArray(user?.factors)?user.factors:[];
   if(factors.some(f=>f.status==="verified"))throw Error("Ya existe un autenticador verificado. Cierra sesión e ingresa nuevamente.");
   for(const f of factors){
    if(f.status==="unverified"&&f.factor_type==="totp"&&f.friendly_name==="MOTI Admin"&&typeof f.id==="string"&&f.id){
     await auth("factors/"+encodeURIComponent(f.id),undefined,"DELETE");
    }
   }
   const result=await auth("factors",{factor_type:"totp",friendly_name:"MOTI Admin"});
   if(!result?.id||!result?.totp?.secret)throw Error("No se pudo iniciar la configuración.");
   return {id:result.id,secret:result.totp.secret};
  }
  async function verify(factor,code){
   if(!/^\d{6}$/.test(code))throw Error("Ingresa los seis dígitos de tu autenticador.");
   const path="factors/"+encodeURIComponent(factor);
   const challenge=await auth(path+"/challenge",{});
   if(!challenge?.id)throw Error("No se pudo verificar el segundo factor.");
   const data=await auth(path+"/verify",{challenge_id:challenge.id,code});
   if(!data?.access_token)throw Error("No se pudo verificar el segundo factor.");
   token=data.access_token;
   // No privilege inferred from the UI or from a decoded JWT. RPC checks AAL2 on the server.
   return rpc("moti_pilot_summary",{});
  }
  return {login,enroll,verify,logout,beginSetup,setPassword,recover,summary:()=>rpc("moti_pilot_summary",{}),inbox:page_offset=>rpc("moti_pilot_inbox",{page_offset}),respond:(report_id,new_status,reply)=>rpc("moti_pilot_respond",{report_id,new_status,reply})};
 }
 const metrics=[["athletes","Atletas habilitados"],["coaches","Entrenadores habilitados"],["new_accounts_7d","Altas · 7 días"],["active_7d","Actividad detectada · 7 días"],["routine_assignments","Rutinas asignadas"],["session_records_7d","Registros de sesión · 7 días"],["open_reports","Reportes abiertos"]];
 function senderLabel(row){
  const role=row.sender_role==="coach"?"Entrenador":row.sender_role==="athlete"?"Atleta":"Cuenta anterior";
  const name=typeof row.sender_name==="string"?row.sender_name.trim():"";
  return name?name+" · "+role:role+" · Nombre no compartido o no disponible";
 }
 function start(doc=document,service=client(URL_BASE,PUBLIC_KEY),setupToken=null){
  const el=id=>doc.getElementById(id),login=el("adminLogin"),factor=el("adminFactor"),panel=el("adminPanel"),setup=el("adminSetup"),logoutButton=el("adminLogout"),status=el("adminStatus");
  let epoch=0,offset=0,busy=false,enrolled=false;
  function screen(name){login.hidden=name!=="login";factor.hidden=name!=="factor";panel.hidden=name!=="panel";setup.hidden=name!=="setup";logoutButton.hidden=name==="login"}
  function say(message){status.textContent=message}
  function clear(){enrolled=false;el("adminSecret").textContent="";el("adminSecret").hidden=true;el("adminCopy").hidden=true;el("adminEnrollment").hidden=true;el("adminEnroll").disabled=false;el("adminEnroll").textContent="Preparar autenticador";el("factorChoice").replaceChildren();el("adminMetrics").replaceChildren();el("adminReports").replaceChildren();factor.reset();setup.reset();el("adminPassword").value=""}
  async function exit(message="Sesión cerrada."){epoch++;busy=false;clear();screen("login");say(message);await service.logout()}
  function showSummary(data){
   const target=el("adminMetrics");target.replaceChildren();
   for(const [key,label] of metrics){
    const card=doc.createElement("article");card.className="stat";target.append(card);
    GymFeedback.textNode(card,"small",label);GymFeedback.textNode(card,"strong",Number.isSafeInteger(data?.[key])?data[key]:"—");
   }
  }
  async function loadInbox(){
   const current=epoch;const target=el("adminReports");target.replaceChildren();el("adminPrev").disabled=true;el("adminNext").disabled=true;
   const items=await service.inbox(offset);if(epoch!==current)return;
   if(!Array.isArray(items))throw Error("No se pudo consultar la bandeja.");
   el("adminPrev").disabled=offset===0;el("adminNext").disabled=items.length<50;
   if(!items.length)GymFeedback.textNode(target,"p","No hay reportes en esta página.");
   for(const row of items){
    const article=doc.createElement("article");article.className="report";target.append(article);
    GymFeedback.textNode(article,"h3",GymFeedback.categories[row.category]||"Reporte");
    GymFeedback.textNode(article,"strong",senderLabel(row),"report-sender");
    GymFeedback.textNode(article,"small",new Date(row.created_at).toLocaleString("es-UY")+" · versión "+row.app_build);
    GymFeedback.textNode(article,"p",row.description,"description");
    const form=doc.createElement("form");article.append(form);
    const stateLabel=GymFeedback.textNode(form,"label","Estado"),select=doc.createElement("select");stateLabel.append(select);
    for(const [value,label] of Object.entries(GymFeedback.statuses)){const option=doc.createElement("option");option.value=value;option.textContent=label;select.append(option)}
    select.value=row.status;
    const responseLabel=GymFeedback.textNode(form,"label","Respuesta"),reply=doc.createElement("textarea");reply.maxLength=1000;reply.rows=3;reply.value=row.response||"";responseLabel.append(reply);
    const button=GymFeedback.textNode(form,"button","Guardar respuesta");button.type="submit";
    form.onsubmit=async e=>{
     e.preventDefault();if(epoch!==current||busy)return;
     busy=true;button.disabled=true;
     try{
      if(await service.respond(row.id,select.value,reply.value)!==true)throw Error("No se pudo guardar.");
      if(epoch!==current)return;say("Respuesta guardada.");const data=await service.summary();if(epoch===current){showSummary(data);await loadInbox()}
     }catch{if(epoch===current)await exit("No se pudo confirmar la operación. Ingresa nuevamente y verifica el estado.")}
     finally{if(epoch===current)busy=false}
    };
   }
  }
  async function update(change=0){
   if(busy||panel.hidden)return;busy=true;const current=epoch;offset=Math.max(0,offset+change);
   try{const data=await service.summary();if(epoch!==current)return;showSummary(data);await loadInbox()}
   catch{if(epoch===current)await exit("No se pudo acceder al panel. Inicia sesión nuevamente.")}
   finally{if(epoch===current)busy=false}
  }
  login.onsubmit=async e=>{
   e.preventDefault();if(busy)return;busy=true;const current=++epoch;const button=login.querySelector("button");button.disabled=true;say("Verificando acceso…");
   try{
    const factors=await service.login(el("adminEmail").value.trim(),el("adminPassword").value);
    if(epoch!==current)return;
    el("adminPassword").value="";screen("factor");say("Verifica el segundo factor.");
    if(!factors.length){el("adminEnrollment").hidden=false;el("adminVerify").disabled=true}
    else{
     el("adminVerify").disabled=false;
     for(const f of factors){const option=doc.createElement("option");option.value=f.id;option.textContent=f.friendly_name||"Autenticador";el("factorChoice").append(option)}
    }
   }catch(error){if(epoch===current){clear();say(error.message)}}
   finally{if(epoch===current){busy=false;button.disabled=false}}
  };
  el("adminEnroll").onclick=async()=>{
   if(busy)return;busy=true;const current=epoch;el("adminEnroll").disabled=true;
   // The previous key is invalid once a new setup has been requested.
   el("adminSecret").textContent="";el("adminSecret").hidden=true;el("adminCopy").hidden=true;
   el("factorChoice").replaceChildren();el("adminCode").value="";el("adminVerify").disabled=true;
   try{
    const data=await service.enroll();if(epoch!==current)return;
    const option=doc.createElement("option");option.value=data.id;option.textContent="Nuevo autenticador";el("factorChoice").replaceChildren(option);
    enrolled=true;el("adminSecret").textContent=data.secret;el("adminSecret").hidden=false;el("adminCopy").hidden=false;
    el("adminEnroll").textContent="Generar nueva clave";el("adminVerify").disabled=false;
    say("Clave preparada. Usa esta clave (no la de un intento anterior) en tu autenticador y escribe el código actual.");
   }catch(error){if(epoch===current)say(error.message||"No se pudo preparar el autenticador. Inicia sesión nuevamente.")}
   finally{if(epoch===current){busy=false;el("adminEnroll").disabled=false}}
  };
  el("adminCopy").onclick=async()=>{
   if(!enrolled||busy||el("adminSecret").hidden)return;
   try{await navigator.clipboard.writeText(el("adminSecret").textContent);say("Clave copiada. Pégala solo en tu autenticador; no la compartas.")}
   catch{say("Selecciona y copia la clave manualmente. No la compartas.")}
  };
  factor.onsubmit=async e=>{
   e.preventDefault();if(busy)return;busy=true;const current=epoch;el("adminVerify").disabled=true;
   try{
    const data=await service.verify(el("factorChoice").value,el("adminCode").value.trim());
    if(epoch!==current)return;clear();offset=0;screen("panel");showSummary(data);say("Acceso verificado.");await loadInbox();
   }catch(error){if(epoch===current){el("adminCode").value="";say(error.message||"No se pudo verificar el acceso. Comprueba el código y vuelve a intentar.");if(!panel.hidden)await exit("No se pudo cargar la bandeja. Inicia sesión nuevamente.")}}
   finally{if(epoch===current){busy=false;el("adminVerify").disabled=false}}
  };
  el("adminRecover").onclick=async()=>{
   if(busy)return;
   const email=el("adminEmail").value.trim();if(!email||!el("adminEmail").checkValidity()){say("Escribe tu correo de administrador.");return}
   busy=true;el("adminRecover").disabled=true;
   try{await service.recover(email,location.origin+location.pathname);say("Si el correo está autorizado, recibirás un enlace. Revísalo desde tu correo privado.")}
   catch{say("No se pudo solicitar el enlace. Inténtalo más tarde.")}
   finally{busy=false;el("adminRecover").disabled=false}
  };
  setup.onsubmit=async e=>{
   e.preventDefault();if(busy)return;
   const password=el("adminNewPassword").value;
   if(password!==el("adminConfirmPassword").value){say("Las contraseñas no coinciden.");return}
   busy=true;const current=epoch;el("adminSavePassword").disabled=true;
   try{await service.setPassword(password);if(epoch===current)await exit("Contraseña establecida. Ingresa y configura el segundo factor.")}
   catch{if(epoch===current)say("No se pudo establecer la contraseña. Revisa los requisitos o solicita un nuevo enlace.")}
   finally{if(epoch===current)busy=false;el("adminSavePassword").disabled=false}
  };
  logoutButton.onclick=()=>{if(!busy)exit()};
  el("adminRefresh").onclick=()=>update();el("adminPrev").onclick=()=>update(-50);el("adminNext").onclick=()=>update(50);
  // Do not retain privileged screen state when leaving the page.
  window.addEventListener("pagehide",()=>{epoch++;clear();screen("login");void service.logout()});
  screen("login");
  if(setupToken){
   busy=true;const current=++epoch;say("Comprobando el enlace privado…");
   service.beginSetup(setupToken).then(()=>{if(epoch===current){screen("setup");say("Elige tu contraseña personal.")}}).catch(()=>{if(epoch===current)say("El enlace no es válido para esta cuenta. Solicita uno nuevo.")}).finally(()=>{if(epoch===current)busy=false});
  }
 }
 return {client,start,metrics,senderLabel};
})();
