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
test("coach bottom menu remains fixed in the full responsive cascade, including phone widths",()=>{
 // Inspect matching navigation rules in source order, evaluating the
 // stylesheet's width media queries and specificity. The old mobile rule
 // set .coach-nav to position:static even though the generic nav was fixed.
 const source=read("assets/coach.css")+"\n"+css;
 const clean=source.replace(/\/\*[\s\S]*?\*\//g,"");
 const selectors=new Set([".coach-nav",".moti-bottom-nav",".coach-nav.moti-bottom-nav",".moti-bottom-nav.coach-nav"]);
 function navAt(width){
  let order=0;const result={};
  function scan(input,enabled=true){
   let offset=0;
   while(offset<input.length){
    const start=input.indexOf("{",offset);if(start<0)break;
    const selector=input.slice(offset,start).trim();let depth=1,end=start+1;
    while(depth&&end<input.length){if(input[end]==="{")depth++;else if(input[end]==="}")depth--;end++}
    const inner=input.slice(start+1,end-1);offset=end;
    if(selector.startsWith("@media")){
     const bounds=[...selector.matchAll(/(min|max)-width\s*:\s*(\d+)px/g)];
     scan(inner,enabled&&bounds.every(([,op,n])=>op==="min"?width>=Number(n):width<=Number(n)));continue;
    }
    if(!enabled)continue;
    for(const sel of selector.split(",").map(x=>x.trim()).filter(x=>selectors.has(x))){
     const specificity=(sel.match(/\./g)||[]).length;
     for(const declaration of inner.split(";")){
      const i=declaration.indexOf(":");if(i<0)continue;
      const prop=declaration.slice(0,i).trim(),value=declaration.slice(i+1).trim(),prior=result[prop];order++;
      if(!prior||specificity>prior.specificity||specificity===prior.specificity&&order>prior.order)result[prop]={value,specificity,order};
     }
    }
   }
  }
  scan(clean);return Object.fromEntries(Object.entries(result).map(([k,v])=>[k,v.value]));
 }
 for(const width of [320,375,390,430,480,481,560,768,1180,1440]){
  const style=navAt(width);
  assert.equal(style.position,"fixed","position at "+width+"px");
  assert.equal(style.top,"auto","top at "+width+"px");
  assert.equal(style.bottom,"0","bottom at "+width+"px");
  assert.equal(style["grid-template-columns"],"repeat(6,minmax(0,1fr))","grid at "+width+"px");
 }
 // Guard specifically against reintroducing the prior override.
 assert.doesNotMatch(source,/\.coach-nav\s*\{[^}]*position\s*:\s*(?:static|sticky)/);
});
