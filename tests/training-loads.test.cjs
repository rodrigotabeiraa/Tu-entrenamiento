const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const path=require("node:path");
const root=path.resolve(__dirname,"..");
const read=f=>fs.readFileSync(path.join(root,f),"utf8");
const ctx=vm.createContext({});
for(const f of ["assets/training-loads.js","assets/adaptive-coach.js","assets/session-sync.js","assets/routine-versions.js"])vm.runInContext(read(f),ctx);
const loads=vm.runInContext("GymLoads",ctx),adaptive=vm.runInContext("GymAdaptive",ctx);
const clone=x=>JSON.parse(JSON.stringify(x));
const make=()=>({id:"test-press",name:"Prensa",kind:"legpress",sets:3,reps:12,checks:[false,false,false],logs:[{weights:["30"],reps:[]},{weights:["40"],reps:[]},{weights:[],reps:[]}]});
test("deleting an override in a later set leaves its own input empty and inherits prior effective load",()=>{
 const e=make();assert.equal(loads.edit(e,1,0,""),true);
 assert.deepEqual(clone(loads.fields(e,1,0)),{explicit:"",effective:"30",inherited:true,noReference:false});
 assert.equal(loads.value(e,2,0),"30");
 loads.edit(e,1,0,"45");assert.equal(loads.value(e,1,0),"45");assert.equal(loads.value(e,2,0),"45");
 assert.equal(loads.value(e,0,0),"30");
});
test("decimal drafts allow mobile comma and intermediate trailing separator, rejecting invalid and negative values",()=>{
 for(const [input,value] of [["",""],["4","4"],["12,","12"],["12,5","12.5"],[".5","0.5"],["0","0"]]){
  assert.deepEqual(clone(loads.parseDraft(input)),{valid:true,value});
 }
 for(const input of ["-2","abc","1,2.3","1e5","Infinity",".",","])assert.equal(loads.parseDraft(input).valid,false);
});
test("actual UI refresh never overwrites the focused later-series text, including empty and comma drafts",()=>{
 const html=read("index.html"),source=html.slice(html.indexOf("function weightValue(e,n,j)"),html.indexOf("function movements(e)"));
 const e=make(),nodes={};
 for(let n=0;n<3;n++){nodes["#weight-"+n+"-0"]={value:loads.fields(e,n,0).explicit};nodes["#kg-"+n+"-0"]={}}
 ctx.el=key=>nodes[key];ctx.kg=n=>Number(n)*0.45359237;
 vm.runInContext(source,ctx);
 const focused=nodes["#weight-1-0"];
 for(const draft of ["","1","12","12,","12,5"]){
  focused.value=draft;
  loads.edit(e,1,0,loads.parseDraft(draft).value);
  ctx.updateInherited(e,0,focused);
  assert.equal(focused.value,draft);
 }
 assert.equal(loads.value(e,2,0),"12.5");
 assert.equal(nodes["#weight-2-0"].value,"");
 assert.match(nodes["#weight-2-0"].placeholder,/Heredado: 12.5/);
});
test("editing an earlier series never rewrites a known load of a completed later series",()=>{
 const e=make();e.checks[2]=true;loads.edit(e,1,0,"50");
 assert.equal(loads.value(e,2,0),"40");
 assert.equal(loads.own(e,2,0),"40");
});
test("unknown loads of completed series are not filled retroactively by an earlier edit",()=>{
 const e={...make(),checks:[false,true,true],logs:[]};
 loads.edit(e,0,0,"30");
 assert.equal(loads.value(e,1,0),"");
 assert.equal(loads.value(e,2,0),"");
 loads.edit(e,1,0,"35");
 assert.equal(loads.value(e,1,0),"35");
 assert.equal(loads.value(e,2,0),"");
});
test("marking a series completed freezes its load and missing loads independently for compound movements",()=>{
 const e={...make(),logs:[{weights:["30","20"],reps:[12,12]}],checks:[true,true,false]};
 loads.freezeCompleted(e,1,2);
 assert.deepEqual(clone(e.logs[1].weights),["30","20"]);
 loads.edit(e,0,1,"40");assert.equal(loads.value(e,1,1),"20");
 const missing={...make(),logs:[]};loads.freezeCompleted(missing,1,1);loads.edit(missing,0,0,"20");assert.equal(loads.value(missing,1,0),"");
});
test("zero is a valid recorded weight, not an inheritance marker",()=>{
 const e=make();loads.edit(e,1,0,"0");
 assert.equal(loads.value(e,1,0),"0");assert.equal(loads.value(e,2,0),"0");
});
function fakeRoot(){
 let buttons=[],clear=null;
 return {
  set innerHTML(html){this.markup=html;buttons=[...html.matchAll(/data-adaptive-effort="([^"]+)"/g)].map(m=>({dataset:{adaptiveEffort:m[1]},focus(){}}));clear=html.includes("data-adaptive-clear")?{}:null;},
  querySelectorAll(q){return q==="[data-adaptive-effort]"?buttons:[]},
  querySelector(q){return q==="[data-adaptive-clear]"?clear:buttons.find(b=>q.includes(b.dataset.adaptiveEffort))||buttons[0]}
 };
}
test("effort can be recorded before series are checked, without fabricating completed work or progression",()=>{
 const e=make(),root=fakeRoot();let writes=0;
 adaptive.renderFeedback(root,e,()=>writes++);
 assert.match(root.markup,/Faltan 3 series/);
 root.querySelectorAll("[data-adaptive-effort]")[0].onclick();
 assert.equal(writes,1);assert.equal(e.effortFeedback.effort,"comfortable");
 assert.equal(e.adaptiveFeedback,undefined);assert.deepEqual(e.checks,[false,false,false]);
 assert.equal(adaptive.feedbackInfo(e).confirmed,false);assert.match(adaptive.feedbackLabel(e),/Solo sensación/);
 assert.equal(adaptive.observation(e),null);
});
test("compound exercises, extras, and unweighted movements all offer subjective effort",()=>{
 for(const exercise of [{...make(),parts:[{label:"A",kind:"chest"}]}, {...make(),isExtra:true},{...make(),reps:"30 seg"},{...make(),logs:[]}]){
  const root=fakeRoot();adaptive.renderFeedback(root,exercise,()=>{});
  assert.match(root.markup,/data-adaptive-effort/);
  root.querySelectorAll("[data-adaptive-effort]")[1].onclick();
  assert.equal(adaptive.feedbackInfo(exercise).confirmed,false);
 }
});
test("completed records preserve Vale's previous-format confirmation and require reconfirmation after edits",()=>{
 const e=make();e.checks=[true,true,true];e.logs=[{weights:["30"],reps:[12]},{reps:[12]},{reps:[12]}];
 e.adaptiveFeedback=adaptive.confirm(e,"comfortable");assert.equal(adaptive.feedbackInfo(e).confirmed,true);
 adaptive.invalidateConfirmation(e);e.logs[1].reps[0]=11;
 assert.equal(adaptive.feedbackInfo(e).effort,"comfortable");assert.equal(adaptive.feedbackInfo(e).confirmed,false);
 const root=fakeRoot();adaptive.renderFeedback(root,e,()=>{});assert.match(root.markup,/Vuelve a pulsar/);
 root.querySelectorAll("[data-adaptive-effort]")[1].onclick();
 assert.equal(adaptive.feedbackInfo(e).confirmed,true);
 assert.equal(adaptive.feedbackInfo(e).effort,"challenging");
});
test("unrecorded load is not considered positive evidence by adaptive coach",()=>{
 const e=make();e.checks=[true,true,true];e.logs=[{weights:["30"],reps:[12]},{weightNoReference:[true],reps:[12]},{weights:["30"],reps:[12]}];
 assert.equal(adaptive.observation(e),null);
});
test("subjective feedback is persisted in snapshots but never inherited from a published plan",()=>{
 const e=make();e.effortFeedback={effort:"challenging"};
 assert.equal(ctx.gymExerciseHasProgress(e),true);
 assert.equal(ctx.gymSessionSnapshot({week:"2026-12-28",day:3,date:"2026-12-29",exercises:[e]}).exercises[0].effortFeedback.effort,"challenging");
 assert.equal(ctx.gymPlannedExercise(e,1).effortFeedback,undefined);
});
test("user can explicitly mark all planned sets, jump to feedback, and back up pending changes",()=>{
 const html=read("index.html");
 assert.match(html,/id="markAllPlanned"/);assert.match(html,/confirm\("¿Marcar todas las series previstas/);
 assert.match(html,/id="jumpEffort"/);assert.match(html,/id="syncBackup"/);
 assert.match(html,/target\.scrollIntoView/);
});
