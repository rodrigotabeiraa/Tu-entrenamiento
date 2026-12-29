// Conservative, read-only trends derived from confirmed comparable sessions.
const GymCoachTrends=(()=>{
 const DAYS=[1,3,5,2,4,6],labels={1:"Sesión 1",3:"Sesión 2",5:"Sesión 3",2:"Sesión 4",4:"Sesión 5",6:"Sesión 6"};
 function summarize(plan,reports,athlete,today,beforeWeek){
  const raw=GymProgress.fromReports(reports,athlete);
  const records=Object.fromEntries(Object.entries(raw).filter(([,s])=>{const d=recordedTrainingDate(s);return d&&d<=today}));
  const items=[];
  for(const day of DAYS)for(const exercise of plan?.days?.[day]||[]){
   const samples=GymAdaptive.history(exercise,records,athlete,day,beforeWeek).slice(0,3);
   if(samples.length!==3||!samples.every(s=>s.observation?.effort&&s.observation.uniform&&s.observation.series.length))continue;
   const first=samples[2],latest=samples[0],middle=samples[1],date=s=>Date.parse(s.week+"T00:00:00Z");
   if(date(latest)-date(first)>42*86400000||Date.parse(beforeWeek+"T00:00:00Z")-date(latest)>21*86400000)continue;
   const values=[first,middle,latest].map(s=>({load:s.observation.minLoad,reps:s.observation.series.reduce((n,v)=>n+v[1],0),effort:s.observation.effort,week:s.week}));
   const [a,b,c]=values,stable=a.load===b.load&&b.load===c.load,flat=stable&&a.reps===b.reps&&b.reps===c.reps;
   const sameReps=a.reps===b.reps&&b.reps===c.reps;
   const status=flat?"flat":stable?"reps":sameReps?"load":"mixed";
   const message=flat?"Sin cambios en carga ni repeticiones en tres registros; no implica estancamiento fisiológico.":stable?"Carga estable; cambiaron las repeticiones totales.":sameReps?"Cambió la carga con las mismas repeticiones totales.":"Variaron las cargas y repeticiones; no se puede comparar una mejora neta.";
   items.push({name:exercise.name,day,status,message,values,review:flat&&values.some(s=>s.effort!=="comfortable")});
  }
  return items.sort((a,b)=>Number(b.review)-Number(a.review)||DAYS.indexOf(a.day)-DAYS.indexOf(b.day)||a.name.localeCompare(b.name,"es"));
 }
 function render(root,items,blocked=false){
  root.replaceChildren();
  const add=(tag,t,parent=root,cls)=>{const el=document.createElement(tag);el.textContent=t;if(cls)el.className=cls;parent.append(el);return el};
  if(blocked){add("p","Publica o resuelve el borrador de la rutina antes de analizar tendencias.",root,"muted");return}
  if(!items.length){add("p","Se necesitan tres sesiones recientes y comparables con carga, repeticiones y exigencia confirmadas. No se incluyen informes importados.",root,"muted");return}
  for(const item of items){
   const card=add("article","",root,"workspace-entry");add("strong",labels[item.day]+" · "+item.name,card);
   if(item.review)add("span","Para conversar con el atleta",card,"workspace-state workspace-pending");
   add("p",item.message,card,"muted");
   for(const s of item.values)add("p",s.week+" · "+GymProgress.formatLoad(s.load)+" · "+s.reps+" reps totales",card,"workspace-trend-point");
  }
 }
 return {summarize,render};
})();
