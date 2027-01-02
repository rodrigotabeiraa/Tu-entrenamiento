const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.resolve(__dirname,".."),ctx=vm.createContext({TextEncoder,URLSearchParams,crypto:require("node:crypto").webcrypto});
for(const id of ["routine-versions","exercise-catalog","training-attendance","training-loads","progress-history","training-insights","adaptive-coach","athlete-home","routine-drafts","coach-workspace"])vm.runInContext(fs.readFileSync(path.join(root,"assets",id+".js"),"utf8"),ctx);
const {home,drafts,workspace}=vm.runInContext("({home:GymAthleteHome,drafts:GymRoutineDrafts,workspace:GymCoachWorkspace})",ctx);
const copy=x=>JSON.parse(JSON.stringify(x)),memory=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}};
const week="2026-12-28",athlete="a",ex={id:"one",name:"Press",kind:"chest",sets:3,reps:12,steps:["Controlar"]};
const plan={name:"Atleta A",days:{1:[ex],3:[{...ex,id:"two",name:"Prensa",kind:"legpress"}],5:[{...ex,id:"three",name:"Remo",kind:"row"}]}};
function session(day,exercise,checks,extras=[]){return {person:athlete,week,day,date:day===1?"2026-12-28":day===3?"2026-12-30":"2027-01-01",exercises:[{...exercise,planExerciseId:exercise.id,checks},...extras]}}
test("flexible sessions start with the first pending slot on any weekday, including Sundays",()=>{
 for(const today of ["2026-12-28","2026-12-29","2026-12-30","2027-01-01","2027-01-03"])assert.equal(home.build(plan,{},athlete,week,today,1).target.day,1);
 const empty={name:"Empty",days:{1:[],3:[],5:[]}};
 const model=home.build(empty,{},athlete,week,"2026-12-30",1);
 assert.equal(model.target.available,false);assert.equal(model.weekComplete,false);
});
test("Rodrigo's early session 2 completion targets session 3, not Wednesday, even on Tuesday",()=>{
 const first=session(1,ex,[true,true,true]);
 const second={...session(3,plan.days[3][0],[true,true,true]),date:"2026-12-29"};
 const third={...session(5,plan.days[5][0],[true,true,true]),date:"2026-12-30"};
 const records={first,second};
 const overview=home.build(plan,records,athlete,week,"2026-12-29",1);
 assert.equal(overview.target.day,5);assert.equal(overview.completedSlots,2);
 assert.equal(overview.slots[1].date,"2026-12-29");assert.equal(overview.slots[2].date,null);
 assert.equal(overview.weekComplete,false);
 const complete=home.build(plan,{...records,third},athlete,week,"2026-12-30",1);
 assert.equal(complete.weekComplete,true);assert.equal(complete.completedSlots,3);assert.equal(complete.pending.length,0);
 const nextWeek=home.build(plan,{...records,third},athlete,"2027-01-04","2027-01-04",1);
 assert.equal(nextWeek.target.day,1);assert.equal(nextWeek.completedSlots,0);
});
test("respect out-of-order selection and prioritize a partially started session before other pending slots",()=>{
 const third={...session(5,plan.days[5][0],[true,false,false]),date:"2026-12-29"};
 const partial=home.build(plan,{third},athlete,week,"2026-12-29",1);
 assert.equal(partial.target.day,5);assert.equal(partial.target.phase,"started");
 const complete={...third,exercises:[{...third.exercises[0],checks:[true,true,true]}]};
 const after=home.build(plan,{complete},athlete,week,"2026-12-29",1);
 assert.equal(after.target.day,1);assert.equal(after.completedSlots,1);
});
test("first performed series updates the draft date; subsequent edits preserve the registered date",()=>{
 const dateForSave=vm.runInContext("gymTrainingDateForSave",ctx);
 const checked=session(3,plan.days[3][0],[true,false,false]);
 const draft={...checked,date:"2026-12-28",exercises:[{...checked.exercises[0],checks:[false,false,false]}]};
 const first={...checked,date:draft.date};
 assert.equal(dateForSave(first,draft,"2026-12-29"),"2026-12-29");
 assert.equal(dateForSave({...first,date:"2026-12-29"},first,"2026-12-30"),"2026-12-29");
 assert.equal(dateForSave(draft,draft,"2026-12-29"),"2026-12-28");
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
 const done=home.build(plan,{s:session(1,ex,[true,true,true])},athlete,week,"2026-12-28",1);
 assert.equal(done.slots[0].completion,true);assert.equal(done.target.day,3);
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
 assert.match(athleteHtml,/assets\/athlete-home\.js\?v=20261229-r[0-9]+/);
 assert.match(athleteHtml,/async preferredDay=>/);
 assert.match(athleteHtml,/available.slots.some\(s=>s.day===preferredDay\)\?preferredDay:available.target.day/);
 assert.match(dashboard,/initialView="home"/);
 assert.match(dashboard,/showProfileView\(initialView\)/);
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

test("r9 real monthly record counts distinguish first ever weights, other athletes and future records",()=>{
 const result=home.monthlyBest([
  {name:"A",points:[{date:"2026-11-30",load:20},{date:"2026-12-01",load:22},{date:"2026-12-02",load:25}]},
  {name:"B",points:[{date:"2026-12-01",load:40}]},
  {name:"C",points:[{date:"2026-11-30",load:30},{date:"2026-12-01",load:30},{date:"2026-12-31",load:40}]}
 ],"2026-12-29");
 assert.equal(result.length,1);assert.equal(result[0].name,"A");assert.equal(result[0].previous,20);assert.equal(result[0].latest,25);
});
test("r9 weekly constancy uses recorded activity only and counts last week when current is not started",()=>{
 const records=[{date:"2026-12-14",exercises:[{sets:1,checks:[true]}]},{date:"2026-12-21",exercises:[{sets:1,checks:[true]}]},{date:"2026-12-28",exercises:[{sets:1,checks:[false]}]}];
 assert.equal(home.weeklyStreak(records,week),2);
 assert.equal(home.weeklyStreak(records,"2027-01-04"),0);
});
test("r9 complete-session count never claims partial or extra activity as a completed plan",()=>{
 const hist={s:session(1,ex,[true,false,false]),other:session(3,plan.days[3][0],[true,true,true])};
 const data=home.build(plan,hist,athlete,week,"2026-12-30",1);
 assert.equal(data.completedSlots,1);assert.equal(data.trainedSlots,2);assert.equal(data.plannedSlots,3);
});
test("r9 chart and coach show only real comparable loads and suppress trends on conflict",()=>{
 const old={...session(1,ex,[true,true,true]),week:"2026-11-30",date:"2026-11-30"};
 old.exercises[0].logs=[{weights:[50],reps:[12]}];
 const newer=session(1,ex,[true,true,true]);newer.exercises[0].logs=[{weights:[60],reps:[12]}];
 const another={...newer,person:"other"};
 const hist={old,newer,another};
 const insight=home.extraInsights(plan,hist,athlete,week,"2026-12-29",false);
 assert.equal(insight.records.length,1);assert.equal(insight.streak,1);assert.equal(insight.chart.latest,60);
 assert.match(home.chartMarkup(insight.chart,false),/polyline/);
 const blocked=home.extraInsights(plan,hist,athlete,week,"2026-12-29",true);
 assert.equal(blocked.records,null);assert.equal(blocked.chart,null);assert.equal(blocked.streak,null);
 assert.match(home.chartMarkup(null,true),/sincronización/);
 assert.doesNotMatch(home.chartMarkup(null,false),/polyline/);
});
test("r10 shared theme and navigation keep the original actions reachable",()=>{
 const src=fs.readFileSync(path.join(root,"index.html"),"utf8"),dash=fs.readFileSync(path.join(root,"assets/athlete-dashboard.js"),"utf8"),css=fs.readFileSync(path.join(root,"assets/moti-theme.css"),"utf8"),coach=fs.readFileSync(path.join(root,"Area-del-profe.html"),"utf8");
 assert.match(src,/id="motiHomeActions" hidden/);
 assert.match(dash,/view==="summary"\?document.getElementById\("summaryButton"\).click\(\)/);
 assert.match(src,/el\("\[data-home-bell\]"\).onclick=\(\)=>motiNavigate\("messages"\)/);
 assert.match(src,/el\("\[data-home-account\]"\).onclick=\(\)=>motiNavigate\("profile"\)/);
 assert.match(dash,/data-profile-logout/);
 for(const key of ["home","routine","progress","profile"])assert.match(src,new RegExp('data-moti-nav="'+key+'"'));
 for(const page of [src,coach]){
  assert.match(page,/assets\/moti-theme\.css\?v=[0-9]{8}-r[0-9]+/);
  assert.ok(page.lastIndexOf("assets/moti-theme.css")>page.lastIndexOf("</style>"));
 }
 assert.match(css,/--moti-action:#bb283b/);
 assert.match(css,/#restPanel \{bottom:calc\(var\(--moti-nav-height\)/);
 assert.match(src,/classList.remove\("session-active","moti-athlete-home","moti-athlete","moti-coach"\)/);
});

test("r10 home retains four core cards, moves profile features without losing their click handlers",()=>{
 const data=home.build(plan,{},athlete,week,"2026-12-30",1);
 const insights=home.extraInsights(plan,{},athlete,week,"2026-12-30",false);
 const sections=Object.fromEntries([".home-week",".home-news",".home-shortcuts"].map(name=>[name,{name}]));
 const start={},dayButton={dataset:{homeDay:"5"}},panelButton={dataset:{homePanel:"recovery"}},moved=[],actions=[];
 const root={innerHTML:"",querySelector:s=>s==="[data-home-start]"?start:sections[s],querySelectorAll:s=>s==="[data-home-day]"?[dayButton]:[panelButton]};
 home.render(root,data,x=>actions.push(x),x=>actions.push(x),insights,{append:x=>moved.push(x.name)});
 assert.deepEqual(moved,[".home-shortcuts",".home-news"]);
 start.onclick();dayButton.onclick();panelButton.onclick();
 assert.deepEqual(actions,[1,5,"recovery"]);
 assert.match(root.innerHTML,/Sesión 1/);assert.match(root.innerHTML,/Sesión 2/);assert.match(root.innerHTML,/Sesión 3/);assert.doesNotMatch(root.innerHTML,/Miércoles|Viernes|Lunes/);
 for(const token of ["home-training","home-kpis","home-coach","home-chart-card"])assert.ok(root.innerHTML.includes(token));
});

test("r10 chart uses red theme classes, real axis values and rejects fabricated trends",()=>{
 const one={name:"Press",points:[{date:"2026-12-01",load:100}]};
 assert.doesNotMatch(home.chartMarkup(one,false),/polyline/);
 const two={name:"Press",points:[...one.points,{date:"2026-12-08",load:110}]};
 const chart=home.chartMarkup(two,false);
 assert.match(chart,/home-chart-axis/);assert.match(chart,/home-chart-area/);assert.match(chart,/home-chart-line/);
 assert.match(chart,/45,4 kg/);assert.match(chart,/49,9 kg/);
 assert.doesNotMatch(chart,/#b7f568/);
 assert.doesNotMatch(home.chartMarkup(two,true),/polyline/);
});

test("r10 navigation switches real views, does not reopen workout or expose athlete nav to coach",()=>{
 const text=fs.readFileSync(path.join(root,"index.html"),"utf8");
 const source=text.slice(text.indexOf("function motiNavigate(destination)"),text.indexOf("function loadSession(){"));
 const actions=[];
 const navContext=vm.createContext({el:()=>({hidden:true}),authUser:{id:"a"},authProfile:{role:"athlete"},screen:"home",motiDashboardNav:{showProfileView:v=>actions.push("panel:"+v),openRoutine:()=>actions.push("routine")},home:v=>actions.push("home:"+v)});
 vm.runInContext(source,navContext);
 vm.runInContext('motiNavigate("progress");motiNavigate("profile");motiNavigate("messages");motiNavigate("routine");screen="workout";motiNavigate("routine");motiNavigate("progress");authProfile.role="coach";motiNavigate("home")',navContext);
 assert.deepEqual(actions,["panel:progress","panel:profile","panel:messages","routine","home:progress"]);
 assert.match(text,/motiNavigationEpoch!==attempt/);
 assert.match(text,/el\("#motiBottomNav"\).hidden=!athlete/);
});


test("completed week CTA opens summary but completed slots remain manually reviewable",()=>{
 const hist={a:session(1,ex,[true,true,true]),b:{...session(3,plan.days[3][0],[true,true,true]),date:"2026-12-29"},c:{...session(5,plan.days[5][0],[true,true,true]),date:"2026-12-30"}};
 const data=home.build(plan,hist,athlete,week,"2026-12-30",1);
 const insights=home.extraInsights(plan,hist,athlete,week,"2026-12-30",false);
 const start={},dayButton={dataset:{homeDay:"3"}},actions=[];
 const root={innerHTML:"",querySelector:()=>start,querySelectorAll:s=>s==="[data-home-day]"?[dayButton]:[]};
 home.render(root,data,d=>actions.push(d),p=>actions.push(p),insights);
 assert.match(root.innerHTML,/Semana completada/);
 assert.match(root.innerHTML,/Ver resumen semanal/);
 start.onclick();dayButton.onclick();assert.deepEqual(actions,["summary",3]);
});
test("session labels change consistently in athlete, coach and weekly statistics while slot IDs stay fixed",()=>{
 for(const file of ["index.html","Area-del-profe.html","assets/athlete-home.js","assets/coach-workspace.js","assets/coach-radar.js","assets/adaptive-coach.js","assets/training-insights.js","assets/weekly-report.js"]){
  const source=fs.readFileSync(path.join(root,file),"utf8");
  assert.match(source,/1:"Sesión 1",3:"Sesión 2",5:"Sesión 3"/);
  assert.doesNotMatch(source,/1:"Lunes",3:"Miércoles",5:"Viernes"/);
 }
 const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
 assert.match(html,/renderWorkoutSlots\(\);/);
 assert.match(html,/session.date=gymTrainingDateForSave\(session,sessionBase,dateKey\(new Date\(\)\)\)/);
});

test("MOTI Coach and monthly records use the same personal analysis on home and progress",()=>{
 const old={...session(1,ex,[true,true,true]),week:"2026-11-30",date:"2026-11-30"};
 old.exercises[0].logs=[{weights:[100],reps:[12]}];
 const latest=session(1,ex,[true,true,true]);
 latest.exercises[0].logs=[{weights:[120],reps:[12]}];
 const data={old,latest};
 const insights=home.extraInsights(plan,data,athlete,week,"2026-12-29",false);
 assert.equal(insights.records.length,1);
 assert.equal(insights.records[0].previous,100);
 assert.equal(insights.records[0].latest,120);
 const records=home.recordsMarkup(insights.records,"2026-12-29");
 assert.match(records,/Press/);
 assert.match(records,/45,36 kg/);
 assert.match(records,/54,43 kg/);
 assert.match(records,/\+9,07 kg/);
 assert.match(home.recordsMarkup(null,"2026-12-29"),/sincronización/);
 assert.doesNotMatch(home.recordsMarkup([{name:"<img src=x>",previous:100,latest:120,date:"2026-12-28"}],"2026-12-29"),/<img src=x>/);
 const start={},recordButton={dataset:{homePanel:"records"}},coachButton={dataset:{homePanel:"coach"}},actions=[];
 const root={innerHTML:"",querySelector:()=>start,querySelectorAll:s=>s==="[data-home-panel]"?[recordButton,coachButton]:[]};
 home.render(root,home.build(plan,data,athlete,week,"2026-12-29",1),()=>{},p=>actions.push(p),insights);
 recordButton.onclick();coachButton.onclick();
 assert.deepEqual(actions,["records","coach"]);
 assert.match(root.innerHTML,/data-home-panel="records"/);
 assert.match(root.innerHTML,/data-home-panel="coach"/);
 assert.match(root.innerHTML,/TIP DEL DÍA/);
 const dashboard=fs.readFileSync(path.join(__dirname,"../assets/athlete-dashboard.js"),"utf8");
 assert.match(dashboard,/showProfileView\(view==="coach"\?"progress":"insights"\)/);
 assert.match(dashboard,/GymAthleteHome\.recordsMarkup\(homeInsights.records,today\)/);
 assert.match(dashboard,/GymAdaptive.dashboard\([^\n]+homeInsights.coach\)/);
 const navActions=[];
 const nav=vm.createContext({showProfileView:v=>navActions.push(v),find:s=>({scrollIntoView:()=>navActions.push(s)})});
 const navSrc=dashboard.slice(dashboard.indexOf("  function openAnalysisPanel("),dashboard.indexOf("  GymAthleteHome.render("));
 vm.runInContext(navSrc,nav);
 nav.openAnalysisPanel("coach");nav.openAnalysisPanel("records");nav.openAnalysisPanel("progress");
 assert.deepEqual(navActions,["progress","[data-moti-coach]","insights","[data-moti-records]","progress"]);
});

test("MOTI Review is read-only, scoped by athlete and uses earlier-date records",()=>{
 const old={...session(1,ex,[true,true,true]),week:"2026-12-21",date:"2026-12-21"};
 old.exercises[0].logs=[{weights:[100],reps:[12]},{reps:[12]},{reps:[12]}];
 const latest=session(1,ex,[true,true,true]);
 latest.exercises[0].logs=[{weights:[120],reps:[12]},{reps:[12]},{reps:[12]}];
 const adaptive=vm.runInContext("GymAdaptive",ctx);
 latest.exercises[0].adaptiveFeedback=adaptive.confirm(latest.exercises[0],"limit");
 const other={...latest,person:"other"},future={...latest,week:"2027-01-04",date:"2027-01-04"};
 const data={old,latest,other,future},before=copy(data);
 const result=home.extraInsights(plan,data,athlete,week,"2026-12-29",false);
 assert.equal(result.reviews.length,2);
 const review=result.reviews[0];
 assert.equal(review.totals.done,3);assert.equal(review.complete,true);
 assert.equal(review.confirmed,1);assert.equal(review.met,1);
 assert.deepEqual(copy(review.limits),["Press"]);
 assert.equal(review.records.length,1);assert.equal(review.records[0].previous,100);assert.equal(review.records[0].latest,120);
 assert.match(home.reviewMarkup(review),/al límite/);
 assert.match(home.reviewMarkup(review),/54,43 kg/);
 assert.deepEqual(copy(data),before);
 assert.equal(home.extraInsights(plan,data,athlete,week,"2026-12-29",true).reviews,null);
});

test("MOTI Review handles partial sessions, same-date chronology and selector without modifying session",()=>{
 const a=session(1,ex,[true,false,false]);
 a.exercises[0].logs=[{weights:[100],reps:[12]}];
 const b={...session(3,ex,[true,false,false]),date:a.date};
 b.exercises[0].logs=[{weights:[120],reps:[12]}];
 const result=home.extraInsights(plan,{a,b},athlete,week,"2026-12-29",false);
 assert.equal(result.reviews.length,2);
 assert.ok(result.reviews.every(r=>!r.complete&&r.records.length===0&&r.confirmed===0));
 assert.match(home.reviewMarkup(result.reviews[0]),/Registro parcial/);
 const selector={value:"0",replaceChildren(...options){this.options=options}},content={innerHTML:""};
 ctx.Option=function(text,value){this.text=text;this.value=value};
 const root={innerHTML:"",querySelector:k=>k==="[data-review-session]"?selector:content};
 home.renderReviews(root,result.reviews);
 assert.equal(selector.options.length,2);
 assert.match(content.innerHTML,/Sesión 2/);
 selector.value="1";selector.onchange();assert.match(content.innerHTML,/Sesión 1/);
 const dashboard=fs.readFileSync(path.join(__dirname,"../assets/athlete-dashboard.js"),"utf8");
 assert.match(dashboard,/GymAthleteHome\.renderReviews\(find\("\[data-session-reviews\]"\),homeInsights.reviews\)/);
});
