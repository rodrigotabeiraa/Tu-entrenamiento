const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const path=require("node:path");
const root=path.resolve(__dirname,"..");
const read=file=>fs.readFileSync(path.join(root,file),"utf8");
const ctx=vm.createContext({});
for(const file of ["assets/adaptive-coach.js","assets/session-sync.js","assets/routine-versions.js"])vm.runInContext(read(file),ctx);
const coach=vm.runInContext("GymAdaptive",ctx);
const clone=x=>JSON.parse(JSON.stringify(x));
const plan={id:"press",name:"Press",kind:"chest",sets:3,reps:"10-12",steps:[]};
const athlete="fixture-user",week="2026-12-28",day=1;
function exercise({load=30,reps=12,effort="comfortable",...changes}={}){
 const ex={...clone(plan),checks:[true,true,true],logs:[{weights:[load],reps:[reps]},{weights:[],reps:[reps]},{weights:[],reps:[reps]}],...changes};
 if(effort)ex.adaptiveFeedback=coach.confirm(ex,effort);
 return ex;
}
function history(...entries){
 return Object.fromEntries(entries.map(([w,ex,p=athlete,d=day],i)=>[String(i),{person:p,week:w,day:d,date:w,exercises:[ex]}]));
}
const assess=(records,ex=plan,blocked=false)=>coach.assess(ex,records,athlete,day,week,blocked);
const recent=(a=exercise(),b=exercise())=>history(["2026-12-21",a],["2026-12-14",b]);

test("two explicitly confirmed comparable comfortable workouts enable a review, never an automatic weight change",()=>{
 const records=recent(),before=clone(records),result=assess(records);
 assert.equal(result.status,"ready");
 assert.match(result.message,/Consulta al profe/);
 assert.doesNotMatch(result.message,/aumenta \d/);
 assert.equal(result.history[0].observation.minLoad,30);
 assert.deepEqual(clone(records),before);
 assert.deepEqual(plan,{id:"press",name:"Press",kind:"chest",sets:3,reps:"10-12",steps:[]});
});
test("one session or auto-filled repetitions never enable progression",()=>{
 assert.equal(assess(history(["2026-12-21",exercise()])).status,"maintain");
 assert.equal(assess(recent(exercise({effort:null}),exercise())).status,"collect");
 assert.equal(assess(recent(exercise(),exercise({effort:null}))).status,"maintain");
 assert.match(coach.feedbackMarkup(exercise({effort:null})),/Las reps sugeridas no cuentan como confirmadas/);
});
test("a failed minimum or limit effort requests a coach review",()=>{
 assert.equal(assess(recent(exercise({reps:8}),exercise())).status,"review");
 assert.equal(assess(recent(exercise({effort:"limit"}),exercise())).status,"review");
});
test("range requires all sets at its upper end for progression",()=>{
 assert.equal(assess(recent(exercise({reps:10}),exercise({reps:11}))).status,"maintain");
});
test("stable trend uses three confirmed workouts and never claims a physiological plateau",()=>{
 const records=history(...["2026-12-21","2026-12-14","2026-12-07"].map(w=>[w,exercise({effort:"challenging"})]));
 const result=assess(records);
 assert.equal(result.status,"stable");
 assert.match(result.message,/Mantener el peso también puede ser progreso/);
});
test("different loads and mixed-load series never produce a progression prompt",()=>{
 assert.equal(assess(recent(exercise({load:35}),exercise())).status,"maintain");
 const ex=exercise({logs:[{weights:[30],reps:[12]},{weights:[35],reps:[12]},{reps:[12]}]});
 assert.equal(coach.observation(ex).uniform,false);
 assert.equal(assess(recent(ex,ex)).status,"maintain");
});
test("incomplete recent work interrupts the progression chain",()=>{
 const records=history(["2026-12-21",exercise({checks:[true,true,false]})],["2026-12-14",exercise()],["2026-12-07",exercise()]);
 assert.equal(assess(records).status,"collect");
 assert.equal(assess(records).history[0].observation,null);
});
test("changed prescriptions interrupt the sequence and preserved targets cannot suggest progression",()=>{
 const old={...exercise({reps:15}),reps:15};old.adaptiveFeedback=coach.confirm(old,"comfortable");
 assert.equal(assess(recent(old,exercise())).status,"collect");
 assert.equal(assess(recent(),{...plan,routineTargetPreserved:true}).status,"collect");
});
test("old and widely separated sessions require recent comparable references",()=>{
 assert.equal(assess(history(["2026-11-23",exercise()],["2026-11-16",exercise()])).status,"collect");
 assert.equal(assess(history(["2026-12-21",exercise()],["2026-11-23",exercise()])).status,"maintain");
});
test("sessions from other athletes, other days, this week and future weeks do not count",()=>{
 const records=history(["2026-12-21",exercise(),"other"],["2026-12-14",exercise(),athlete,3],
 ["2026-12-28",exercise()],["2027-01-04",exercise()]);
 assert.equal(assess(records).history.length,0);
 assert.equal(assess(records).status,"collect");
});
test("replacement, retired and extra exercises cannot borrow previous progression",()=>{
 assert.equal(assess(recent(exercise({id:"other"}),exercise({id:"other"}))).status,"collect");
 assert.equal(assess(recent(exercise({kind:"row"}),exercise({kind:"row"}))).status,"collect");
 assert.equal(assess(recent(exercise({routineRetired:true}),exercise({isExtra:true}))).history.length,0);
 const legacy=exercise({id:undefined});
 assert.equal(assess(recent(legacy,legacy)).history[0].observation.effort,null);
});
test("same planned movement with ambiguous legacy duplicates is ignored",()=>{
 const legacy=exercise({id:undefined});
 const records=history(["2026-12-21",legacy]);
 records[0].exercises.push(clone(legacy));
 assert.equal(assess(records).history.length,0);
});
test("timed, compound, per-side, invalid and unloaded work cannot be assessed",()=>{
 for(const ex of [{...plan,reps:"30 seg"},{...plan,reps:"10 por lado"},{...plan,reps:"12 / 15"},
  {...plan,parts:[{label:"Press",kind:"chest"}]},{...plan,reps:"15-8"},{...plan,sets:0},{...plan,reps:{toString:null}}]){
  assert.equal(assess(recent(),ex).status,"unsupported");
 }
 for(const load of [0,-2,"",null,"not-a-number",Infinity]){
  assert.equal(coach.observation(exercise({load})),null);
 }
});
test("confirmation is bound to exact planned sets, weights and reps",()=>{
 const ex=exercise();
 assert.ok(coach.feedbackLabel(ex));
 for(const mutate of [
   x=>{x.logs[2].reps[0]=11},x=>{x.logs[1].weights=[35]},x=>{x.checks[1]=false},
   x=>{x.reps="10"},x=>{x.sets=2},x=>{x.name="Otra máquina"}
 ]){
   const edited=clone(ex);mutate(edited);
   assert.equal(coach.feedbackLabel(edited),null);
 }
 ex.checks.push(true);ex.logs.push({weights:[50],reps:[20]});
 assert.ok(coach.feedbackLabel(ex),"extra sets do not inflate the planned evidence");
});
test("invalid feedback from an imported report is harmless",()=>{
 const ex=exercise();
 ex.adaptiveFeedback.effort={toString:null};
 assert.equal(coach.feedbackLabel(ex),null);
 assert.equal(coach.confirm(ex,{toString:null}),null);
 assert.equal(coach.observation({...ex,logs:[{weights:"30",reps:[12]},{reps:[12]},{reps:[12]}]}),null);
});
test("known sync conflicts suppress progression suggestions",()=>{
 assert.equal(assess(recent(),plan,true).status,"collect");
 assert.match(assess(recent(),plan,true).message,/sincronización/);
});
test("feedback survives snapshot storage and a merged rep change invalidates old confirmation",()=>{
 const original=exercise({effort:null}),base={week,day,date:week,exercises:[original]};
 const local=clone(base),remote=clone(base);
 local.exercises[0].adaptiveFeedback=coach.confirm(local.exercises[0],"comfortable");
 remote.exercises[0].logs[2].reps[0]=11;
 assert.ok(coach.feedbackLabel(ctx.gymSessionSnapshot(local).exercises[0]));
 const merged=ctx.mergeGymSession(base,local,remote);
 assert.equal(merged.conflicts.length,0);
 assert.equal(coach.feedbackLabel(merged.value.exercises[0]),null);
 const prepared=ctx.gymPlannedExercise({...plan,adaptiveFeedback:local.exercises[0].adaptiveFeedback},2);
 assert.equal(prepared.adaptiveFeedback,undefined);
});
test("dashboard safely escapes untrusted exercise names and uses partial evidence",()=>{
 const node={innerHTML:""};
 coach.dashboard(node,{days:{1:[{...plan,name:"<img src=x onerror=alert(1)>"}]}},{},athlete,week,false);
 assert.match(node.innerHTML,/&lt;img/);
 assert.doesNotMatch(node.innerHTML,/<img src=x/);
 assert.match(node.innerHTML,/Recopilando datos/);
});
test("both production pages load the feature and confirm through existing persistence",()=>{
 const index=read("index.html"),teacher=read("Area-del-profe.html");
 for(const file of [index,teacher])assert.match(file,/assets\/adaptive-coach\.js\?v=/);
 assert.match(index,/GymAdaptive\.renderFeedback\(el\("#adaptiveFeedback"\),e,\(\)=>persist\(true\)\)/);
 assert.match(teacher,/GymAdaptive\.feedbackLabel\(e\)/);
});

test("feedback buttons save only explicitly selected confirmation and clear it through the same callback",()=>{
 const ex=exercise({effort:null});
 let writes=0,buttons=[],clear=null;
 const root={
  set innerHTML(html){
   this.markup=html;
   buttons=[...html.matchAll(/data-adaptive-effort="([^"]+)"/g)].map(match=>({dataset:{adaptiveEffort:match[1]},focus(){}}));
   clear=html.includes("data-adaptive-clear")?{focus(){}}:null;
  },
  querySelectorAll(selector){return selector==="[data-adaptive-effort]"?buttons:[]},
  querySelector(selector){return selector==="[data-adaptive-clear]"?clear:buttons.find(b=>selector.includes(b.dataset.adaptiveEffort))||buttons[0]}
 };
 coach.renderFeedback(root,ex,()=>writes++);
 assert.equal(writes,0);
 assert.equal(ex.adaptiveFeedback,undefined);
 buttons.find(b=>b.dataset.adaptiveEffort==="comfortable").onclick();
 assert.equal(writes,1);
 assert.equal(ex.adaptiveFeedback.effort,"comfortable");
 assert.match(root.markup,/data-adaptive-effort="comfortable" aria-pressed="true"/);
 clear.onclick();
 assert.equal(writes,2);
 assert.equal(ex.adaptiveFeedback,undefined);
 assert.doesNotMatch(root.markup,/data-adaptive-clear/);
});

test("MOTI Coach analyzes confirmed current-week records immediately, without changing workout-time advice",()=>{
 const current=exercise(),older=exercise(),records=history([week,current],["2026-12-21",older]);
 const before=clone(records),routine={days:{1:[plan]}};
 const model=coach.coachOverview(routine,records,athlete,week,"2026-12-29");
 assert.equal(model.entries[0].result.status,"ready");
 assert.equal(model.now.confirmed,1);assert.equal(model.now.confirmable,1);
 assert.equal(model.now.met,1);assert.equal(model.now.series,3);
 assert.equal(model.prior.series,3);
 assert.match(model.title,/Posible progresión/);
 assert.equal(assess(records).status,"maintain","workout remains based on preceding weeks");
 assert.deepEqual(clone(records),before);
 const view={innerHTML:""};
 coach.dashboard(view,routine,records,athlete,week,false,model);
 assert.match(view.innerHTML,/Recomendaciones por ejercicio/);
 assert.match(view.innerHTML,/Posible progresión/);
 assert.match(view.innerHTML,/TIP DEL DÍA/);
 assert.match(view.innerHTML,/mediante reglas/);
 assert.match(view.innerHTML,/Mi profe/);
});

test("MOTI Coach suppresses unconfirmed, future, other-athlete and conflicting progression evidence",()=>{
 const pending=exercise({effort:null});pending.effortFeedback={effort:"comfortable"};
 const other=exercise({effort:"limit"});
 const data=history([week,pending],["2026-12-21",exercise()],["2027-01-04",exercise()],
  [week,other,"somebody"],[week,exercise(),athlete,3]);
 data["4"].date="2026-12-30";
 const model=coach.coachOverview({days:{1:[plan]}},data,athlete,week,"2026-12-29");
 assert.equal(model.entries[0].result.status,"collect");
 assert.equal(model.now.series,3);assert.equal(model.now.confirmed,0);
 assert.equal(model.now.confirmable,1);
 assert.match(model.title,/confirmaciones/);
 const blocked=coach.coachOverview({days:{1:[plan]}},data,athlete,week,"2026-12-29",true);
 assert.equal(blocked.entries.length,0);assert.equal(blocked.now,undefined);
 assert.doesNotMatch(coach.overviewMarkup(blocked),/moti-coach-metrics/);
 assert.match(coach.overviewMarkup(blocked),/sincronización/i);
});

test("MOTI Coach keeps unloaded exercise separate and reports a confirmed limit without automatic load changes",()=>{
 const unloaded=exercise({load:0,effort:null});
 const data=history([week,unloaded]);
 const model=coach.coachOverview({days:{1:[plan]}},data,athlete,week,"2026-12-29");
 assert.equal(model.now.complete,1);assert.equal(model.now.confirmable,0);
 assert.match(model.message,/sin inventar peso/);
 const danger=coach.coachOverview({days:{1:[plan]}},history([week,exercise({effort:"limit"})]),athlete,week,"2026-12-29");
 assert.equal(danger.entries[0].result.status,"review");
 assert.equal(danger.now.limit,1);
 assert.match(danger.message,/no aumentes la carga automáticamente/);
});

test("daily tips are distinct for three weeks, stable within a day and don't pretend to be coach messages",()=>{
 const tips=Array.from({length:21},(_,i)=>coach.dailyTip(new Date(Date.UTC(2026,11,1+i)).toISOString().slice(0,10)));
 assert.equal(new Set(tips.map(t=>t.title)).size,21);
 assert.deepEqual(clone(coach.dailyTip("2026-12-01")),clone(tips[0]));
 assert.match(coach.coachHeading(),/Asistente inteligente · Análisis automático/);
 assert.match(coach.coachHeading(),/<svg/);
});

test("weekly focus prioritizes actual subjective limits even for partial non-load exercises, without borrowing other records",()=>{
 const partial={...exercise({effort:null,checks:[true,false,false]}),name:"<img src=x>",reps:"30 seg",effortFeedback:{effort:"limit"}};
 const missing=exercise({effort:null});
 const unlogged={...exercise({effort:null,checks:[false,false,false]}),effortFeedback:{effort:"limit"}};
 const retired={...partial,routineRetired:true};
 const current=history([week,missing],[week,exercise({effort:"limit"}),"other"],[week,exercise({effort:"limit"}),athlete,3]);
 current[0].exercises.push(partial,unlogged,retired);
 current[2].date="2026-12-31";
 const snapshot=clone(current),routine={days:{1:[plan],3:[plan]}};
 const model=coach.coachOverview(routine,current,athlete,week,"2026-12-29");
 const focus=coach.weeklyFocus(model,{plannedSlots:2,completedSlots:1,slots:[{planned:1},{planned:1}]});
 assert.equal(model.now.activeExercises,2);
 assert.equal(model.now.effortRecorded,1);
 assert.equal(model.now.effortLimit,1);
 assert.equal(model.now.confirmed,0);
 assert.equal(model.now.confirmable,1);
 assert.deepEqual(clone(focus.actions.map(a=>a.key)),["limit","confirm","effort"]);
 assert.match(focus.actions[0].evidence,/1 registro de ejercicio/);
 assert.match(focus.actions[0].evidence,/<img src=x>/);
 const rendered=coach.focusMarkup(focus);
 assert.match(rendered,/&lt;img src=x&gt;/);
 assert.doesNotMatch(rendered,/<img src=x>/);
 assert.deepEqual(clone(current),snapshot);
});

test("weekly focus uses existing planned sessions and completed records rather than dates, attendance or extra volume",()=>{
 const model=coach.coachOverview({days:{1:[plan]}},history([week,exercise()]),athlete,week,"2026-12-29");
 const overview={plannedSlots:3,completedSlots:1,slots:[{planned:1},{planned:1},{planned:1}],weekAttendance:20,actualSeries:999};
 const focus=coach.weeklyFocus(model,overview);
 assert.deepEqual(clone(focus.goals[0]),{label:"Sesiones previstas",done:1,total:3,description:"Sesiones con todas las series previstas registradas. El objetivo lo define tu profe."});
 assert.equal(focus.goals[1].done,1);assert.equal(focus.goals[1].total,1);
 assert.equal(focus.actions[0].key,"routine");
 assert.match(coach.focusMarkup(focus,true),/1 \/ 3/);
 assert.doesNotMatch(coach.focusMarkup(focus,true),/Sensaciones registradas/);
 assert.match(coach.focusMarkup(focus),/Sensaciones registradas/);
 assert.doesNotMatch(coach.focusMarkup(focus),/999|20 \/ 3/);
});

test("weekly focus distinguishes completed plans, unplanned slots and no plan without pressuring extra exercise",()=>{
 const model=coach.coachOverview({days:{1:[plan]}},history([week,exercise()]),athlete,week,"2026-12-29");
 const completed=coach.weeklyFocus(model,{plannedSlots:1,completedSlots:1,slots:[{planned:1}]});
 assert.equal(completed.actions[0].key,"complete");assert.match(completed.actions[0].action,/No necesitás sumar sesiones/);
 const incomplete=coach.weeklyFocus(model,{plannedSlots:3,completedSlots:1,slots:[{planned:1},{planned:0},{planned:0}]});
 assert.equal(incomplete.actions[0].key,"planning");assert.match(incomplete.actions[0].evidence,/1 de 3/);
 const noPlan=coach.weeklyFocus(model,{plannedSlots:0,completedSlots:0,slots:[]});
 assert.equal(noPlan.actions[0].key,"no-plan");assert.ok(!noPlan.goals.some(g=>g.label==="Sesiones previstas"));
 const noRecords=coach.coachOverview({},[],athlete,week,"2026-12-29");
 const empty=coach.weeklyFocus(noRecords,{plannedSlots:0,completedSlots:0,slots:[]});
 assert.equal(empty.goals.length,0);assert.doesNotMatch(coach.focusMarkup(empty),/<meter/);
});

test("progression is reviewable only without unresolved review or current limit signals; blocked history hides focus",()=>{
 const model=coach.coachOverview({days:{1:[plan]}},history([week,exercise()],["2026-12-21",exercise()]),athlete,week,"2026-12-29");
 const overview={plannedSlots:1,completedSlots:1,slots:[{planned:1}]};
 assert.equal(coach.weeklyFocus(model,overview).actions[0].key,"progress");
 assert.match(coach.weeklyFocus(model,overview).actions[0].action,/no autoriza ni aplica/);
 const review=clone(model);review.entries.push({name:"Remo",result:{status:"review"}});
 assert.equal(coach.weeklyFocus(review,overview).actions[0].key,"review");
 assert.ok(!coach.weeklyFocus(review,overview).actions.some(a=>a.key==="progress"));
 const limit=clone(model);limit.now.effortLimit=1;limit.now.effortLimitNames=["Remo"];
 assert.equal(coach.weeklyFocus(limit,overview).actions[0].key,"limit");
 assert.ok(!coach.weeklyFocus(limit,overview).actions.some(a=>a.key==="progress"));
 assert.equal(coach.weeklyFocus({...model,blocked:true},overview),null);
 assert.equal(coach.weeklyFocus(model,{...overview,blocked:true}),null);
 assert.doesNotMatch(coach.overviewMarkup({...model,blocked:true,focus:coach.weeklyFocus(model,overview)}),/Tu enfoque semanal/);
});

test("weekly focus home and detailed recommendations share one model with compact and full views",()=>{
 const routine={days:{1:[plan]}},records=history([week,exercise()]);
 const model=coach.coachOverview(routine,records,athlete,week,"2026-12-29");
 model.focus=coach.weeklyFocus(model,{plannedSlots:2,completedSlots:1,slots:[{planned:1},{planned:1}]});
 const card=coach.overviewMarkup(model,true),view={innerHTML:""};
 coach.dashboard(view,routine,records,athlete,week,false,model);
 assert.match(card,/Tu enfoque semanal/);
 assert.match(card,/Seguí tu planificación/);
 assert.match(view.innerHTML,/Tu enfoque semanal/);
 assert.match(view.innerHTML,/Seguí tu planificación/);
 assert.match(view.innerHTML,/Confirmaciones de carga y reps/);
 assert.match(view.innerHTML,/Recomendaciones por ejercicio/);
 assert.match(card,/TIP DEL DÍA/);
 assert.match(view.innerHTML,/mediante reglas/);
 assert.match(read("assets/athlete-dashboard.js"),/homeInsights\.coach\.focus=GymAdaptive\.weeklyFocus\(homeInsights\.coach,overview\)/);
});
