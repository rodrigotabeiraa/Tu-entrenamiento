const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const read=f=>fs.readFileSync(path.join(__dirname,"..",f),"utf8"),coach=read("Area-del-profe.html"),athlete=read("index.html"),css=read("assets/moti-theme.css");
const sections={overview:"teacherOverview",plans:"planPanel",reports:"reportPanel",templates:"teacherTemplates",inbox:"teacherInbox",account:"teacherAccount"};
test("coach uses shared bottom navigation, with six persistent icon buttons and accessible section targets",()=>{
 const nav=coach.match(/<nav class="coach-nav moti-bottom-nav"[^>]*>([\s\S]*?)<\/nav>/)[1];
 const buttons=[...nav.matchAll(/<button([^>]*)>([\s\S]*?)<\/button>/g)];
 assert.equal(buttons.length,6);
 for(const [i,key] of Object.keys(sections).entries()){
  assert.ok(buttons[i][1].includes('data-section="'+key+'"'));
  assert.ok(buttons[i][1].includes('aria-controls="'+sections[key]+'"'));
  assert.match(buttons[i][2],/<svg[^>]*aria-hidden="true"/);assert.match(buttons[i][2],/<span>[^<]+<\/span>/);
 }
 assert.match(css,/\.coach-nav\.moti-bottom-nav\s*\{[^}]*bottom:0[^}]*repeat\(6,minmax\(0,1fr\)\)/);
 assert.match(css,/\.moti-bottom-nav\s*\{[^}]*position:fixed/);
});
test("all 6 coach destinations select exactly one screen, dispatch the original action and reset scroll",()=>{
 const elMap=Object.fromEntries(Object.values(sections).map(id=>[id,{hidden:true,replaceChildren(){}}]));
 const buttons=Object.keys(sections).map(section=>({dataset:{section},active:false,setAttribute(k,v){assert.equal(k,"aria-current");assert.equal(v,"page");this.active=true},removeAttribute(){this.active=false}}));
 const calls=[],context=vm.createContext({workspaceEpoch:0,section:null,reportFilter:null,el:s=>elMap[s.slice(1)],document:{querySelectorAll:()=>buttons},window:{scrollTo:(x,y)=>calls.push(["scroll",x,y])},renderAthleteDirectory:()=>calls.push("plans"),renderReports:()=>calls.push("reports"),refreshTeacherReports:()=>calls.push("refresh"),renderTeacherAccount:()=>calls.push("account"),renderCoachWorkspace:s=>calls.push(s),renderTeacherOverview:()=>calls.push("overview")});
 const source=coach.slice(coach.indexOf("function chooseSection("),coach.indexOf("function renderCoachWorkspace("));
 vm.runInContext(source,context);
 for(const [key,id] of Object.entries(sections)){
  calls.length=0;context.chooseSection(key);
  assert.deepEqual(Object.entries(elMap).filter(([_,v])=>!v.hidden).map(([id])=>id),[id]);
  assert.deepEqual(buttons.filter(b=>b.active).map(b=>b.dataset.section),[key]);
  assert.ok(calls.includes(key));assert.deepEqual(calls.at(-1),["scroll",0,0]);
 }
 context.chooseSection("unknown");assert.equal(context.section,"account");
});
test("coach layout is role scoped (athletes keep their four tabs); iframe fits dynamic viewport",()=>{
 assert.match(athlete,/classList.toggle\("moti-coach",Boolean\(authUser&&authProfile\?\.role==="coach"\)\)/);
 assert.match(athlete,/classList.remove\("session-active","moti-athlete-home","moti-athlete","moti-coach"\)/);
 assert.match(css,/\.moti-coach main\.shell\s*\{[^}]*height:100dvh[^}]*display:flex/);
 assert.match(css,/\.moti-coach #home \.coachPanel\s*\{[^}]*height:100%;min-height:0/);
 assert.match(css,/html\.embedded main\.shell\s*\{[^}]*padding-bottom:calc\(86px/);
 assert.equal([...athlete.matchAll(/<button[^>]+data-moti-nav="[^"]+"/g)].length,4);
});
