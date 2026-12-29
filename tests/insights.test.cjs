const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const root=path.resolve(__dirname,"..");
const ctx=vm.createContext({});
for(const name of ["exercise-catalog","training-attendance","training-loads","progress-history","training-insights","muscle-map"])vm.runInContext(fs.readFileSync(path.join(root,"assets",name+".js"),"utf8"),ctx);
const {insight,map}=vm.runInContext("({insight:GymInsights,map:GymMuscleMap})",ctx);
const clone=value=>JSON.parse(JSON.stringify(value));
const ex=(kind,name,checks=[true,false,true],extra={})=>({kind,name,id:name,sets:3,reps:12,checks,...extra});
const session=(week,date,day,exercises,person="test")=>({week,date,day,exercises,person});
const today="2026-12-29";
test("date windows handle Monday, the end of the year and invalid calendar values",()=>{
 assert.equal(insight.weekStart("2027-01-01"),"2026-12-28");
 assert.equal(insight.weekStart("2026-12-28"),"2026-12-28");
 assert.equal(insight.dateMs("2026-02-30"),null);
 assert.deepEqual(clone(map.range(today,"previous")),{start:"2026-12-21",end:"2026-12-27"});
 assert.deepEqual(clone(map.range(today,"four")),{start:"2026-12-07",end:today});
});
test("history scopes by profile, excludes future and invalid dates and deduplicates training slots",()=>{
 const a=session("2026-12-28",today,3,[ex("legpress","Prensa")]);
 const data={a,duplicate:clone(a),other:{...a,person:"other"},future:session("2027-01-04","2027-01-04",1,[ex("chest","Futuro")]),invalid:{...a,week:null},invalidDate:{...a,date:"2026-11-31"},legacy:session("2026-12-21",undefined,3,[ex("chest","Press")])};
 const result=insight.records(data,"test",today);
 assert.equal(result.length,2);assert.deepEqual(clone(result.map(s=>s.date)),["2026-12-23",today]);
 assert.equal(insight.records(data,"",today).length,0);
});
test("map counts actually checked sets including extras and preserved history, not unchecked planned sets",()=>{
 const a=session("2026-12-28",today,3,[
  ex("legpress","Prensa",[true,false,true]),ex("legcurl","Posteriores",[true,true,false]),
  ex("chest","Press antiguo",[true,false,false],{routineRetired:true}),
  ex("abdominalMachine","Abdominal",[true],{isExtra:true}),ex("unknown","Sin clasificar",[true]),
  ex("fly","Sin hacer",[false,false,false]),ex("row","No booleana",[1,"true",false])
 ]);
 const original=clone(a),data=insight.muscleTotals(insight.records({a},"test",today),"2026-12-28",today);
 assert.equal(data.total,7);assert.equal(data.groups["Cuádriceps"].count,2);
 assert.equal(data.groups.Isquiotibiales.count,2);assert.equal(data.groups.Pecho.count,1);
 assert.equal(data.groups.Abdominales.count,1);assert.equal(data.groups.Otros.count,1);
 assert.equal(data.groups.Espalda.count,0);assert.equal(data.trained,4);
 assert.deepEqual(a,original);
});
test("combined movements count one set per distinct group, not twice for left and right",()=>{
 const a=session("2026-12-28",today,3,[
  ex("row","Combinado",[true,true,false],{parts:[{kind:"row",label:"Remo"},{kind:"curl",label:"Curl"}]}),
  ex("torsoRotationMachine","Ambos lados",[true,false,false],{parts:[{kind:"torsoRotationMachine"},{kind:"torsoRotationMachine"}]})
 ]);
 const data=insight.muscleTotals([a],null,today);
 assert.equal(data.total,3);assert.equal(data.groups.Espalda.count,2);assert.equal(data.groups["Bíceps"].count,2);assert.equal(data.groups.Oblicuos.count,1);
});
test("map date filter separates weeks and uses calendar training dates",()=>{
 const a=session("2026-12-21","2026-12-27",5,[ex("chest","Press")]);
 const b=session("2026-12-28",today,3,[ex("legpress","Prensa")]);
 const records=insight.records({a,b},"test",today);
 const current=map.range(today,"week"),prior=map.range(today,"previous");
 assert.equal(insight.muscleTotals(records,current.start,current.end).groups.Pecho.count,0);
 assert.equal(insight.muscleTotals(records,prior.start,prior.end).groups.Pecho.count,2);
});
test("the drawn regions cover every classified catalog group, and colors describe counts only",()=>{
 const groups=new Set([...map.front,...map.back].map(region=>region.group));
 assert.deepEqual([...groups].sort(),clone(insight.GROUPS.filter(g=>g!=="Otros").sort()));
 assert.deepEqual([0,1,3,4,7,8,99].map(map.level),[0,1,1,2,2,3,3]);
});
test("weekly challenge counts only planned days with a real planned set; extra-only and retired sets do not qualify",()=>{
 const plan={days:{1:[ex("chest","Press")],3:[ex("legpress","Prensa")],5:[ex("row","Remo")]}};
 const data={
 a:session("2026-12-28","2026-12-28",1,[ex("chest","Press",[true,false,false])]),
 b:session("2026-12-28",today,3,[ex("legpress","Prensa",[false,false,false]),ex("row","Extra",[true],{isExtra:true})]),
 c:session("2026-12-28",today,5,[ex("row","Retirado",[true,false,false],{routineRetired:true})])
 };
 const result=insight.personal(data,"test",today,plan);
 assert.deepEqual(clone(result.planned),[1,3,5]);assert.deepEqual(clone(result.doneDays),[1]);
 assert.equal(result.days,2);assert.equal(result.weeks,1);assert.equal(result.consecutive,1);
});
test("milestones count distinct actual dates and activity weeks, not hardcoded attendance or other athletes",()=>{
 const data={
 a:session("2026-12-07","2026-12-07",1,[ex("chest","Press")],"roy"),
 b:session("2026-12-14","2026-12-14",1,[ex("chest","Press")],"roy"),
 c:session("2026-12-21","2026-12-21",1,[ex("chest","Press")],"roy"),
 d:session("2026-12-21","2026-12-21",3,[ex("chest","Press")],"roy"),
 e:session("2026-12-28","2026-12-28",1,[ex("chest","Press",[false,false,false])],"roy"),
 f:session("2026-12-28",today,3,[ex("chest","Press")],"other")
 };
 const result=insight.personal(data,"roy",today,{days:{}});
 assert.equal(result.days,3);assert.equal(result.weeks,3);assert.equal(result.consecutive,3);
 assert.equal(result.milestones.slice(0,6).filter(m=>m.unlocked).length,2);
 assert.equal(insight.personal({},"roy",today,{}).days,0);
});
test("new personal best requires an actual earlier comparable recorded load and a strict improvement",()=>{
 const lift=(load,id="same",checks=[true,false,false])=>ex("chest","Press",checks,{id,logs:[{weights:[String(load)]},{weights:["999"]}]});
 const data={
 a:session("2026-12-21","2026-12-21",1,[lift(35),lift(40,"tie")]),
 b:session("2026-12-28","2026-12-28",1,[lift(45),lift(40,"tie"),lift(100,"new exercise"),lift(100,"not checked",[false,false,false])]),
 c:session("2026-12-21","2026-12-21",1,[lift(900)],"other")
 };
 const result=insight.personal(data,"test",today,{});
 assert.deepEqual(clone(result.improvements),[{name:"Press",previous:35,latest:45}]);
 const node={};insight.render(node,data,"test",today,{},true);
 assert.match(node.textContent,/sincronización/);
 assert.equal(node.innerHTML,undefined);
});
test("personal milestones escape exercise titles; integration uses a distinct tab and cache versions",()=>{
 const e=ex("chest","<img src=x onerror=alert(1)>",[true],{logs:[{weights:["10"]}]});
 const a=session("2026-12-21","2026-12-21",1,[e]),b=session("2026-12-28","2026-12-28",1,[{...e,logs:[{weights:["20"]}]}]);
 const node={};insight.render(node,{a,b},"test",today,{});
 assert.match(node.innerHTML,/&lt;img/);assert.doesNotMatch(node.innerHTML,/<img/);
 const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
 const dash=fs.readFileSync(path.join(root,"assets/athlete-dashboard.js"),"utf8");
 assert.match(html,/assets\/muscle-map\.js\?v=20261229-insights/);
 assert.match(dash,/data-profile-panel="insights"/);
 assert.match(dash,/GymMuscleMap\.render\(find\("\[data-muscle-map\]"\),history,athlete,today,historyBlocked\)/);
 assert.match(dash,/GymInsights\.render\(find\("\[data-personal-insights\]"\),history,athlete,today,plan,historyBlocked\)/);
 assert.ok(html.includes(JSON.parse(fs.readFileSync(path.join(root,"app-version.json"),"utf8")).release));
});
test("the map's actual text controls update selections and periods even without canvas support",()=>{
 function node(tag="div"){
  return {tag,children:[],attributes:{},dataset:{},hidden:false,textContent:"",value:"",
   append(...items){this.children.push(...items)},replaceChildren(...items){this.children=[...items]},
   setAttribute(key,value){this.attributes[key]=value},getContext(){return null}
  };
 }
 const controls=Object.fromEntries(["[data-map-period]","[data-map-summary]","[data-map-groups]","[data-map-detail]","[data-muscle-front]","[data-muscle-back]"].map(key=>[key,node()]));
 controls["[data-map-period]"].value="week";
 const panel={querySelector:key=>controls[key]};
 const ui=vm.createContext({document:{createElement:node}});
 for(const name of ["exercise-catalog","training-attendance","training-loads","progress-history","training-insights","muscle-map"])vm.runInContext(fs.readFileSync(path.join(root,"assets",name+".js"),"utf8"),ui);
 const a=session("2026-12-21","2026-12-21",1,[ex("chest","Press")]);
 const b=session("2026-12-28",today,3,[ex("legpress","Prensa",[true,true,true])]);
 const data={a,b},before=clone(data);
 vm.runInContext("GymMuscleMap",ui).render(panel,data,"test",today);
 const groups=controls["[data-map-groups]"],detail=controls["[data-map-detail]"];
 assert.match(detail.children[0].textContent,/Cuádriceps · 3/);
 const chest=groups.children.find(x=>x.textContent.startsWith("Pecho"));
 chest.onclick();
 assert.equal(chest.attributes["aria-pressed"],"true");assert.match(detail.children[0].textContent,/Pecho · 0/);
 controls["[data-map-period]"].value="previous";controls["[data-map-period]"].onchange();
 assert.match(detail.children[0].textContent,/Pecho · 2/);
 assert.equal(detail.children[1].children[0].children[0].textContent,"Press");
 assert.deepEqual(data,before);
});
