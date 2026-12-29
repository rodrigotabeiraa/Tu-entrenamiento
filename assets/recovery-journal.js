// Optional local-only wellness journal. No cloud writes and no readiness,
// recovery, medical or load recommendations. Isolated by account UUID.
const GymRecoveryJournal=(()=>{
 const LEVELS=Object.freeze({
  sleepQuality:{"poor":"Baja","average":"Regular","good":"Buena"},
  energy:{"low":"Baja","medium":"Media","high":"Alta"},
  fatigue:{"low":"Bajo","medium":"Medio","high":"Alto"}
 });
 const fieldNames={sleepQuality:"Calidad del descanso",energy:"Energía",fatigue:"Cansancio"};
 const key=profileId=>"gym-recovery-journal-v1:"+profileId;
 function validDate(value,today){
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value>today)return false;
  const d=new Date(value+"T00:00:00Z");
  return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value;
 }
 function entry(value,today){
  if(!value||!validDate(value.date,today))throw Error("Selecciona una fecha válida que no sea futura.");
  const result={date:value.date,sleepHours:null,sleepQuality:"",energy:"",fatigue:""};
  const raw=value.sleepHours;
  if(raw!=null&&raw!==""){
   if(typeof raw!=="number"&&typeof raw!=="string"||typeof raw==="string"&&!/^\d+(?:[.,]\d+)?$/.test(raw.trim()))throw Error("Las horas de sueño deben ser un número entre 0 y 24.");
   const hours=Number(String(raw).replace(",","."));
   if(!Number.isFinite(hours)||hours<0||hours>24)throw Error("Las horas de sueño deben estar entre 0 y 24.");
   result.sleepHours=hours;
  }
  for(const field of Object.keys(LEVELS)){
   const level=value[field]??"";
   if(typeof level!=="string"||level!==""&&!Object.hasOwn(LEVELS[field],level))throw Error("Selecciona una opción válida.");
   result[field]=level;
  }
  if(result.sleepHours===null&&!result.sleepQuality&&!result.energy&&!result.fatigue)throw Error("Completa al menos un dato.");
  return result;
 }
 function validateArray(rows,today){
  if(!Array.isArray(rows)||rows.length>20000)throw Error("El diario tiene un formato no válido.");
  const seen=new Set(),result=[];
  for(const row of rows){const record=entry(row,today);if(seen.has(record.date))throw Error("Hay fechas repetidas en el diario.");seen.add(record.date);result.push(record)}
  return result.sort((a,b)=>b.date.localeCompare(a.date));
 }
 function read(storage,profileId,today){
  if(typeof profileId!=="string"||!profileId)throw Error("No se encontró tu cuenta.");
  const raw=storage.getItem(key(profileId));
  return raw==null?[]:validateArray(JSON.parse(raw),today);
 }
 function write(storage,profileId,today,rows){
  if(typeof profileId!=="string"||!profileId)throw Error("No se encontró tu cuenta.");
  const validated=validateArray(rows,today);
  storage.setItem(key(profileId),JSON.stringify(validated));return validated;
 }
 function save(storage,profileId,today,value,expected){
  const record=entry(value,today),rows=read(storage,profileId,today),current=rows.find(x=>x.date===record.date)||null;
  if(JSON.stringify(current)!==JSON.stringify(expected??null))throw Error("Este día cambió en otra pestaña. Vuelve a elegir la fecha y revisa los datos antes de guardar.");
  return write(storage,profileId,today,[record,...rows.filter(x=>x.date!==record.date)]);
 }
 function remove(storage,profileId,today,date,expected){
  const rows=read(storage,profileId,today),current=rows.find(x=>x.date===date)||null;
  if(JSON.stringify(current)!==JSON.stringify(expected??null))throw Error("Este día cambió. Vuelve a elegir la fecha.");
  return write(storage,profileId,today,rows.filter(x=>x.date!==date));
 }
 function backup(storage,profileId,today){
  return {type:"gym-recovery-journal-v1",profileId,entries:read(storage,profileId,today)};
 }
 function restore(storage,profileId,today,file){
  if(!file||file.type!=="gym-recovery-journal-v1"||file.profileId!==profileId)throw Error("El respaldo no corresponde a tu cuenta.");
  const incoming=validateArray(file.entries,today),existing=read(storage,profileId,today),known=new Map(existing.map(row=>[row.date,row]));
  let added=0,skipped=0;
  for(const row of incoming){if(known.has(row.date))skipped++;else{known.set(row.date,row);added++}}
  const rows=added?write(storage,profileId,today,[...known.values()]):existing;
  return {rows,added,skipped};
 }
 const htmlEscape=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const displayDate=date=>new Date(date+"T12:00:00").toLocaleDateString("es-UY",{day:"numeric",month:"short",year:"numeric"});
 function render(root,profileId,today,storage){
  if(!root)return;
  if(!storage)try{storage=localStorage}catch{root.textContent="El almacenamiento local no está disponible; no se puede abrir el diario.";return}
  const selects=Object.entries(LEVELS).map(([field,options])=>'<label>'+fieldNames[field]+'<select name="'+field+'"><option value="">Sin indicar</option>'+Object.entries(options).map(([value,label])=>'<option value="'+value+'">'+label+'</option>').join("")+'</select></label>').join("");
  root.innerHTML='<p class="muted dash-caption">Registro personal y voluntario. Guardado únicamente en este navegador, separado por cuenta; no se sincroniza ni lo ve el profe. Si borras los datos del navegador, perderás los registros que no hayas respaldado.</p>'+
   '<form data-recovery-journal-form><div class="dash-fields"><label>Fecha<input name="date" type="date" required max="'+htmlEscape(today)+'" value="'+htmlEscape(today)+'"></label><label>Horas de sueño (opcional)<input name="sleepHours" type="text" inputmode="decimal" placeholder="Ej. 7,5" maxlength="6"></label>'+selects+'</div>'+
   '<div class="actions"><button class="next" type="submit">Guardar registro</button><button class="plain" type="button" data-journal-remove hidden>Quitar este día</button></div></form>'+
   '<p data-journal-status class="note" role="status"></p><h4>Últimos registros</h4><div data-journal-history></div>'+
   '<details class="journal-backup"><summary>Respaldo privado</summary><p class="muted dash-caption">El archivo contiene tus datos de descanso. Consérvalo de forma privada. La importación no reemplaza fechas existentes.</p><div class="actions"><button class="plain" type="button" data-journal-export>Descargar respaldo</button><label class="plain journal-file">Importar respaldo<input type="file" accept=".json,application/json" data-journal-import></label><button class="plain" type="button" data-journal-clear>Borrar diario de este dispositivo</button></div></details>'+
   '<p class="muted dash-caption">Es un diario de sensaciones, no una evaluación médica de recuperación. No modifica la rutina ni recomienda aumentar o reducir cargas.</p>';
  const find=q=>root.querySelector(q),form=find("[data-recovery-journal-form]"),status=find("[data-journal-status]"),history=find("[data-journal-history]");
  const fields=form.elements;
  let expected=null,validStorage=true;
  const message=(text,error=false)=>{status.textContent=text;status.classList.toggle("journal-error",error)};
  const showRecord=record=>{
   fields.sleepHours.value=record?.sleepHours??"";
   for(const field of Object.keys(LEVELS))fields[field].value=record?.[field]||"";
   expected=record||null;find("[data-journal-remove]").hidden=!record;
  };
  function refresh(){
   try{
    const rows=read(storage,profileId,today);
    validStorage=true;
    history.replaceChildren();
    if(!rows.length){const p=document.createElement("p");p.className="muted";p.textContent="Todavía no hay registros en este dispositivo.";history.append(p)}
    else for(const item of rows.slice(0,14)){
     const button=document.createElement("button");button.type="button";button.className="journal-entry";
     const title=document.createElement("strong"),caption=document.createElement("small");title.textContent=displayDate(item.date);
     const values=[];if(item.sleepHours!==null)values.push(item.sleepHours.toLocaleString("es-UY")+" h de sueño");
     for(const field of Object.keys(LEVELS))if(item[field])values.push(fieldNames[field]+": "+LEVELS[field][item[field]]);
     caption.textContent=values.join(" · ");button.append(title,caption);
     button.onclick=()=>{fields.date.value=item.date;loadDay();fields.date.focus()};history.append(button);
    }
    find("[data-journal-export]").disabled=!rows.length;
   }catch{validStorage=false;history.textContent="No se pudo leer el diario. No se sobrescribirá automáticamente.";message("Revisa el almacenamiento del navegador antes de guardar.",true)}
  }
  function loadDay(){
   try{if(!validDate(fields.date.value,today))throw Error("Elige una fecha válida.");showRecord(read(storage,profileId,today).find(row=>row.date===fields.date.value)||null);message("");validStorage=true}
   catch(error){message(error.message||"No se pudo leer el diario.",true)}
  }
  fields.date.onchange=loadDay;
  form.onsubmit=event=>{
   event.preventDefault();if(!form.reportValidity())return;
   if(!validStorage){message("No se puede escribir en un diario que no pudo leerse.",true);return}
   try{
    const value={date:fields.date.value,sleepHours:fields.sleepHours.value};
    for(const field of Object.keys(LEVELS))value[field]=fields[field].value;
    const rows=save(storage,profileId,today,value,expected);showRecord(rows.find(row=>row.date===value.date));refresh();message("Registro guardado en este dispositivo.");
   }catch(error){message(error.message||"No se pudo guardar. Conserva esta pantalla y vuelve a intentar.",true)}
  };
  find("[data-journal-remove]").onclick=()=>{
   if(!expected||!confirm("¿Quitar el registro personal de este día?"))return;
   try{remove(storage,profileId,today,fields.date.value,expected);showRecord(null);refresh();message("Registro eliminado de este dispositivo.")}
   catch(error){message(error.message,true)}
  };
  find("[data-journal-export]").onclick=()=>{
   try{const data=backup(storage,profileId,today);const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="gym-moti-recuperacion-"+today+".json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);message("Respaldo preparado para descargar.")}
   catch(error){message(error.message,true)}
  };
  find("[data-journal-import]").onchange=async event=>{
   const input=event.currentTarget,file=input.files[0];if(!file)return;
   try{
    if(file.size>5*1024*1024)throw Error("Archivo demasiado grande.");
    const parsed=JSON.parse(await file.text());if(!root.isConnected)return;
    if(!confirm("¿Importar tu respaldo privado? Se conservarán los registros locales de las fechas ya existentes."))return;
    const result=restore(storage,profileId,today,parsed);refresh();loadDay();message("Importados: "+result.added+". Fechas existentes conservadas: "+result.skipped+".");
   }catch(error){if(root.isConnected)message(error.message||"No se pudo importar el respaldo.",true)}
   finally{input.value=""}
  };
  find("[data-journal-clear]").onclick=()=>{
   if(!confirm("¿Borrar todo el diario de recuperación de esta cuenta en este dispositivo? Descarga primero un respaldo si quieres conservarlo."))return;
   try{storage.removeItem(key(profileId));showRecord(null);refresh();message("Diario eliminado de este dispositivo.")}
   catch(error){message(error.message||"No se pudo borrar el diario.",true)}
  };
  refresh();if(validStorage)loadDay();
 }
 return {LEVELS,key,validDate,entry,read,save,remove,backup,restore,render};
})();
