const GymFeedback=(()=>{
 const categories={error:"Error",suggestion:"Sugerencia",question:"Consulta"};
 const statuses={pending:"Pendiente",reviewing:"En revisión",resolved:"Resuelto"};
 const BUILD=2027010226;
 function validated(category,description){
  const clean=String(description??"").trim();
  if(!Object.hasOwn(categories,category)||clean.length<10||clean.length>2000)throw Error("Escribe una descripción de 10 a 2000 caracteres.");
  return {report_category:category,report_description:clean,build_number:BUILD};
 }
 async function rpc(base,key,token,name,body={},fetcher=fetch){
  const response=await fetcher(base+"/rest/v1/rpc/"+name,{
   method:"POST",cache:"no-store",headers:{apikey:key,Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(body)
  });
  if(!response.ok){
   let details;try{details=await response.json()}catch{}
   const message=details?.code==="55000"?"El canal de soporte todavía no está habilitado.":details?.code==="22023"?"Revisa el formulario o inténtalo más tarde (máximo 10 reportes al día).":
    response.status===401||response.status===403?"No tienes acceso. Vuelve a iniciar sesión.":"No se pudo conectar con MOTI Feedback. Inténtalo más tarde.";
   throw Error(message);
  }
  return response.json();
 }
 function api(client,base,key,userId,guard,fetcher=fetch){
  async function call(name,body){
   if(!guard())throw Error("La sesión cambió.");
   const {data,error}=await client.auth.getSession();
   if(error||!data?.session?.access_token||data.session.user?.id!==userId||!guard())throw Error("La sesión cambió.");
   const result=await rpc(base,key,data.session.access_token,name,body,fetcher);
   if(!guard())throw Error("La sesión cambió.");
   return result;
  }
  return {ready:()=>call("moti_pilot_reporting_ready"),list:()=>call("moti_pilot_my_reports"),submit:async (category,description,requestId,shareName=false)=>call(shareName===true?"moti_pilot_submit_named":"moti_pilot_submit",{...validated(category,description),request_id:requestId})};
 }
 function textNode(parent,tag,value,cls){
  const node=document.createElement(tag);node.textContent=String(value??"");
  if(cls)node.className=cls;parent.append(node);return node;
 }
 function renderRows(root,rows){
  root.replaceChildren();
  if(!rows.length){textNode(root,"p","Todavía no enviaste reportes.","muted");return}
  for(const row of rows){
   const article=document.createElement("article");article.className="moti-feedback-report";root.append(article);
   textNode(article,"strong",(categories[row.category]||"Reporte")+" · "+(statuses[row.status]||"Sin estado"));
   textNode(article,"small",new Date(row.created_at).toLocaleString("es-UY"),"muted");
   textNode(article,"small",row.share_sender_name===true?"Compartiste tu nombre de perfil":"Nombre no compartido","muted");
   textNode(article,"p",row.description);
   if(row.response){textNode(article,"strong","Respuesta de MOTI");textNode(article,"p",row.response)}
  }
 }
 function mount(root,service,guard){
  root.innerHTML='<details class="dash-card moti-feedback"><summary>Ayuda y sugerencias</summary><p class="muted">Envía un mensaje privado al responsable de MOTI para mejorar la app durante el piloto. No se adjuntan entrenamientos, contraseñas ni capturas automáticamente.</p><form><label>Categoría<select name="category"><option value="error">Reportar un error</option><option value="suggestion">Sugerir una mejora</option><option value="question">Consulta</option></select></label><label>Descripción<textarea name="description" rows="4" minlength="10" maxlength="2000" required placeholder="Contanos qué pasó o qué mejorarías"></textarea></label><label class="moti-feedback-consent"><input type="checkbox" name="shareName"><span>Compartir mi nombre de perfil con MOTI Admin</span></label><p class="muted">Es opcional. Si no lo marcas, el administrador solo verá tu rol, no tu nombre de perfil.</p><p class="muted">No incluyas contraseñas ni datos sensibles propios o de otras personas.</p><button type="submit" class="next">Enviar a MOTI</button><p role="status" data-feedback-status></p></form><div class="moti-feedback-head"><h3>Mis reportes</h3><button type="button" class="plain" data-feedback-refresh>Actualizar</button></div><div data-feedback-list aria-live="polite"></div></details>';
  const details=root.querySelector("details"),form=root.querySelector("form"),status=root.querySelector("[data-feedback-status]"),list=root.querySelector("[data-feedback-list]"),refresh=root.querySelector("[data-feedback-refresh]"),button=form.querySelector("button");
  const alive=()=>root.isConnected&&guard();
  let seq=0,pending=null,available=false,sending=false;
  button.disabled=true;
  async function load(){
   if(!alive()||!details.open)return;
   const attempt=++seq;refresh.disabled=true;
   try{
    const [ready,rows]=await Promise.all([service.ready(),service.list()]);
    if(alive()&&seq===attempt){available=ready===true;button.disabled=sending||!available;renderRows(list,Array.isArray(rows)?rows:[]);if(!available&&!sending)status.textContent="El canal de soporte se habilitará cuando el responsable configure su acceso.";else if(status.textContent.startsWith("El canal de soporte"))status.textContent=""}
   }
   catch{if(alive()&&seq===attempt){available=false;button.disabled=true;list.textContent="No se pudieron consultar los reportes. Inténtalo nuevamente."}}
   finally{if(alive()&&seq===attempt)refresh.disabled=false}
  }
  details.addEventListener("toggle",()=>{if(details.open)load()});
  refresh.onclick=load;
  form.onsubmit=async e=>{
   e.preventDefault();if(!alive()||button.disabled||!available||sending)return;
   let input;try{input=validated(form.elements.category.value,form.elements.description.value)}catch(error){status.textContent=error.message;return}
   const shareName=form.elements.shareName.checked===true;
   const signature=JSON.stringify({...input,shareName});
   if(!pending||pending.signature!==signature)pending={signature,id:crypto.randomUUID()};
   sending=true;button.disabled=true;form.elements.category.disabled=true;form.elements.description.disabled=true;form.elements.shareName.disabled=true;status.textContent="Enviando…";
   try{
    const id=await service.submit(input.report_category,input.report_description,pending.id,shareName);
    if(!alive())return;
    if(id!==pending.id)throw Error("No se pudo confirmar la recepción.");
    pending=null;form.reset();status.textContent="Reporte recibido. Puedes seguir su respuesta aquí.";await load();
   }catch(error){if(alive())status.textContent=error.message||"No se pudo confirmar el envío. Inténtalo nuevamente."}
   finally{sending=false;if(alive()){button.disabled=!available;form.elements.category.disabled=false;form.elements.description.disabled=false;form.elements.shareName.disabled=false}}
  };
 }
 return {categories,statuses,BUILD,validated,rpc,api,mount,textNode};
})();
