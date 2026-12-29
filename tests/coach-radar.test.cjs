const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const path=require("node:path");
const root=path.resolve(__dirname,"..");
const read=f=>fs.readFileSync(path.join(root,f),"utf8");
const ctx=vm.createContext({});
for(const f of ["assets/adaptive-coach.js","assets/coach-radar.js"])vm.runInContext(read(f),ctx);
const radar=vm.runInContext("CoachRadar",ctx),adaptive=vm.runInContext("GymAdaptive",ctx);
const plan={id:"press",name:"Prensa",kind:"legpress",sets:3,reps:12,steps:[]};
const plans={a:{name:"Athlete A",days:{1:[plan],3:[{...plan,id:"pull",name:"Remo"}],5:[]}},b:{name:"Athlete B",days:{1:[plan],3:[],5:[]}}};
const week="2026-12-28",today="2026-12-29";
const athletes=[{key:"a",name:"Athlete A",active:true},{key:"b",name:"Athlete B",active:true}];
const finished=(effort="comfortable")=>{
 const ex={...plan,checks:[true,true,true],logs:[{weights:["40"],reps:[12]},{reps:[12]},{reps:[12]}]};
 ex.adaptiveFeedback=adaptive.confirm(ex,effort);return ex;
};
const report=(person,w,day,ex,{date=w,imported=false}={})=>({person,week:w,imported,sessions:[{day,date,exercises:[ex]}]});
const run=(reports,unpublished=new Set(),list=athletes)=>radar.summarize({athletes:list,plans,reports,week,today,unpublished});
test("completed current-week and prior-week confirmed same-load sessions generate an individual review proposal",()=>{
 const r=run([report("a",week,1,finished()),report("a","2026-12-21",1,finished())]);
 const a=r.find(x=>x.key==="a"),b=r.find(x=>x.key==="b");
 assert.equal(a.proposals.length,1);assert.equal(a.status,"ready");assert.equal(a.done,3);assert.equal(a.trained,1);
 assert.equal(b.proposals.length,0);assert.equal(b.status,"collect");
});
test("an existing but unmarked Wednesday session is a factual observation, not a completed workout",()=>{
 const r=run([report("a",week,3,{...plans.a.days[3][0],checks:[false,false,false]}, {date:today})])[0];
 assert.equal(r.status,"review");assert.equal(r.done,0);assert.equal(r.trained,0);
 assert.match(r.attention[0].text,/sin series marcadas/);
});
test("subjective limit effort is visible to the coach but cannot create a progression proposal",()=>{
 const ex={...plan,checks:[false,false,false],effortFeedback:{effort:"limit"}};
 const r=run([report("a",week,1,ex)])[0];
 assert.ok(r.attention.some(a=>a.kind==="effort"&&a.text.includes("Solo sensación")));
 assert.equal(r.proposals.length,0);
});
test("imported, future, inactive and unpublished data do not drive adaptive recommendations",()=>{
 const rows=[report("a","2026-12-21",1,finished(),{imported:true}),report("a",week,1,finished(),{date:"2026-12-31"}),report("b",week,1,finished()),report("b","2026-12-21",1,finished())];
 const r=run(rows,new Set(["b"]),athletes);
 assert.equal(r.find(x=>x.key==="a").trained,0);
 assert.equal(r.find(x=>x.key==="b").proposals.length,0);
 assert.equal(r.find(x=>x.key==="b").draft,true);
 assert.equal(run(rows,new Set(),[{...athletes[0],active:false},athletes[1]]).length,1);
});
test("reports are never modified and the UI escapes athlete and exercise labels",()=>{
 const entries=[report("a",week,1,{...plan,name:"<img src=x onerror=alert(1)>",checks:[true,true,true],effortFeedback:{effort:"limit"}})];
 const before=JSON.stringify(entries);
 const r=radar.summarize({athletes:[{key:"a",name:"<b>athlete</b>"}],plans,reports:entries,week,today});
 const root={innerHTML:"",querySelectorAll:()=>[]};
 radar.render(root,r,{openReport(){},openPlan(){}});
 assert.equal(JSON.stringify(entries),before);
 assert.match(root.innerHTML,/&lt;b&gt;athlete/);assert.doesNotMatch(root.innerHTML,/<img src/);
});
test("radar is integrated in coach overview with read-only review actions",()=>{
 const html=read("Area-del-profe.html");assert.match(html,/assets\/coach-radar.js/);assert.match(html,/Radar de atletas/);
 assert.match(html,/CoachRadar.summarize/);assert.match(html,/openPlan:a=>/);
 assert.doesNotMatch(read("assets/coach-radar.js"),/gym_publish_routine|fetch\(|\.upsert\(/);
});
