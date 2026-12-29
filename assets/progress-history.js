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
 // Share the same chronological chart between Inicio, Progreso and the coach.
 // The x-axis represents successive sessions, not equally spaced calendar days.
 const escape=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const toKg=n=>n*0.45359237;
 const number=n=>Math.abs(n)>=1e5?n.toExponential(1):n.toLocaleString("es-UY",{maximumFractionDigits:1});
 const kg=n=>number(n)+" kg";
 const shortDate=date=>date.slice(5).split("-").reverse().join("/");
 const fullDate=date=>date.split("-").reverse().join("/");
 function chartMarkup(item,limit=12){
  if(!item?.points?.length)return "";
  const points=item.points.slice(-limit),loads=points.map(p=>toKg(p.load));
  const first=loads[0],last=loads.at(-1),low=Math.min(...loads),high=Math.max(...loads);
  const count=points.length,delta=last-first;
  // A modest minimum vertical range makes small/flat changes legible without
  // presenting tiny differences as dramatic improvement.
  const rawStep=Math.max(1,(high-low)/3,high*.04);
  const magnitude=10**Math.floor(Math.log10(rawStep));
  const step=([1,2,5,10].find(n=>n*magnitude>=rawStep)||10)*magnitude;
  const min=Math.max(0,Math.floor(low/step)*step);
  const max=Math.max(min+3*step,Math.ceil(high/step)*step);
  const left=49,right=315,top=13,bottom=115;
  const y=n=>bottom-((n-min)/(max-min))*(bottom-top);
  const coords=loads.map((n,i)=>[count===1?(left+right)/2:left+i*(right-left)/(count-1),y(n)]);
  const marks=Array.from({length:Math.round((max-min)/step)+1},(_,i)=>min+i*step);
  const grid=marks.map(n=>'<text x="42" y="'+(y(n)+3.5)+'" text-anchor="end" class="home-chart-axis">'+escape(number(n))+'</text><path d="M'+left+' '+y(n)+' H'+right+'" class="home-chart-grid"/>').join("");
  const line=coords.map(c=>c.join(",")).join(" ");
  const description=points.map((p,i)=>fullDate(p.date)+": "+kg(loads[i])).join("; ");
  const ticks=count===1?[0]:count<5?[0,count-1]:[0,Math.floor((count-1)/2),count-1];
  const dates=ticks.map((i,j)=>'<text class="strength-chart-date" x="'+coords[i][0]+'" y="135" text-anchor="'+(count===1?"middle":j===0?"start":j===ticks.length-1?"end":"middle")+'">'+escape(shortDate(points[i].date))+'</text>').join("");
  const variation=count<2?"—":delta===0?"0 kg":Math.abs(delta)<.05?(delta>0?"Subió ":"Bajó ")+"<0,05 kg":(delta>0?"+":"−")+kg(Math.abs(delta));
  const peak=toKg(item.peak??Math.max(...item.points.map(p=>p.load)));
  return '<div class="strength-chart-card"><div class="strength-chart-kpis"><div><span>Última carga máxima</span><strong>'+escape(kg(last))+'</strong></div><div><span>Variación en el gráfico</span><strong data-change="'+(count<2||delta===0?"neutral":delta>0?"up":"down")+'">'+escape(variation)+'</strong></div></div>'+
   '<svg class="home-chart strength-chart" viewBox="0 0 328 145" role="img" aria-label="'+escape("Cargas máximas registradas en kg: "+description)+'">'+grid+
   (count>1?'<polygon points="'+left+','+bottom+' '+line+' '+right+','+bottom+'" class="home-chart-area"/><polyline points="'+line+'" class="home-chart-line"/>':"")+
   coords.map(([x,y],i)=>'<circle cx="'+x+'" cy="'+y+'" r="'+(i===count-1?4.5:3.2)+'" class="home-chart-dot"><title>'+escape(fullDate(points[i].date)+" · "+kg(loads[i]))+'</title></circle>').join("")+dates+'</svg>'+
   '<div class="strength-chart-legend"><span><i aria-hidden="true"></i>Carga máxima por sesión (kg)</span><span>'+count+' '+(count===1?"sesión":"sesiones")+'</span></div>'+
   '<div class="strength-chart-record"><span>Récord registrado</span><strong>'+escape(kg(peak))+'</strong></div>'+
   '<p class="home-chart-caption">'+(count===1?"Una sesión registrada; aún no hay una tendencia.":"Cada punto es una sesión. Variación entre la primera y la última del gráfico.")+'</p></div>';
 }
 function render(root,history,athlete,today,blocked=false){
  if(!root)return;
  if(blocked){root.textContent="Resuelve las diferencias de sincronización para consultar tu evolución.";return}
  const items=build(history,athlete,today);
  if(!items.length){root.innerHTML='<p class="strength-chart-empty">Cuando registres cargas en series realizadas, podrás comparar tus entrenamientos aquí.</p>';return}
  root.innerHTML='<label>Ejercicio<select data-lift-history></select></label><div data-lift-chart aria-live="polite"></div>';
  const select=root.querySelector("[data-lift-history]");
  select.replaceChildren(...items.map((item,i)=>new Option(item.name+(items.filter(x=>x.name===item.name).length>1?" · Registro "+(i+1):""),String(i))));
  // Open the same exercise as the home preview when a comparison exists.
  select.value=String(Math.max(0,items.findIndex(item=>new Set(item.points.map(p=>p.date)).size>1)));
  function repaint(){
   const item=items[Number(select.value)]||items[0];
   const points=item.points.slice(-12);
   root.querySelector("[data-lift-chart]").innerHTML=
    chartMarkup(item,12)+
    '<details class="strength-records"><summary>Ver registros ('+points.length+' de '+item.points.length+')</summary><ol class="lift-chart" aria-label="Cargas registradas">'+
    points.map(p=>'<li><div><span>'+escape(fullDate(p.date))+'</span><strong>'+escape(formatLoad(p.load))+'</strong></div></li>').join("")+
    '</ol></details><p class="muted dash-caption">Solo series realizadas con carga mayor que cero. Compara el mismo ejercicio y condiciones; no estima la fuerza máxima ni recomienda aumentar el peso.</p>';
  }
  select.onchange=repaint;repaint();
 }
 return {positiveLoad,identity,build,fromReports,formatLoad,chartMarkup,render};
})();
