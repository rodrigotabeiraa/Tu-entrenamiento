const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const root=path.resolve(__dirname,"..");
const ctx=vm.createContext({});
for(const name of ["live-workout","training-loads","training-attendance","progress-history"])vm.runInContext(fs.readFileSync(path.join(root,"assets",name+".js"),"utf8"),ctx);
const {live,progress}=vm.runInContext("({live:GymLive,progress:GymProgress})",ctx);
const clone=x=>JSON.parse(JSON.stringify(x));
test("live navigation skips finished and retired exercise records, wraps to pending previous exercises",()=>{
 const exercises=[{checks:[true,true]},{checks:[false],routineRetired:true},{checks:[true,false,false]},{checks:[true]}];
 const original=clone(exercises);
 assert.deepEqual(clone(live.nextPending(exercises,0)),{index:2,set:1});
 assert.deepEqual(clone(live.nextPending(exercises,3)),{index:2,set:1});
 assert.equal(live.activeSet(exercises[2],0),1);
 assert.equal(live.activeSet(exercises[2],2),2);
 assert.deepEqual(exercises,original);
});
test("extra series can be selected; finishing every active exercise yields no pending target",()=>{
 assert.equal(live.firstPending({isExtra:true,checks:[true,false]}),1);
 assert.equal(live.nextPending([{checks:[true]},{checks:[false],routineRetired:true}],0),null);
 assert.equal(live.activeSet(undefined,-1),-1);
});
test("preferences validate allowed timer durations",()=>{
 assert.deepEqual(clone(live.preferences({enabled:true,seconds:90})),{enabled:true,seconds:90});
 assert.deepEqual(clone(live.preferences({enabled:1,seconds:0})),{enabled:false,seconds:120});
});
test("rest countdown uses a deadline even after backgrounding, extending active and paused timers safely",()=>{
 let timer={running:true,deadline:160000,remaining:60000};
 assert.equal(live.secondsRemaining(timer,100001),60);
 assert.equal(live.secondsRemaining(timer,165000),0);
 const extend=live.extendRest(timer,30,130000);
 assert.equal(extend.deadline,190000);
 assert.equal(live.secondsRemaining(extend,130000),60);
 assert.equal(timer.deadline,160000);
 const paused=live.extendRest({running:false,remaining:10000},30,130000);
 assert.equal(paused.running,false);assert.equal(live.secondsRemaining(paused,200000),40);
 assert.equal(live.extendRest({running:false,remaining:0},30,10000).running,true);
 assert.equal(live.extendRest({running:true,deadline:999999},30,0).remaining,600000);
});
const exercise={id:"press",name:"Press",kind:"chest",sets:3,reps:12,checks:[true,false,true],
 logs:[{weights:["50"],reps:[12]},{weights:["500"]},{weights:["65"],reps:[12]}]};
const session=(week,date,day,exercises,person="test")=>({week,date,day,exercises,person});
test("progress uses only own checked sets, skips unknown and future sessions, keeps all-time peak",()=>{
 const data={
  a:session("2026-12-07","2026-12-07",1,[exercise]),
  b:session("2026-12-14","2026-12-14",1,[{...exercise,checks:[true,false,false],logs:[{weights:["70"]}]}]),
  c:session("2026-12-21","2026-12-21",1,[{...exercise,checks:[true,false,false],logs:[{weights:["60"]}]}]),
  d:session("2026-12-21","2026-12-21",1,[{...exercise,logs:[{weights:["999"]}]}],"other"),
  e:session("2027-01-04","2027-01-04",1,[{...exercise,logs:[{weights:["999"]}]}]),
  f:session("2026-12-28","2026-12-28",1,[{...exercise,checks:[true,false,false],logs:[{weights:[""],weightNoReference:[true]}]}])
 };
 const result=progress.build(data,"test","2026-12-29");
 assert.equal(result.length,1);
 assert.deepEqual(clone(result[0].points.map(p=>p.load)),[65,70,60]);
 assert.equal(result[0].peak,70);assert.equal(result[0].latest,60);
});
test("inherited known weights count only in completed sets, compound movements are separate",()=>{
 const e={...exercise,parts:[{label:"Pecho",kind:"chest"},{label:"Remo",kind:"row"}],
 checks:[false,true,false],logs:[{weights:["20","30"]},null,{weights:["1000","1000"]}]};
 const result=progress.build({a:session("2026-12-14","2026-12-14",1,[e])},"test","2026-12-29");
 assert.equal(result.length,2);assert.deepEqual(clone(result.map(x=>x.peak).sort((a,b)=>a-b)),[20,30]);
});
test("different movement IDs or kinds are not treated as comparable records",()=>{
 const data={a:session("2026-12-07","2026-12-07",1,[exercise,{...exercise,id:"other"},{...exercise,kind:"shoulder"}])};
 assert.equal(progress.build(data,"test","2026-12-29").length,3);
});
test("nonpositive, missing, invalid or infinite weights are excluded",()=>{
 for(const val of ["","0",null,undefined,"abc",Infinity,"-4",true,"1e5"])assert.equal(progress.positiveLoad(val),null);
 assert.equal(progress.positiveLoad("12,5"),12.5);
});
test("coach progress ignores imported reports and other athletes, and scopes reports by the selected athlete",()=>{
 const current=session("2026-12-21","2026-12-21",1,[exercise]);
 const records=progress.fromReports([{person:"test",week:current.week,sessions:[current]},
 {person:"other",week:current.week,sessions:[current]},
 {person:"test",week:"2026-12-14",imported:true,sessions:[current]}],"test");
 assert.equal(Object.keys(records).length,1);
 assert.equal(records["2026-12-21|1"].person,"test");
 assert.equal(progress.build(records,"test","2026-12-29")[0].peak,65);
});
test("release pages parse, expose live controls and use the same profile-scoped chart module",()=>{
 for(const file of ["index.html","Area-del-profe.html"]){
  const html=fs.readFileSync(path.join(root,file),"utf8");
  for(const m of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi))if(m[1].trim())assert.doesNotThrow(()=>new vm.Script(m[1]));
  assert.match(html,/assets\/progress-history\.js\?v=20261229-r21/);
 }
 const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
 assert.match(html,/id="liveToggle"/);assert.match(html,/id="restDuration"/);assert.match(html,/id="restExtend"/);
 assert.match(html,/function livePreferenceKey\(\)\{return "gym-live-preferences-v1:"\+authUser\?\.id\}/);
 assert.match(html,/if\(livePrefs\.enabled&&!liveShowAll&&e\.checks\[n\]\)focusLiveSeries\(\)/);
 const coach=fs.readFileSync(path.join(root,"Area-del-profe.html"),"utf8");
 assert.match(coach,/GymProgress\.fromReports\(reports,athlete\)/);
});
test("live controls navigate the actual page's handlers without changing session data",()=>{
 const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
 const source=html.slice(html.indexOf("let activeLog=0;"),html.indexOf("function weightValue(e,n,j)"));
 const nodes={};
 function node(key){return nodes[key]??={attributes:{},classList:{toggle(){}},setAttribute(k,v){this.attributes[k]=v},scrollIntoView(){this.scrolled=true}}}
 let preferences;
 const mock=vm.createContext({
  el:node, GymAlternatives:{linked:()=>null}, matchMedia:()=>({matches:true}), document:{querySelectorAll:()=>[node("#liveAll"),node("#liveDetailAll")]},
  session:{exercises:[{name:"A",checks:[true,true]},{name:"B",checks:[true,false]}]},
  index:0,part:0,authUser:{id:"test-account"},read:()=>({enabled:false,seconds:120}),
  save:(k,v)=>{preferences={k,value:clone(v)}},renderList(){},detail(){}
 });
 vm.runInContext(fs.readFileSync(path.join(root,"assets/live-workout.js"),"utf8"),mock);
 const before=clone(mock.session);
 vm.runInContext(source,mock);
 mock.loadLivePreferences();
 node("#liveToggle").onclick();
 assert.equal(preferences.k,"gym-live-preferences-v1:test-account");
 assert.equal(preferences.value.enabled,true);
 node("#liveNext").onclick();
 assert.equal(mock.index,1);
 assert.equal(vm.runInContext("activeLog",mock),1);
 node("#liveAll").onclick();
 assert.equal(node("#liveAll").attributes["aria-pressed"],"true");
 assert.deepEqual(mock.session,before);
 node("#restDuration").onchange({target:{value:"90"}});
 assert.equal(preferences.value.seconds,90);
});

test("shared strength chart plots real kg, change and all-time record with bounded points",()=>{
 const points=[{date:"2026-12-01",load:100},{date:"2026-12-08",load:120},{date:"2026-12-21",load:110}];
 const item={name:"Press",points,latest:110,peak:120};
 const html=progress.chartMarkup(item);
 assert.match(html,/Última carga máxima<\/span><strong>49,9 kg/);
 assert.match(html,/data-change="up">\+4,5 kg/);
 assert.match(html,/Récord registrado<\/span><strong>54,4 kg/);
 assert.match(html,/01\/12\/2026: 45,4 kg; 08\/12\/2026: 54,4 kg; 21\/12\/2026: 49,9 kg/);
 assert.equal([...html.matchAll(/<circle /g)].length,3);
 for(const [,x,y] of html.matchAll(/<circle cx="([^"]+)" cy="([^"]+)"/g)){
  assert.ok(Number(x)>=49&&Number(x)<=315);
  assert.ok(Number(y)>=13-1e-8&&Number(y)<=115+1e-8);
 }
 const limited=progress.chartMarkup(item,2);
 assert.match(limited,/data-change="down">−4,5 kg/);
 assert.equal([...limited.matchAll(/<circle /g)].length,2);
 assert.doesNotMatch(limited,/01\/12\/2026/);
 assert.deepEqual(item.points,points);
});

test("single-point, constant and empty strength histories never invent a trend",()=>{
 const point={date:"2026-12-01",load:100};
 const one=progress.chartMarkup({points:[point],peak:100});
 assert.match(one,/<circle /);
 assert.doesNotMatch(one,/polyline|polygon/);
 assert.match(one,/data-change="neutral">—/);
 assert.match(one,/aún no hay una tendencia/);
 const flat=progress.chartMarkup({points:[point,{...point,date:"2026-12-02"}],peak:100});
 assert.match(flat,/data-change="neutral">0 kg/);
 const ys=[...flat.matchAll(/<circle cx="[^"]+" cy="([^"]+)"/g)].map(x=>x[1]);assert.equal(ys[0],ys[1]);
 assert.doesNotMatch(flat,/NaN|Infinity/);
 assert.equal(progress.chartMarkup({points:[]}),"");
});

test("strength exercise selector repaints actual chart and details without writing records",()=>{
 const data={
  a:session("2026-12-07","2026-12-07",1,[exercise]),
  b:session("2026-12-14","2026-12-14",1,[{...exercise,logs:[{weights:[80]}],checks:[true,false,false]}]),
  c:session("2026-12-21","2026-12-21",1,[{...exercise,id:"row",name:"Remo",logs:[{weights:[40]}],checks:[true,false,false]}]),
  other:session("2026-12-28","2026-12-28",1,[{...exercise,id:"secret",name:"OtroAtleta"}],"other")
 };
 const before=clone(data),chart={innerHTML:""},select={replaceChildren(...options){this.options=options}};
 ctx.Option=function(text,value){this.text=text;this.value=value};
 const root={innerHTML:"",textContent:"",querySelector:s=>s==="[data-lift-history]"?select:chart};
 progress.render(root,data,"test","2026-12-29");
 assert.equal(select.options.length,2);
 assert.equal(select.options[Number(select.value)].text,"Press");
 assert.match(chart.innerHTML,/polyline/);
 assert.match(chart.innerHTML,/Ver registros \(2 de 2\)/);
 assert.match(chart.innerHTML,/80 lb/);
 select.value=String(select.options.findIndex(o=>o.text==="Remo"));
 select.onchange();
 assert.match(chart.innerHTML,/18,1 kg/);
 assert.doesNotMatch(chart.innerHTML,/polyline|80 lb|OtroAtleta/);
 assert.deepEqual(data,before);
 progress.render(root,data,"other","2026-12-29",true);
 assert.match(root.textContent,/sincronización/);
 progress.render(root,{},"test","2026-12-29");
 assert.match(root.innerHTML,/strength-chart-empty/);
});
