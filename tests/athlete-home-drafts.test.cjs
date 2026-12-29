const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.resolve(__dirname,".."),ctx=vm.createContext({TextEncoder,URLSearchParams,crypto:require("node:crypto").webcrypto});
for(const id of ["routine-versions","exercise-catalog","training-attendance","athlete-home","routine-drafts","coach-workspace"])vm.runInContext(fs.readFileSync(path.join(root,"assets",id+".js"),"utf8"),ctx);
const {home,drafts,workspace}=vm.runInContext("({home:GymAthleteHome,drafts:GymRoutineDrafts,workspace:GymCoachWorkspace})",ctx);
const copy=x=>JSON.parse(JSON.stringify(x)),memory=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}};
const week="2026-12-28",athlete="a",ex={id:"one",name:"Press",kind:"chest",sets:3,reps:12,steps:["Controlar"]};
const plan={name:"Atleta A",days:{1:[ex],3:[{...ex,id:"two",name:"Prensa",kind:"legpress"}],5:[{...ex,id:"three",name:"Remo",kind:"row"}]}};
function session(day,exercise,checks,extras=[]){return {person:athlete,week,day,date:day===1?"2026-12-28":day===3?"2026-12-30":"2027-01-01",exercises:[{...exercise,planExerciseId:exercise.id,checks},...extras]}}
test("home targets actual weekday or next planned day, never defaults to Monday on Wednesday",()=>{
 assert.equal(home.build(plan,{},athlete,week,"2026-12-29",1).target.day,3);
 assert.equal(home.build(plan,{},athlete,week,"2026-12-30",1).target.day,3);
 assert.equal(home.build(plan,{},athlete,week,"2027-01-01",1).target.day,5);
 assert.equal(home.build(plan,{},athlete,week,"2027-01-03",1).target.day,5);
 const empty={name:"Empty",days:{1:[],3:[],5:[]}};
 assert.equal(home.build(empty,{},athlete,week,"2026-12-30",1).target.available,false);
});
test("home counts planned and extras independently, ignores another athlete and future actual dates",()=>{
 const replacement={id:"extra-1",name:"Otro",kind:"chest",sets:2,reps:12,steps:[],isExtra:true,checks:[true,true],alternativeFor:{originalId:"one"}};
 const s=session(1,ex,[true,false,false],[replacement]),hist={one:s,other:{...s,person:"b"},future:session(3,plan.days[3][0],[true,true,true])};
 const original=copy(hist),x=home.build(plan,hist,athlete,week,"2026-12-29",1);
 assert.equal(x.slots[0].done,1);assert.equal(x.slots[0].expected,3);assert.equal(x.slots[0].extras,2);
 assert.equal(x.slots[0].completion,false);assert.equal(x.actualSeries,3);assert.equal(x.weekAttendance,1);
 assert.equal(x.slots[1].done,0);assert.deepEqual(hist,original);
});
test("home preview reconciles changed routine on a copy and retains historical work",()=>{
 const s=session(1,ex,[true,false,false]);const after={...plan,days:{...plan.days,1:[{...ex,id:"new",kind:"row",name:"Remo"}]}};
 const result=home.build(after,{s},athlete,week,"2026-12-28",2);
 assert.equal(result.slots[0].done,1);assert.equal(result.slots[0].expected,4);assert.equal(s.exercises[0].name,"Press");
 assert.equal(home.build(plan,{s:session(1,ex,[true,true,true])},athlete,week,"2026-12-28",1).target.completion,true);
});
test("notice markers contain only ids and dates per account and never regress due to pagination",()=>{
 const store=memory(),message={id:"m1",created_at:"2026-12-28T00:00:00Z",body:"private content"},decision={id:"r1",status:"approved",decided_at:"2026-12-29T00:00:00Z",decision_note:"private note"};
 let rows=home.noticeRows(message,decision,home.readSeen(store,"a"));
 assert.equal(rows.messageNew,true);assert.equal(rows.decisionNew,true);
 home.markSeen(store,"a",{message:rows.message,decision:rows.decision});
 assert.doesNotMatch(store.getItem("gym-home-seen-v1:a"),/private/);
 rows=home.noticeRows(message,decision,home.readSeen(store,"a"));assert.equal(rows.messageNew,false);assert.equal(rows.decisionNew,false);
 assert.equal(home.noticeRows(message,decision,home.readSeen(store,"b")).decisionNew,true);
 home.markSeen(store,"a",{message:{id:"older",time:"2026-12-27T00:00:00Z"}});
 assert.equal(home.readSeen(store,"a").message.id,"m1");
});
test("routine draft persists by coach and athlete, detects stale local revision, preserves source plan",()=>{
 const store=memory(),original=copy(plan);
 const row=drafts.write(store,"coach-a","athlete-a",4,plan,null,()=>"rev-1");
 assert.equal(drafts.read(store,"coach-a","athlete-a").revision,"rev-1");
 assert.equal(drafts.read(store,"coach-b","athlete-a"),null);
 assert.equal(drafts.read(store,"coach-a","athlete-b"),null);
 const newPlan={...plan,name:"New"};
 const next=drafts.write(store,"coach-a","athlete-a",4,newPlan,row.revision,()=>"rev-2");
 assert.throws(()=>drafts.write(store,"coach-a","athlete-a",4,plan,row.revision,()=>"rev-3"),/Otra pestaña/);
 assert.equal(drafts.remove(store,"coach-a","athlete-a",row.revision),false);
 assert.equal(drafts.read(store,"coach-a","athlete-a").plan.name,"New");
 assert.equal(drafts.remove(store,"coach-a","athlete-a",next.revision),true);
 assert.deepEqual(plan,original);
});
test("restored draft conflicts with later published version and recognizes already-published exact plan",()=>{
 const store=memory(),row=drafts.write(store,"c","a",2,plan,null,()=>"r");
 assert.equal(drafts.resolve(row,{version:2,plan:{...plan,name:"Different"}}).conflict,false);
 assert.equal(drafts.resolve(row,{version:3,plan:{...plan,name:"Different"}}).conflict,true);
 assert.equal(drafts.resolve(row,{version:3,plan}).action,"already-published");
 const bad=memory();bad.setItem(drafts.key("c","a"),"bad");
 assert.throws(()=>drafts.write(bad,"c","a",2,plan,null,()=>"r"));
 assert.equal(bad.getItem(drafts.key("c","a")),"bad");
});
test("message drafts are scoped to signed-in viewer and recipient, and cleared on logout",()=>{
 workspace.saveMessageDraft("c","a","Hola", "retry-id");
 workspace.saveMessageDraft("c","b","Otro");
 assert.equal(workspace.messageDraft("c","a").sendId,"retry-id");
 assert.equal(workspace.messageDraft("c","b").value,"Otro");
 assert.equal(workspace.messageDraft("other","a").value,"");
 workspace.clearDrafts("c");
 assert.equal(workspace.messageDraft("c","a").value,"");
});
test("home is default and direct day navigation, lazy stats, new notice API, draft saves wired",()=>{
 const athleteHtml=fs.readFileSync(path.join(root,"index.html"),"utf8"),dashboard=fs.readFileSync(path.join(root,"assets/athlete-dashboard.js"),"utf8"),coach=fs.readFileSync(path.join(root,"Area-del-profe.html"),"utf8");
 assert.match(athleteHtml,/assets\/athlete-home\.js\?v=20261229-r8/);
 assert.match(athleteHtml,/async preferredDay=>/);
 assert.match(athleteHtml,/day=days.includes\(preferredDay\)\?preferredDay:days\[0\]/);
 assert.match(dashboard,/showProfileView\("home"\)/);
 assert.match(dashboard,/if\(view==="progress"&&!progressLoaded\)/);
 assert.match(dashboard,/GymAthleteHome.render\(homePanel/);
 assert.match(coach,/restoreRoutineDraft\(key,routine\)/);
 assert.match(coach,/GymRoutineDrafts.write\(localStorage,uid,id,routineVersions.get\(key\)/);
 assert.match(coach,/GymRoutineDrafts.remove\(localStorage,uid,id,draftRevisions.get\(key\)/);
});
test("hardening keeps measurement source RLS intact, compatibility view only exposes selected fields in private helper",()=>{
 const sql=fs.readFileSync(path.join(root,"supabase/migrations/20261229110000_gym_access_hardening.sql"),"utf8");
 assert.match(sql,/revoke execute on function public.gym_create_profile_for_auth_user\(\) from public,anon,authenticated/);
 assert.match(sql,/security_invoker=true,security_barrier=true/);
 assert.match(sql,/gym_security.coach_measurement_projection/);
 assert.match(sql,/auth.uid\(\)\) is not null and \(select public.gym_is_coach\(\)\)/);
 assert.doesNotMatch(sql,/grant select on public.gym_body_measurements to authenticated|alter table public.gym_body_measurements|m\.age|m\.sex/);
});
