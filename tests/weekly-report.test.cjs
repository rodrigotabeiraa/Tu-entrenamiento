const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.resolve(__dirname,".."),ctx=vm.createContext({atob});
for(const name of ["exercise-catalog","training-attendance","routine-versions","training-loads","progress-history","adaptive-coach","training-insights","weekly-report","exercise-alternatives"])vm.runInContext(fs.readFileSync(path.join(root,"assets",name+".js"),"utf8"),ctx);
const {weekly,insights}=vm.runInContext("({weekly:GymWeekly,insights:GymInsights})",ctx);
const day=(week,date,exercises,person="roy",day=1)=>({week,date,exercises,person,day});
const exercise=(kind,name,checks,logs,extra={})=>({id:name,kind,name,sets:checks.length,reps:12,checks,logs,...extra});
const kg=0.45359237;
test("weekly report multiplies only checked movement loads by valid recorded reps and converts lb to kg",()=>{
 const a=exercise("chest","Press",[true,true,false,true],[{weights:["100"],reps:["10"]},{weights:[""],reps:[5]},{weights:["999"],reps:[999]},{weights:[""],weightNoReference:[true],reps:[8]}],{sets:3});
 const b=exercise("row","Combo",[true],[{weights:[50,20],reps:[10,12]}],{parts:[{kind:"row",label:"Remo"},{kind:"curl",label:"Curl"}]});
 const s=day("2026-12-28","2026-12-28",[a,b]);
 const old=JSON.stringify(s),r=weekly.aggregate([s]);
 assert.equal(r.sessions,1);assert.equal(r.series,4);assert.equal(r.extra,1);assert.equal(r.reps,45);assert.equal(r.parts,5);assert.equal(r.loaded,4);
 assert.ok(Math.abs(r.kg-(1500+500+240)*kg)<1e-8);
 assert.equal(r.groups.find(g=>g.name==="Pecho").loaded,2);
 assert.equal(r.groups.find(g=>g.name==="Espalda").series,1);
 assert.equal(r.groups.find(g=>g.name==="Bíceps").series,1);
 assert.equal(JSON.stringify(s),old);
});
test("missing reps and weights don't produce fabricated volume; explicit zero and compound parts retain coverage",()=>{
 const a=exercise("chest","Press",[true,true,true],[{weights:[0],reps:[12]},{weights:[100],reps:[""]},{weights:[100],reps:["-2"]}]);
 const r=weekly.aggregate([day("2026-12-28","2026-12-28",[a])]);
 assert.equal(r.loaded,1);assert.equal(r.kg,0);assert.equal(r.reps,12);assert.equal(r.peak,null);assert.equal(weekly.equivalent(0),null);
 assert.match(weekly.narrative(r),/no hay volumen externo positivo/);
 assert.match(weekly.render(r,null,"2026-12-28"),/1 de 3 registros/);
 assert.equal(weekly.numeric("0"),0);assert.equal(weekly.numeric("1,25"),1.25);assert.equal(weekly.numeric("abc"),null);
});
test("previous-week comparison respects athlete, elapsed period, duplicates and conflicts",()=>{
 const e=exercise("chest","Press",[true],[{weights:[100],reps:[10]}]);
 const a=day("2026-12-21","2026-12-21",[e]);
 const b=day("2026-12-21","2026-12-23",[e],"roy",3);
 const history={a,b,duplicate:a,other:{...a,person:"vale"},c:day("2026-12-28","2026-12-28",[e])};
 const p=weekly.compare(history,"roy","2026-12-28","2026-12-29");
 assert.equal(p.stats.sessions,1);assert.equal(p.end,"2026-12-22");assert.equal(p.partial,true);
 assert.equal(weekly.compare(history,"roy","2026-12-28","2026-12-29",true),null);
 assert.equal(weekly.compare(history,"roy","2027-01-04","2026-12-29"),null);
 assert.match(weekly.comparison(weekly.aggregate([history.c]),p),/mismo tramo/);
});
test("equivalences are illustrative and render no unescaped dynamic exercise names",()=>{
 assert.match(weekly.equivalent(2500),/2,5 veces la masa de un auto de 1.000 kg/);
 assert.match(weekly.equivalent(5000),/una vez la masa de un elefante/);
 const a=exercise("chest","<img src=x onerror=alert(1)>",[true],[{weights:[100],reps:[100]}]);
 const r=weekly.aggregate([day("2026-12-28","2026-12-28",[a])]);
 const html=weekly.render(r,null,"2026-12-28");
 assert.match(html,/&lt;img/);assert.doesNotMatch(html,/<img/);
 assert.match(html,/No representa una carga levantada de una vez/);
 assert.match(html,/Pecho/);
});
test("32 unique achievements reward distinct dates and real logs and filter categories",()=>{
 const e=exercise("chest","Press",[true],[{weights:[100],reps:[12]}],{effortFeedback:{effort:"comfortable"}});
 const a=day("2026-12-21","2026-12-21",[e]);
 const result=insights.personal({a,b:{...a,day:3},other:{...a,person:"vale"}},"roy","2026-12-29",{});
 const byId=id=>result.milestones.find(x=>x.id===id);
 assert.equal(result.milestones.length,32);assert.equal(new Set(result.milestones.map(x=>x.id)).size,32);
 assert.equal(byId("day1").value,1);assert.equal(byId("load1").unlocked,true);assert.equal(byId("effort1").unlocked,true);
 assert.equal(byId("trio1").unlocked,false);assert.equal(byId("record1").unlocked,false);
 const controls={"[data-achievement-filter]":{}, "[data-achievement-collection]":{}};
 const node={querySelector:key=>controls[key]};
 insights.render(node,{a},"roy","2026-12-29",{});
 assert.match(node.innerHTML,/32 desbloqueados/);
 controls["[data-achievement-filter]"].value="earned";
 controls["[data-achievement-filter]"].onchange();
 assert.match(controls["[data-achievement-collection]"].innerHTML,/Primer pulso/);
 assert.doesNotMatch(controls["[data-achievement-collection]"].innerHTML,/Centurión/);
});
test("athlete and coach use the same analytical PDF text, keeping original detail and backup structure",()=>{
 const a=exercise("chest","Press",[true],[{weights:[100],reps:[12]}]);
 for(const file of ["index.html","Area-del-profe.html"]){
  const html=fs.readFileSync(path.join(root,file),"utf8");
  assert.match(html,/assets\/weekly-report\.js\?v=20261229-r20/);
  const pdfSource=html.slice(html.indexOf("function weeklyPDFBytes(report)"),html.indexOf("function exportWeeklyPDF(report)"));
  vm.runInContext(pdfSource,ctx);
  vm.runInContext('var brandLogo=""',ctx);
  const data={name:"Usuario de prueba",week:"2026-12-28",sessions:[day("2026-12-28","2026-12-28",[a])]};
  const bytes=vm.runInContext("weeklyPDFBytes",ctx)(data);
  const pdf=Buffer.from(bytes).toString("latin1");
  assert.match(pdf,/%PDF-1.4/);
  assert.ok(pdf.includes(Buffer.from("RADAR DE LA SEMANA","latin1").toString("hex")));
  assert.ok(pdf.includes(Buffer.from("DEPORTE EN CIFRAS","latin1").toString("hex")));
  assert.ok(pdf.includes(Buffer.from("TIPS DE ENTRENAMIENTO","latin1").toString("hex")));
  assert.ok(pdf.includes(Buffer.from("Karlos Nasar","latin1").toString("hex")));
  assert.ok(pdf.includes(Buffer.from("DETALLE DE ENTRENAMIENTOS","latin1").toString("hex")));
 }
 const athlete=fs.readFileSync(path.join(root,"index.html"),"utf8");
 assert.match(athlete,/type:"gym-report-v3",person:p,name:publishedPlans\[p\].name,week:w,sessions/);
 assert.match(athlete,/GymWeekly.render\(analytics,previous,w\)/);
});

test("sports calendar rotates by UTC week, preserves historical edition and never reuses exhausted facts",()=>{
 const ids=new Set(),tipTitles=new Set(),texts=new Set();
 for(let i=0;i<40;i++){
  const week=insights.shift("2026-12-14",i*7);
  const first=weekly.editorial(week),again=weekly.editorial(week);
  assert.equal(first.facts.length,2);assert.deepEqual(first,again);
  for(const f of first.facts){
   assert.ok(!ids.has(f.id),f.id);ids.add(f.id);
   assert.ok(!texts.has(f.text));texts.add(f.text);
   assert.match(f.sourceUrl,/^https:\/\//);assert.ok(f.sourceName);
   assert.ok(f.category&&f.value&&f.text);
  }
  assert.ok(!tipTitles.has(first.tip[0]));tipTitles.add(first.tip[0]);
 }
 assert.equal(ids.size,80);assert.equal(tipTitles.size,40);
 assert.equal(weekly.editorial(insights.shift("2026-12-14",280)).facts.length,0);
 assert.equal(weekly.editorial("2026-12-13").facts.length,0);
 assert.equal(weekly.editorial("not-a-week").facts.length,0);
 assert.equal(weekly.editorial("2027-01-02").facts.length,0);
});
test("sports data uses identical facts in web and PDF, compares only recorded volume against a single lift and never duplicates the generic mass examples",()=>{
 const a=weekly.aggregate([day("2026-12-28","2026-12-28",[exercise("chest","Press",[true],[{weights:[100],reps:[10]}])])]);
 const w="2026-12-28",content=weekly.sportContent(a,w),html=weekly.render(a,null,w);
 const sections=weekly.pdfSections(a,null,w);
 assert.equal(content.facts[0].id,"nasar");assert.equal(content.facts[1].id,"mbappe-shot");
 assert.match(content.facts[0].comparison,/Solo es una equivalencia numérica/);
 assert.equal(content.facts[1].comparison,"");
 assert.match(html,/Karlos Nasar/);assert.match(html,/Kylian Mbappé/);
 assert.match(html,/Tips de entrenamiento/);assert.match(html,/rel="noopener noreferrer"/);
 assert.doesNotMatch(html,/masa de un auto|masa de una botella|masa de un elefante/);
 assert.ok(sections.find(s=>s[0]==="DEPORTE EN CIFRAS").join(" ").includes(content.facts[0].text));
 assert.ok(sections.find(s=>s[0]==="TIPS DE ENTRENAMIENTO").join(" ").includes(content.tips[0][0]));
 const blank=weekly.sportContent(weekly.aggregate([]),w);
 assert.equal(blank.facts[0].comparison,"");assert.equal(blank.tips[1][0],"Empieza con tu rutina");
 const old=weekly.sportContent(a,"2025-01-06");
 assert.equal(old.facts.length,0);assert.equal(old.tips.length,1);
});
test("actual summary view reacts to a different week, shares the date with PDF and keeps JSON backup unchanged",()=>{
 const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
 const src=html.slice(html.indexOf("function renderSummary(p,w)"),html.indexOf("// Check releases in the background"));
 const id="synthetic",week="2026-12-28",next="2027-01-04",e=exercise("chest","Press de prueba",[true],[{weights:[100],reps:[12]}]);
 const records={};records[[id,week,1].join(":")]=day(week,week,[e],id);
 const elements={},calls=[];
 Object.assign(ctx,{
  records,days:[1,3,5,2,4,6],recordKey:(p,w,d)=>[p,w,d].join(":"),syncContext:null,
  dateKey:()=>"2026-12-29",publishedPlans:{[id]:{name:"Atleta sintético"}},
  h:s=>String(s),labels:{1:"Sesión 1"},stats:()=>({done:1,expected:1,extra:0}),logSummary:()=>"",
  el:id=>elements[id]??(elements[id]={}),goHome:()=>{},monday:s=>s,dateFrom:s=>s,
  exportWeeklyPDF:report=>calls.push(["pdf",report]),download:(name,report)=>calls.push(["json",report])
 });
 vm.runInContext(src,ctx);
 const render=vm.runInContext("renderSummary",ctx);
 render(id,week);
 assert.match(elements["#summary"].innerHTML,/Karlos Nasar/);
 assert.match(elements["#summary"].innerHTML,/Kylian Mbappé/);
 assert.match(elements["#summary"].innerHTML,/Tu semana en movimiento/);
 elements["#exportReport"].onclick();elements["#exportData"].onclick();
 assert.equal(calls[0][1].week,week);assert.equal(calls[0][1].sessions.length,1);
 assert.equal(calls[1][1].type,"gym-report-v3");
 assert.equal(calls[1][1].person,id);
 assert.deepEqual(Object.keys(calls[1][1]).sort(),["name","person","sessions","type","week"]);
 elements["#week"].onchange({target:{value:next}});
 assert.match(elements["#summary"].innerHTML,/Olivia Reeves/);
 assert.doesNotMatch(elements["#summary"].innerHTML,/Karlos Nasar/);
 assert.match(elements["#summary"].innerHTML,/id="exportReport" disabled/);
 elements["#week"].onchange({target:{value:week}});
 assert.match(elements["#summary"].innerHTML,/Karlos Nasar/);
 assert.match(elements["#summary"].innerHTML,/weekly-fact-comparison/);
});
