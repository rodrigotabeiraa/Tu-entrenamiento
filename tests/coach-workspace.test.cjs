const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.resolve(__dirname,".."),context=vm.createContext({TextEncoder,URLSearchParams,crypto:require("node:crypto").webcrypto});
for(const name of ["routine-versions","training-attendance","training-loads","adaptive-coach","progress-history","coach-workspace","coach-trends"])vm.runInContext(fs.readFileSync(path.join(root,"assets",name+".js"),"utf8"),context);
const {desk,trends,adaptive}=vm.runInContext("({desk:GymCoachWorkspace,trends:GymCoachTrends,adaptive:GymAdaptive})",context);
const clone=x=>JSON.parse(JSON.stringify(x));
const ex={id:"press-1",name:"Press",kind:"chest",sets:2,reps:12,steps:["Controla la técnica"]};
const plan={name:"Atleta A",days:{1:[ex],3:[],5:[]}};
test("template whitelists prescription, removes account names, ids, loads, feedback and links",()=>{
 const days=clone(desk.templateDays({name:"Atleta A",days:{1:[{...ex,logs:[{weights:[100]}],checks:[true],alternativeFor:{originalId:"secret"},profile_id:"private",effortFeedback:{effort:"limit"},parts:[{label:"Parte",kind:"chest",notes:"personal"}]}],3:[],5:[]}}));
 assert.deepEqual(Object.keys(days["1"][0]).sort(),["kind","name","parts","reps","sets","steps"]);
 assert.deepEqual(days["1"][0].parts,[{kind:"chest",label:"Parte"}]);
 assert.doesNotMatch(JSON.stringify(days),/Atleta A|100|secret|private|personal/);
 assert.throws(()=>desk.templateDays({name:"Empty",days:{1:[],3:[],5:[]}}));
 assert.throws(()=>desk.templateDays({name:"Invalid",days:{1:[{...ex,sets:31}],3:[],5:[]}}));
});
test("applying template preserves unique matching own movement ID, does not mutate source or target",()=>{
 const current={name:"Atleta B",days:{1:[{...ex,id:"b-id",sets:3}],3:[],5:[]}},before=clone(current);
 const t={title:"3 días",days:desk.templateDays(plan)};
 const next=desk.applyTemplate(t,current,()=> "new-id");
 assert.equal(next.name,"Atleta B");assert.equal(next.days[1][0].id,"b-id");assert.equal(next.days[1][0].sets,2);
 assert.deepEqual(current,before);assert.equal(t.days[1][0].id,undefined);
 assert.equal(desk.applyTemplate({days:{1:[{...ex,kind:"incline"}],3:[],5:[]}},current,()=> "another-id").days[1][0].id,"another-id");
});
test("a duplicate or different day does not inherit a movement identity",()=>{
 let i=0;
 const next=desk.applyTemplate({days:{1:[ex,ex],3:[ex],5:[]}},plan,()=> "new-"+(++i));
 assert.deepEqual(clone([next.days[1][0].id,next.days[1][1].id,next.days[3][0].id]),["new-1","new-2","new-3"]);
});
test("digital approval exact match includes athlete, week, day, plan version, exercise, series and reps",()=>{
 const candidate={...ex,name:"Press inclinado",kind:"incline"},fields=desk.requestFields({week:"2026-12-28",day:3},2,ex,candidate,2,12);
 const row={...fields,id:"r",profile_id:"a",status:"approved"};
 assert.equal(desk.exactRequest([row],fields,"a").id,"r");
 for(const [k,value] of Object.entries({week_start:"2026-12-21",training_day:1,routine_version:3,original_id:"other",original_name:"other",original_kind:"other",candidate_name:"other",candidate_kind:"other",sets:1,reps:10}))assert.equal(desk.exactRequest([row],{...fields,[k]:value},"a"),null,k);
 assert.equal(desk.exactRequest([row],fields,"b"),null);
 assert.throws(()=>desk.requestFields({week:"2026-12-28",day:3},null,ex,candidate,2,12));
});
test("requests use current authenticated user, exact filters, and immutable decision patch",async()=>{
 const calls=[],fakeClient={auth:{getSession:async()=>({data:{session:{user:{id:"a"},access_token:"token"}}})}};
 const service=desk.api(fakeClient,"https://example.test","public-key","a",async(url,opts)=>{calls.push({url,opts});return {ok:true,json:async()=>[{id:"r"}]}});
 const fields=desk.requestFields({week:"2026-12-28",day:3},2,ex,{...ex,name:"Otro"},2,10);
 await service.exact("a",fields,()=>true);
 const query=new URL(calls[0].url).searchParams;
 assert.equal(query.get("profile_id"),"eq.a");assert.equal(query.get("routine_version"),"eq.2");assert.equal(query.get("reps"),"eq.10");
 assert.equal(calls[0].opts.headers.Authorization,"Bearer token");
 await service.decide("r","approved","Controlar técnica",()=>true);
 assert.equal(calls[1].opts.method,"PATCH");assert.equal(new URL(calls[1].url).searchParams.get("status"),"eq.pending");
 assert.deepEqual(JSON.parse(calls[1].opts.body),{status:"approved",decision_note:"Controlar técnica"});
 await assert.rejects(()=>service.messages("a",0,()=>false),/cambió/);
 const wrong=desk.api(fakeClient,"https://example.test","public-key","b",()=>{throw Error("must not call")});
 await assert.rejects(()=>wrong.messages("b",0),/sesión/);
});
test("empty update response is not reported as success; failed requests propagate",async()=>{
 const client={auth:{getSession:async()=>({data:{session:{user:{id:"a"},access_token:"token"}}})}};
 const empty=desk.api(client,"https://example.test","key","a",async()=>({ok:true,json:async()=>[]}));
 await assert.rejects(()=>empty.decide("r","approved","",()=>true),/cambió/);
 const fail=desk.api(client,"https://example.test","key","a",async()=>({ok:false,status:409,json:async()=>({code:"23505"})}));
 await assert.rejects(()=>fail.request({id:"r"}),/Ya existe/);
});
function record(week,load=70,reps=12,effort="challenging",confirmed=true){
 const exercise={...ex,planExerciseId:ex.id,checks:[true,true],logs:[{weights:[String(load)],reps:[String(reps)]},{weights:[String(load)],reps:[String(reps)]}]};
 if(confirmed)exercise.adaptiveFeedback=adaptive.confirm(exercise,effort);
 return {person:"a",week,sessions:[{person:"a",week,day:1,date:week,exercises:[exercise]}]};
}
test("trends require three recent completely confirmed records, describe stability without claiming plateau",()=>{
 const records=[record("2026-12-14"),record("2026-12-21"),record("2026-12-28")];
 const result=trends.summarize(plan,records,"a","2026-12-29","2027-01-04");
 assert.equal(result.length,1);assert.equal(result[0].status,"flat");assert.equal(result[0].review,true);
 assert.match(result[0].message,/no implica estancamiento/);
 assert.equal(trends.summarize(plan,records.slice(1),"a","2026-12-29","2027-01-04").length,0);
 assert.equal(trends.summarize(plan,[records[0],records[1],{...records[2],imported:true}],"a","2026-12-29","2027-01-04").length,0);
 assert.equal(trends.summarize(plan,[records[0],records[1],record("2026-12-28",70,12,"challenging",false)],"a","2026-12-29","2027-01-04").length,0);
});
test("trends separate same-repetition load changes and mixed performance, exclude future and changed prescriptions",()=>{
 const records=[record("2026-12-14",60),record("2026-12-21",65),record("2026-12-28",70)];
 assert.equal(trends.summarize(plan,records,"a","2026-12-29","2027-01-04")[0].status,"load");
 assert.equal(trends.summarize(plan,[records[0],records[1],record("2026-12-28",70,10)],"a","2026-12-29","2027-01-04")[0].status,"mixed");
 assert.equal(trends.summarize(plan,records,"a","2026-12-27","2027-01-04").length,0);
 const other={name:"Atleta A",days:{1:[{...ex,sets:3}],3:[],5:[]}};
 assert.equal(trends.summarize(other,records,"a","2026-12-29","2027-01-04").length,0);
});
test("workspace migration limits anonymous, actor and decision writes; original sessions not edited",()=>{
 const sql=fs.readFileSync(path.join(root,"supabase/migrations/20261229100000_gym_coach_workspace.sql"),"utf8");
 for(const table of ["gym_routine_templates","gym_coach_messages","gym_alternative_requests"]){
  assert.match(sql,new RegExp("alter table public\\."+table+" enable row level security"));
  assert.match(sql,new RegExp("revoke all on public\\."+table+" from public,\\s*anon,\\s*authenticated"));
 }
 assert.match(sql,/grant update\(status,decision_note\) on public.gym_alternative_requests/);
 assert.match(sql,/using \(\(select public.gym_is_coach\(\)\) and status='pending'\)/);
 assert.match(sql,/new.decided_by := auth.uid\(\)/);
 assert.doesNotMatch(sql,/alter table public.gym_sessions|update public.gym_sessions|delete from public.gym_sessions/);
});
test("both pages load workspace, coach opens templates as draft, athlete rechecks digital approval",()=>{
 const index=fs.readFileSync(path.join(root,"index.html"),"utf8"),coach=fs.readFileSync(path.join(root,"Area-del-profe.html"),"utf8"),dash=fs.readFileSync(path.join(root,"assets/athlete-dashboard.js"),"utf8");
 for(const page of [index,coach])assert.match(page,/assets\/coach-workspace\.js\?v=20261229-r[0-9]+/);
 assert.match(coach,/plans\[key\]=GymCoachWorkspace.applyTemplate\(template,plans\[key\]\)/);
 assert.match(coach,/dirtyPlans.add\(key\);persistRoutineDraft\(key\);chooseSection\("plans"\)/);
 assert.match(index,/if\(approval\?\.status!=="approved"\)/);
 assert.match(index,/if\(approval\)extra.alternativeFor.approvalRequestId=approval.id/);
 assert.match(dash,/data-profile-panel="messages"/);
 assert.match(index,/motiNavigate\("messages"\)/);
 assert.match(coach,/data-coach-trends/);
});
test("radar exact key lookups are bounded and saves go to review table only",async()=>{
 const calls=[],client={auth:{getSession:async()=>({data:{session:{user:{id:"coach"},access_token:"test"}}})}};
 const service=desk.api(client,"https://example.test","public","coach",async(url,opts)=>{calls.push({url,opts});return {ok:true,json:async()=>[{id:"review"}]}});
 const keys=Array.from({length:51},(_,i)=>i.toString(16).padStart(16,"0"));
 await service.radarReviews(keys,()=>true);
 assert.equal(calls.length,2);assert.equal(new URL(calls[0].url).pathname,"/rest/v1/gym_radar_reviews");
 assert.ok(new URL(calls[0].url).searchParams.get("signal_key").startsWith("in.("));
 await assert.rejects(()=>service.radarReviews(["invalid,query"]));
 await service.reviewRadar({id:"review",action:"reviewed"},()=>true);
 assert.equal(calls[2].opts.method,"POST");assert.equal(JSON.parse(calls[2].opts.body).action,"reviewed");
});
