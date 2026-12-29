const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.resolve(__dirname,".."),ctx=vm.createContext({TextEncoder,URLSearchParams,crypto:require("node:crypto").webcrypto});
for(const id of ["routine-versions","exercise-catalog","training-attendance","report-validation","session-sync","session-recovery","training-loads","progress-history","training-insights","adaptive-coach","athlete-home","coach-workspace","weekly-report"])vm.runInContext(fs.readFileSync(path.join(root,"assets",id+".js"),"utf8"),ctx);
const {create,resize,count,slots,valid,normalize,home,recovery,reportValid,progress,insights,workspace,weekly}=vm.runInContext("({create:gymCreateRoutine,resize:gymResizeRoutine,count:gymRoutineCount,slots:gymRoutineSlots,valid:isGymRoutinePlan,normalize:normalizeGymRoutine,home:GymAthleteHome,recovery:GymRecovery,reportValid:isGymReport,progress:GymProgress,insights:GymInsights,workspace:GymCoachWorkspace,weekly:GymWeekly})",ctx);
const clone=x=>JSON.parse(JSON.stringify(x)),ids=[1,3,5,2,4,6],week="2026-12-28",today="2027-01-02";
const lift=id=>({id:"lift"+id,name:"Press "+id,kind:"chest",sets:1,reps:12,steps:["Controlar"],checks:[true],logs:[{weights:[100],reps:[12]}]});
const session=id=>({person:"athlete",week,day:id,date:today,exercises:[lift(id)]});
test("legacy three-session routine remains unchanged, with identical slot IDs and no explicit count added",()=>{
 const plan={name:"Atleta anterior",days:{1:[lift(1)],3:[lift(3)],5:[lift(5)]}};
 assert.equal(valid(plan),true);assert.equal(count(plan),3);assert.deepEqual(clone(slots(plan)),[1,3,5]);
 assert.deepEqual(clone(normalize(plan)),plan);
});
test("new creation supports every count 1 to 6 and uses distinct stable slots",()=>{
 for(let n=1;n<=6;n++){
  const plan=create("Atleta nuevo",n);assert.equal(valid(plan),true);assert.equal(count(plan),n);assert.deepEqual(clone(slots(plan)),ids.slice(0,n));
  const model=home.build(plan,{},"athlete",week,today,1);
  assert.equal(model.slots.length,n);assert.equal(model.plannedSlots,n);assert.equal(model.weekComplete,false);
 }
 assert.throws(()=>create("No válido",0));assert.throws(()=>create("No válido",7));
});
test("expansion never changes original prescriptions or IDs; reducing refuses to discard exercises",()=>{
 const legacy={name:"Atleta anterior",days:{1:[lift(1)],3:[lift(3)],5:[lift(5)]}},newPlan=resize(legacy,6);
 assert.deepEqual(clone(newPlan.days[1]),legacy.days[1]);assert.deepEqual(clone(newPlan.days[3]),legacy.days[3]);assert.deepEqual(clone(newPlan.days[5]),legacy.days[5]);
 assert.deepEqual(clone(legacy),legacy);assert.throws(()=>resize(legacy,2),/reorganiza/);
 newPlan.days[2].push(lift(2));assert.throws(()=>resize(newPlan,3),/sesión 4/);
 const bad=create("Atleta",1);bad.days[2].push(lift(2));assert.equal(valid(bad),false);
});
test("after original three completed, session 4 (stored slot 2) is selected, then session 5 and 6",()=>{
 const plan=create("Atleta",6);for(const id of ids)plan.days[id]=[lift(id)];
 const records={};for(const id of ids.slice(0,3))records[id]=session(id);
 for(const id of ids.slice(3)){
  const overview=home.build(plan,records,"athlete",week,today,1);
  assert.equal(overview.target.day,id);assert.equal(overview.weekComplete,false);
  records[id]=session(id);
 }
 const done=home.build(plan,records,"athlete",week,today,1);
 assert.equal(done.completedSlots,6);assert.equal(done.weekComplete,true);
 assert.deepEqual(clone(done.slots.map(s=>s.ordinal)),[1,2,3,4,5,6]);
});
test("reduced routine still exposes current-week historical slots and all six sessions report and restore",()=>{
 const plan=create("Atleta",1);plan.days[1]=[lift(1)];
 const sessions=ids.map(session),records=Object.fromEntries(sessions.map(s=>[s.day,s]));
 const model=home.build(plan,records,"athlete",week,today,1);
 assert.equal(model.completedSlots,1);assert.equal(model.slots.length,6);
 const report={type:"gym-report-v3",person:"athlete",name:"Atleta",week,sessions};
 assert.equal(reportValid(report),true);
 assert.equal(recovery.reportSnapshots(report,"athlete").length,6);
 assert.equal(weekly.aggregate(sessions).series,6);
 assert.equal(insights.records(records,"athlete",today).length,6);
 assert.equal(progress.build(records,"athlete",today).length,6);
 assert.equal(reportValid({...report,sessions:[...sessions,sessions[0]]}),false);
 assert.equal(reportValid({...report,sessions:[{...session(2),date:null}]}),false);
});
test("six-session templates retain count, exercises and separate identity from logged data",()=>{
 const plan=create("Atleta",6);for(const id of ids)plan.days[id]=[lift(id)];
 const days=workspace.templateDays(plan);assert.equal(days[6].length,1);assert.equal(days[6][0].checks,undefined);
 let tick=0;const loaded=workspace.applyTemplate({title:"6 sesiones",session_count:6,days},create("Otro atleta",1),()=>"new-"+(++tick));
 assert.equal(count(loaded),6);assert.equal(valid(loaded),true);assert.equal(loaded.days[6].length,1);
 const fields=workspace.requestFields(session(6),1,lift(6),{name:"Alternativa",kind:"row"},2,12);
 assert.equal(fields.training_day,6);
});
test("coach creation and edit have explicit selectors and new account publication only",()=>{
 const html=fs.readFileSync(path.join(root,"Area-del-profe.html"),"utf8");
 assert.match(html,/id="newUserSessions"/);assert.match(html,/<option value="6">6 sesiones/);
 assert.match(html,/plans\[key\]=gymCreateRoutine\(result.user.display_name,count\)/);
 assert.match(html,/published=await saveCloudPlan\(key,plans\[key\]\)/);
 assert.match(html,/id="planSessionCount"/);assert.match(html,/plans\[key\]=gymResizeRoutine\(plan,count\)/);
});
