const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const path=require("node:path");
const root=path.resolve(__dirname,"..");
const read=file=>fs.readFileSync(path.join(root,file),"utf8");
const ctx=vm.createContext({});
vm.runInContext(read("assets/routine-versions.js"),ctx);
vm.runInContext(read("assets/session-sync.js"),ctx);
const {normalizeGymRoutine,isGymRoutinePlan,gymPlannedExercise,gymExerciseHasProgress,
 reconcileGymRoutineSession,gymExpectedSeries,gymSessionEqual,sameGymMovement}=ctx;
const clone=object=>JSON.parse(JSON.stringify(object));
const press={id:"press",name:"Press",sets:3,reps:12,kind:"chest",steps:["Controlar movimiento"]};
const pull={id:"pull",name:"Jalón",sets:3,reps:10,kind:"pulldown",steps:[]};
const squat={id:"squat",name:"Sentadilla",sets:4,reps:8,kind:"goblet",steps:[]};
const plan={name:"Atleta",days:{1:[press,pull],3:[],5:[]}};
const started={...press,checks:[true,false,false],logs:[{weights:["50"],reps:["12"]}]};
const unstarted={...pull,checks:[false,false,false]};

test("existing embedded plans pass validation on both original pages",()=>{
 for(const [file,prefix] of [["index.html","const publishedPlans="],["Area-del-profe.html","const initialPlans="]]){
  const line=read(file).split("\n").find(line=>line.startsWith(prefix));
  const json=line.slice(prefix.length).replace("/*PLANS_START*/","").replace("/*PLANS_END*/","").replace(/;$/,"");
  const existing=JSON.parse(json);
  for(const value of Object.values(existing)){
   assert.equal(isGymRoutinePlan(value),true);
   assert.equal(isGymRoutinePlan(normalizeGymRoutine(value)),true);
  }
 }
});

test("missing and duplicate plan identities are normalized deterministically",()=>{
 const legacy=clone(plan);
 delete legacy.days[1][0].id;
 legacy.days[3]=[clone(pull)];
 const first=normalizeGymRoutine(legacy),second=normalizeGymRoutine(legacy);
 assert.deepEqual(clone(first),clone(second));
 assert.equal(first.days[1][1].id,"pull");
 assert.equal(new Set([first.days[1][0].id,first.days[1][1].id,first.days[3][0].id]).size,3);
 assert.equal(legacy.days[1][0].id,undefined);
});

test("new exercises are added and unstarted exercises adopt revised prescriptions",()=>{
 const result=reconcileGymRoutineSession([started,unstarted],[squat,press,{...pull,sets:4,reps:15}],2);
 assert.deepEqual(clone(result.map(ex=>ex.id)),["squat","press","pull"]);
 assert.deepEqual(clone(result[1].logs),started.logs);
 assert.deepEqual(clone(result[1].checks),started.checks);
 assert.equal(result[2].sets,4);assert.equal(result[2].reps,15);
 assert.deepEqual(clone(result[2].checks),[false,false,false,false]);
});

test("already started work keeps original targets when the coach modifies them",()=>{
 const [exercise]=reconcileGymRoutineSession([started],[{...press,sets:2,reps:8}],2);
 assert.equal(exercise.routineTargetPreserved,true);
 assert.equal(exercise.routineVersion,2);
 assert.equal(exercise.sets,3);assert.equal(exercise.reps,12);
 assert.deepEqual(clone(exercise.logs),started.logs);
});

test("removed logged exercise is retained and no longer counts unperformed series",()=>{
 const result=reconcileGymRoutineSession([started,unstarted],[],2);
 assert.equal(result.length,1);
 assert.equal(result[0].routineRetired,true);
 assert.equal(gymExpectedSeries(result[0]),1);
 assert.deepEqual(clone(result[0].checks),started.checks);
 assert.deepEqual(clone(result[0].logs),started.logs);
});

test("same ID with changed movement creates a fresh exercise, preserving old logs separately",()=>{
 const changed={...press,kind:"row",name:"Remo"};
 const result=reconcileGymRoutineSession([started],[changed],2);
 assert.equal(result.length,2);
 assert.equal(result[0].kind,"row");
 assert.equal(result[0].id,"press");
 assert.equal(result[0].logs,undefined);
 assert.deepEqual(clone(result[0].checks),[false,false,false]);
 assert.notEqual(result[1].id,result[0].id);
 assert.equal(result[1].routineRetired,true);
 assert.deepEqual(clone(result[1].logs),started.logs);
 assert.equal(sameGymMovement(result[0],result[1]),false);
});

test("unique legacy movement can reconnect but ambiguous duplicates never reuse a record",()=>{
 const legacy=clone(started);delete legacy.id;
 const single=reconcileGymRoutineSession([legacy],[press],2);
 assert.equal(single.length,1);
 assert.deepEqual(clone(single[0].logs),started.logs);
 const duplicate=reconcileGymRoutineSession([legacy],[press,{...press,id:"other"}],2);
 assert.equal(duplicate.length,3);
 assert.equal(duplicate[0].logs,undefined);
 assert.equal(duplicate[1].logs,undefined);
 assert.equal(duplicate[2].routineRetired,true);
});

test("repeated reconciliation is idempotent and does not mutate past records",()=>{
 const existing=[started,unstarted];
 const frozen=clone(existing);
 const next=reconcileGymRoutineSession(existing,[{...press,kind:"row"},squat],2);
 const repeated=reconcileGymRoutineSession(next,[{...press,kind:"row"},squat],2);
 assert.equal(gymSessionEqual(next,repeated),true);
 assert.deepEqual(existing,frozen);
});

test("restoring a prior movement reconnects its recorded work without duplicating",()=>{
 const replaced=reconcileGymRoutineSession([started],[{...press,kind:"row"}],2);
 const restored=reconcileGymRoutineSession(replaced,[press],3);
 assert.equal(restored.length,1);assert.equal(restored[0].routineRetired,undefined);
 assert.deepEqual(clone(restored[0].logs),started.logs);
});

test("extras added by the athlete are preserved independently of the new plan",()=>{
 const extra={...squat,id:"extra-1",isExtra:true,checks:[true,false,false,false],logs:[{weights:["20"],reps:["8"]}]};
 const result=reconcileGymRoutineSession([started,extra],[press,pull],2);
 assert.deepEqual(clone(result.find(ex=>ex.id==="extra-1")),extra);
});

test("inherited weight alone does not block updates to an unstarted exercise",()=>{
 const reference={...unstarted,routineInheritedOnly:true,logs:[{weights:["30"],reps:[]}]};
 assert.equal(gymExerciseHasProgress(reference),false);
 const [revised]=reconcileGymRoutineSession([reference],[{...pull,sets:4}],2);
 assert.equal(revised.sets,4);assert.equal(revised.logs,undefined);
 const actual={...reference,routineInheritedOnly:false};
 assert.equal(gymExerciseHasProgress(actual),true);
});

test("routine payload cannot inject session-specific work into a new exercise",()=>{
 const malicious={...press,logs:[{weights:["90"],reps:["8"]}],checks:[true],isExtra:true,routineRetired:true};
 const prepared=gymPlannedExercise(malicious,2);
 assert.deepEqual(clone(prepared.checks),[false,false,false]);
 assert.equal(prepared.logs,undefined);
 assert.equal(prepared.isExtra,undefined);
 assert.equal(prepared.routineRetired,undefined);
});

test("invalid routine shapes are rejected rather than silently replacing a plan",()=>{
 for(const bad of [
  {...plan,days:{1:[],3:[]}},
  {...plan,days:{1:[{...press,sets:0}],3:[],5:[]}},
  {...plan,days:{1:[{...press,parts:"invalid"}],3:[],5:[]}},
  {...plan,days:{1:[{...press,steps:[{}]}],3:[],5:[]}}
 ]){
  assert.equal(isGymRoutinePlan(bad),false);
  assert.throws(()=>normalizeGymRoutine(bad));
 }
});

test("coach publication honors the loaded version and retains drafts on conflict",async()=>{
 const html=read("Area-del-profe.html");
 const start=html.indexOf("async function saveCloudPlan("),end=html.indexOf("async function loadPublishedPlan(",start);
 const versions=new Map([["athlete",2]]),conflicts=new Map(),calls=[];
 let mode="conflict",saved=0;
 const coach=vm.createContext({routineVersions:versions,routineConflicts:conflicts,save:()=>saved++,
  publishCloudRoutine:async(key,plan,expected)=>{
   calls.push({key,plan,expected});
   return mode==="conflict"?{status:"conflict",row:{version:3,plan}}:{status:"ok",row:{version:3,plan}};
  }});
 vm.runInContext(html.slice(start,end),coach);
 assert.equal(await coach.saveCloudPlan("athlete",plan),false);
 assert.equal(calls[0].expected,2);
 assert.equal(versions.get("athlete"),2);
 assert.equal(conflicts.get("athlete").version,3);
 assert.equal(saved,0);
 mode="ok";
 assert.equal(await coach.saveCloudPlan("athlete",plan),true);
 assert.equal(versions.get("athlete"),3);
 assert.equal(conflicts.has("athlete"),false);
 assert.equal(saved,1);
});

test("historical reference weights require the same movement and unique identity",()=>{
 const {gymHistoricalExercise}=ctx;
 assert.equal(gymHistoricalExercise({...press,kind:"row"},[started]),null);
 assert.equal(gymHistoricalExercise(press,[started]),started);
 const prior=clone(started);delete prior.id;
 assert.equal(gymHistoricalExercise(press,[prior]),prior);
 assert.equal(gymHistoricalExercise(press,[prior,clone(prior)]),null);
});
