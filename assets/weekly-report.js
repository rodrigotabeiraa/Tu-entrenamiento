// Read-only analytics for the selected weekly report. Volume is load × logged
// repetitions, not a single lift, energy expenditure or a strength estimate.
const GymWeekly=(()=>{
 const KG=0.45359237;
 const fmt=(n,d=1)=>n.toLocaleString("es-UY",{maximumFractionDigits:d});
 const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 function numeric(value,integer=false){
  if(typeof value!=="number"&&typeof value!=="string")return null;
  if(typeof value==="string"&&!/^\s*\d+(?:[.,]\d+)?\s*$/.test(value))return null;
  const n=Number(String(value).replace(",","."));
  return Number.isFinite(n)&&n>=0&&(!integer||Number.isSafeInteger(n))?n:null;
 }
 const reference=[
  [1,"una botella de agua de 1 kg"],[5,"una mancuerna de 5 kg"],[20,"una bolsa de 20 kg"],
  [25,"un perro de 25 kg"],[150,"una moto de 150 kg"],[500,"un caballo de 500 kg"],
  [1000,"un auto de 1.000 kg"],[5000,"un elefante de 5.000 kg"]
 ];
 function equivalent(kg){
  if(!Number.isFinite(kg)||kg<=0)return null;
  const [mass,label]=reference.filter(([m])=>kg>=m).at(-1)||reference[0];
  const ratio=kg/mass;
  return (ratio<0.0001?"menos de 0,0001 veces":fmt(ratio,ratio<0.01?4:2)==="1"?"una vez":fmt(ratio,ratio<0.01?4:2)+" veces")+" la masa de "+label;
 }
 function aggregate(sessions){
  const out={sessions:0,series:0,expected:0,extra:0,plannedDone:0,reps:0,parts:0,repsKnown:0,loaded:0,kg:0,groups:[],days:[],peak:null};
  const groups=new Map();
  for(const s of sessions||[]){
   if(!(s.exercises||[]).some(e=>(e.checks||[]).some(v=>v===true)))continue;
   const day={day:s.day,date:s.date||null,series:0,reps:0,kg:0,loaded:0};
   for(const e of s.exercises||[]){
    out.expected+=gymExpectedSeries(e);
    const parts=e.parts?.length?e.parts:[e];
    (e.checks||[]).forEach((checked,i)=>{
     if(checked!==true)return;
     day.series++;out.series++;
     if(e.isExtra||i>=e.sets)out.extra++;
     else out.plannedDone++;
     for(let j=0;j<parts.length;j++){
      const part=parts[j]||{};
      const group=Object.hasOwn(exerciseMuscles,part.kind)?exerciseMuscles[part.kind]:"Otros";
      const g=groups.get(group)||{name:group,series:0,parts:0,reps:0,repsKnown:0,loaded:0,kg:0};
      if(!parts.slice(0,j).some(p=>(Object.hasOwn(exerciseMuscles,p?.kind)?exerciseMuscles[p.kind]:"Otros")===group))g.series++;
      g.parts++;out.parts++;
      const reps=numeric(e.logs?.[i]?.reps?.[j],true);
      const lb=numeric(GymLoads.value(e,i,j));
      if(reps!==null){g.reps+=reps;g.repsKnown++;out.reps+=reps;out.repsKnown++;day.reps+=reps}
      if(lb!==null&&reps!==null&&Number.isFinite(lb*reps*KG)){
       const kg=lb*reps*KG;
       g.loaded++;out.loaded++;day.loaded++;g.kg+=kg;out.kg+=kg;day.kg+=kg;
       if(lb>0&&reps>0&&(!out.peak||lb>out.peak.lb))out.peak={name:String(e.name||"Ejercicio")+(parts.length>1&&part.label?" · "+part.label:""),lb};
      }
      groups.set(group,g);
     }
    });
   }
   if(day.series){out.sessions++;out.days.push(day)}
  }
  out.groups=[...groups.values()].sort((a,b)=>b.kg-a.kg||b.series-a.series||a.name.localeCompare(b.name,"es"));
  return out;
 }
 function compare(history,p,w,today,blocked=false){
  const start=GymInsights.shift(w,-7),end=GymInsights.shift(w,6);
  if(!start||!end||w>today||blocked)return null;
  const days=Math.min(6,Math.floor((GymInsights.dateMs(today)-GymInsights.dateMs(w))/86400000));
  const cutoff=GymInsights.shift(start,days);
  const sessions=GymInsights.records(history,p,today).filter(s=>s.week===start&&s.date<=cutoff&&s.exercises.some(e=>GymInsights.countChecks(e)));
  return sessions.length?{start,end:cutoff,stats:aggregate(sessions),partial:days<6}:null;
 }
 function date(value){return typeof value==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(value)?value.split("-").reverse().join("/"):""}
 const delta=(a,b,d=0)=>{const n=a-b;return (n>0?"+":n<0?"-":"")+fmt(Math.abs(n),d)};
 function narrative(a){
  if(!a.series)return "Todavía no hay series realizadas en esta semana. Tu historia se construye a partir de los registros que vayas guardando.";
  let text="Esta semana registraste "+a.sessions+" "+(a.sessions===1?"sesión":"sesiones")+" y "+fmt(a.series,0)+" series"+(a.repsKnown?", con "+fmt(a.reps,0)+" repeticiones registradas":"")+".";
  if(a.kg>0){
   text+=" Sumaste "+fmt(a.kg)+" kg de volumen registrado. ¡Equivale aproximadamente a "+equivalent(a.kg)+"!";
   const top=a.groups.find(g=>g.kg>0&&g.name!=="Otros");
   if(top)text+=" "+top.name+" fue el grupo con mayor volumen conocido ("+fmt(top.kg)+" kg).";
   const busy=a.days.reduce((best,d)=>!best||d.series>best.series?d:best,null);
   if(a.sessions>1&&busy)text+=" Tu sesión con más series fue "+(date(busy.date)?"la del "+date(busy.date):({1:"la sesión 1",3:"la sesión 2",5:"la sesión 3",2:"la sesión 4",4:"la sesión 5",6:"la sesión 6"}[busy.day]||"una sesión registrada"))+", con "+busy.series+" series.";
  }else text+=" Aún no hay volumen externo positivo calculable con las cargas y repeticiones disponibles.";
  return text;
 }
 const disclaimer="Volumen estimado = carga registrada × repeticiones registradas (lb convertidas a kg). No representa una carga levantada de una vez. Las equivalencias usan masas de ejemplo, no pesos típicos de animales ni metas de entrenamiento. Las repeticiones pueden incluir las previstas al marcar una serie; en ejercicios combinados se cuenta cada parte registrada.";
 const coverage=a=>a.loaded+" de "+a.parts+" registros de movimiento con carga y repeticiones válidas.";
 function comparison(a,previous){
  if(!previous)return "Sin una semana anterior comparable disponible.";
  const b=previous.stats;
  return "Frente al "+date(previous.start)+"–"+date(previous.end)+(previous.partial?" (mismo tramo de la semana)":"")+": "+delta(a.series,b.series)+" series"+(a.repsKnown&&b.repsKnown?", "+delta(a.reps,b.reps)+" repeticiones registradas":"")+(a.loaded&&b.loaded?", "+delta(a.kg,b.kg,1)+" kg de volumen registrado":"")+". "+(a.loaded!==a.parts||b.loaded!==b.parts?"Cobertura de datos variable; no indica una mejora de fuerza.":"La diferencia describe registros, no una recomendación de aumentar carga.");
 }
 function pdfSections(a,previous){
  return [
   ["RADAR DE LA SEMANA",narrative(a),coverage(a)],
   ["ESTADÍSTICAS",fmt(a.reps,0)+" repeticiones registradas · "+(a.loaded?fmt(a.kg)+" kg acumulados":"Volumen sin datos")+" · "+a.groups.filter(g=>g.name!=="Otros").length+" grupos registrados.",a.peak?"Mayor carga individual registrada: "+a.peak.name+" · "+fmt(a.peak.lb*KG,2)+" kg.":"Sin carga individual positiva registrada.",comparison(a,previous)],
   ["VOLUMEN POR GRUPO",...a.groups.map(g=>g.name+": "+g.series+" series · "+(g.repsKnown?fmt(g.reps,0)+" reps · ":"")+(g.loaded?fmt(g.kg)+" kg acumulados":"sin volumen registrado")+(g.kg>0?" · "+equivalent(g.kg):""))],
   ["ACTIVIDAD POR SESIÓN",...a.days.map(d=>(date(d.date)||({1:"Sesión 1",3:"Sesión 2",5:"Sesión 3",2:"Sesión 4",4:"Sesión 5",6:"Sesión 6"}[d.day]||"Sesión"))+": "+d.series+" series · "+(d.loaded?fmt(d.kg)+" kg registrados":"sin volumen registrado"))],
   ["CÓMO LEER EL INFORME",disclaimer]
  ].filter(s=>s.length>1);
 }
 function render(a,previous,w){
  const end=GymInsights.shift(w,6);
  const cards=[["Sesiones",a.sessions],["Series realizadas",fmt(a.series,0)],["Repeticiones registradas",a.repsKnown?fmt(a.reps,0):"—"],["Volumen registrado",a.loaded?fmt(a.kg)+" kg":"—"],["Grupos musculares",a.groups.filter(g=>g.name!=="Otros").length],["Series extra",a.extra]];
  return '<section class="weekly-hero"><div class="weekly-topline"><span class="weekly-signal">● Informe de actividad</span><span>'+esc(date(w))+' – '+esc(date(end))+'</span></div><h3>Tu semana en movimiento</h3><p>'+esc(narrative(a))+'</p>'+(a.kg>0?'<div class="weekly-mass"><span>VOLUMEN ACUMULADO</span><strong>'+esc(fmt(a.kg))+' <small>kg</small></strong><p>'+esc(equivalent(a.kg))+'</p></div>':'')+'</section>'+
   '<div class="weekly-grid">'+cards.map(([name,value])=>'<div class="weekly-stat"><span>'+esc(name)+'</span><strong>'+esc(value)+'</strong></div>').join("")+'</div>'+
   '<section class="weekly-card"><h3>Radar de resultados</h3><p>'+esc(comparison(a,previous))+'</p><p>'+esc(coverage(a))+' '+(a.expected?esc(a.plannedDone+" de "+a.expected+" series previstas de las sesiones registradas."):"")+'</p>'+(a.peak?'<div class="weekly-peak"><span>Mayor carga individual registrada</span><strong>'+esc(a.peak.name)+'</strong><b>'+esc(fmt(a.peak.lb*KG,2))+' kg</b></div>':'')+'</section>'+
   (a.groups.length?'<section class="weekly-card"><h3>Volumen por grupo muscular</h3><p class="muted">Volumen acumulado conocido, no una medición de fuerza.</p><div class="weekly-groups">'+a.groups.map(g=>'<div class="weekly-group"><div><strong>'+esc(g.name)+'</strong><b>'+esc(g.loaded?fmt(g.kg)+" kg":"Sin dato")+'</b></div><meter min="0" max="'+Math.max(1,a.groups[0].kg)+'" value="'+g.kg+'" aria-label="Volumen registrado de '+esc(g.name)+'"></meter><p>'+g.series+' series'+(g.repsKnown?' · '+esc(fmt(g.reps,0))+' reps':'')+(g.loaded<g.parts?' · '+g.loaded+'/'+g.parts+' con carga y reps':'')+'</p>'+(g.kg>0?'<span class="weekly-equivalence">≈ '+esc(equivalent(g.kg))+'</span>':'')+'</div>').join("")+'</div></section>':'')+
   (a.days.length?'<section class="weekly-card"><h3>Tu actividad, sesión a sesión</h3><div class="weekly-days">'+a.days.map(d=>'<div><strong>'+esc({1:"Sesión 1",3:"Sesión 2",5:"Sesión 3",2:"Sesión 4",4:"Sesión 5",6:"Sesión 6"}[d.day]||"Sesión")+'</strong><small>'+esc(date(d.date))+'</small><b>'+d.series+' series</b><span>'+esc(d.loaded?fmt(d.kg)+" kg":"Sin dato de volumen")+'</span></div>').join("")+'</div></section>':'')+
   '<p class="weekly-method">'+esc(disclaimer)+'</p>';
 }
 return {aggregate,compare,equivalent,narrative,coverage,comparison,pdfSections,render,numeric};
})();
