// History of recorded loads, not an estimate of muscle strength or a recommendation.
// Per-part series use the same movement identity and units used in the workout.
const GymProgress=(()=>{
 function positiveLoad(value){
  if(value===null||value===undefined||value==="")return null;
  if(typeof value!=="number"&&typeof value!=="string")return null;
  if(typeof value==="string"&&!/^\s*\d+(?:[.,]\d+)?\s*$/.test(value))return null;
  const number=Number(String(value).replace(",","."));
  return Number.isFinite(number)&&number>0?number:null;
 }
 function identity(e,part,index){
  // Do not combine unrelated exercises that merely share a muscle group.
  // Keep plan identities and different movements separate, even if named alike.
  const id=e.planExerciseId||e.id||null;
  return JSON.stringify([id,e.kind||"",String(e.name||"").trim().toLowerCase(),index,part.kind||"",String(part.label||"").trim().toLowerCase()]);
 }
 function build(history,athlete,today){
  const movements=new Map();
  for(const session of Object.values(history||{})){
   if(session?.person!==athlete||!Array.isArray(session.exercises))continue;
   const date=recordedTrainingDate(session);
   if(typeof date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(date)||date>today)continue;
   for(const exercise of session.exercises){
    if(!exercise||!Array.isArray(exercise.checks)||!exercise.name)continue;
    const parts=exercise.parts?.length?exercise.parts:[{label:exercise.name,kind:exercise.kind}];
    for(let move=0;move<parts.length;move++){
     const part=parts[move];
     if(!part||!part.label)continue;
     const key=identity(exercise,part,move);
     let peak=0,series=0;
     exercise.checks.forEach((done,set)=>{
      if(done!==true)return;
      const load=positiveLoad(GymLoads.value(exercise,set,move));
      if(load===null)return;
      peak=Math.max(peak,load);series++;
     });
     if(!series)continue;
     const entry=movements.get(key)||{key,name:parts.length>1?exercise.name+" · "+part.label:exercise.name,points:[]};
     const slot=session.week+"|"+session.day;
     // Rare duplicated records from history are consolidated per training slot.
     const old=entry.points.find(p=>p.slot===slot);
     if(old){old.load=Math.max(old.load,peak);old.date=date<old.date?old.date:date}
     else entry.points.push({slot,date,load:peak,series});
     movements.set(key,entry);
    }
   }
  }
  return [...movements.values()].map(item=>{
   item.points.sort((a,b)=>a.date.localeCompare(b.date)||a.slot.localeCompare(b.slot));
   return {...item,peak:Math.max(...item.points.map(p=>p.load)),latest:item.points.at(-1).load};
  }).sort((a,b)=>b.points.at(-1).date.localeCompare(a.points.at(-1).date)||a.name.localeCompare(b.name,"es"));
 }
 function fromReports(reports,athlete){
  const records={};
  for(const report of reports||[]){
   if(!report||report.imported||report.person!==athlete||!Array.isArray(report.sessions))continue;
   for(const session of report.sessions){
    if(!session||![1,3,5,2,4,6].includes(session.day)||!Array.isArray(session.exercises))continue;
    records[report.week+"|"+session.day]={...session,week:report.week,person:athlete};
   }
  }
  return records;
 }
 function formatLoad(load){
  const format=n=>n.toLocaleString("es-UY",{maximumFractionDigits:2});
  return format(load)+" lb · "+format(load*0.45359237)+" kg";
 }
 function render(root,history,athlete,today,blocked=false){
  if(!root)return;
  const items=build(history,athlete,today);
  if(blocked){root.textContent="Resuelve las diferencias de sincronización para consultar tu evolución.";return}
  if(!items.length){root.textContent="Cuando registres cargas en series realizadas, podrás comparar tus entrenamientos aquí.";return}
  const escape=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  root.innerHTML='<label>Ejercicio<select data-lift-history></select></label><div data-lift-chart aria-live="polite"></div>';
  const select=root.querySelector("[data-lift-history]");
  select.replaceChildren(...items.map((item,i)=>new Option(item.name+(items.filter(x=>x.name===item.name).length>1?" · Registro "+(i+1):""),String(i))));
  function repaint(){
   const item=items[Number(select.value)]||items[0];
   const points=item.points.slice(-12),max=Math.max(1,...points.map(p=>p.load));
   const formatDate=date=>new Date(date+"T12:00:00").toLocaleDateString("es-UY",{day:"numeric",month:"short",year:"2-digit"});
   root.querySelector("[data-lift-chart]").innerHTML=
    '<dl class="dash-stats"><div><dt>Última carga máxima</dt><dd>'+escape(formatLoad(item.latest))+'</dd></div><div><dt>Récord registrado</dt><dd>'+escape(formatLoad(item.peak))+'</dd></div><div><dt>Sesiones con carga</dt><dd>'+item.points.length+'</dd></div></dl>'+
    '<p class="dash-caption muted">'+(points.length>1?"Últimas "+points.length+" sesiones registradas.":"Un solo registro: aún no hay una tendencia.")+'</p><ol class="lift-chart" aria-label="Evolución de carga registrada">'+
    points.map(p=>'<li><div><span>'+escape(formatDate(p.date))+'</span><strong>'+escape(formatLoad(p.load))+'</strong></div><meter min="0" max="'+max+'" value="'+p.load+'" aria-label="Carga máxima '+escape(formatDate(p.date))+'"></meter></li>').join("")+
    '</ol><p class="muted dash-caption">Solo series marcadas como realizadas con carga mayor que cero. No implica una recomendación de aumentar el peso; compara la misma máquina y condiciones.</p>';
  }
  select.onchange=repaint;repaint();
 }
 return {positiveLoad,identity,build,fromReports,formatLoad,render};
})();
