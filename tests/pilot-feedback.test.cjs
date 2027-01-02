const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.resolve(__dirname,".."),ctx=vm.createContext({});
for(const file of ["moti-feedback","moti-admin"])vm.runInContext(fs.readFileSync(path.join(root,"assets",file+".js"),"utf8"),ctx);
const feedback=vm.runInContext("GymFeedback",ctx),admin=vm.runInContext("GymPilotAdmin",ctx);
const result=payload=>({ok:true,status:200,json:async()=>payload});
test("feedback sends only explicitly entered category, description, build and id, not training data",async()=>{
 const calls=[],expected="test-user";
 const api=feedback.api({auth:{getSession:async()=>({data:{session:{user:{id:expected},access_token:"test-token"}}})}},"https://test.invalid","public",expected,()=>true,async(url,options)=>{calls.push({url,options});return result("request")});
 assert.equal(await api.submit("suggestion","  A synthetic suggestion  ","request"),"request");
 assert.deepEqual(JSON.parse(calls[0].options.body),{report_category:"suggestion",report_description:"A synthetic suggestion",build_number:JSON.parse(fs.readFileSync(path.join(root,"app-version.json"),"utf8")).build,request_id:"request"});
 assert.equal(calls[0].options.cache,"no-store");
 assert.equal(calls[0].options.headers.Authorization,"Bearer test-token");
 await assert.rejects(()=>api.submit("unknown","A synthetic suggestion","request"));
 await assert.rejects(()=>api.submit("error","short","request"));
 assert.equal(calls.length,1);
});
test("feedback rejects stale or other-account requests before network and after response",async()=>{
 let live=true,calls=0;
 const make=(id,fetcher)=>feedback.api({auth:{getSession:async()=>({data:{session:{user:{id},access_token:"token"}}})}},"https://test.invalid","public","a",()=>live,fetcher);
 await assert.rejects(()=>make("b",async()=>{calls++;return result([])}).list());
 await assert.rejects(()=>make("a",async()=>{calls++;live=false;return result([])}).list());
 assert.equal(calls,1);
});
test("owner client refuses password-only non-owner before user or MFA endpoint",async()=>{
 const calls=[],service=admin.client("https://test.invalid","public",async(url,req)=>{
  calls.push(url);if(url.includes("/token?"))return result({access_token:"aal1"});
  if(url.endsWith("moti_pilot_owner_ready"))return result(false);
  return result(null);
 });
 await assert.rejects(()=>service.login("owner@example.invalid","synthetic"),/no tiene acceso/);
 assert.ok(!calls.some(url=>url.endsWith("/user")));
 await assert.rejects(()=>service.summary(),/Inicia sesión/);
});
test("MFA challenge and verification replace the token before server-authorized summary",async()=>{
 const calls=[],service=admin.client("https://test.invalid","public",async(url,req)=>{
  calls.push({url,req});
  if(url.includes("/token?"))return result({access_token:"password-only"});
  if(url.endsWith("moti_pilot_owner_ready"))return result(true);
  if(url.endsWith("/user"))return result({factors:[{id:"f",factor_type:"totp",status:"verified"}]});
  if(url.endsWith("/challenge"))return result({id:"c"});
  if(url.endsWith("/verify"))return result({access_token:"mfa"});
  if(url.endsWith("moti_pilot_summary"))return result({athletes:2});
  return result(null);
 });
 assert.equal((await service.login("owner@example.invalid","synthetic"))[0].id,"f");
 await assert.rejects(()=>service.verify("f","oops"),/seis dígitos/);
 assert.equal((await service.verify("f","123456")).athletes,2);
 const verify=calls.find(c=>c.url.endsWith("/verify"));
 assert.deepEqual(JSON.parse(verify.req.body),{challenge_id:"c",code:"123456"});
 const summary=calls.find(c=>c.url.endsWith("moti_pilot_summary"));
 assert.equal(summary.req.headers.Authorization,"Bearer mfa");
 await service.logout();await assert.rejects(()=>service.inbox(0),/Inicia sesión/);
});
test("admin and athlete/coach integrations load scoped modules without service credentials",()=>{
 const athlete=fs.readFileSync(path.join(root,"assets/athlete-dashboard.js"),"utf8"),coach=fs.readFileSync(path.join(root,"Area-del-profe.html"),"utf8");
 assert.match(athlete,/GymFeedback\.api\(gymSupabase,GYM_SUPABASE_URL,GYM_SUPABASE_KEY,profile\.id,guard\)/);
 assert.match(coach,/GymFeedback\.api\(gymSupabase,GYM_SUPABASE_URL,GYM_SUPABASE_KEY,uid,guard\)/);
 const standalone=fs.readFileSync(path.join(root,"assets/moti-admin.js"),"utf8");
 assert.doesNotMatch(standalone,/localStorage|sessionStorage|service_role/);
});
test("feedback readiness uses the authenticated server, not local privilege flags",async()=>{
 const api=feedback.api({auth:{getSession:async()=>({data:{session:{user:{id:"test"},access_token:"token"}}})}},"https://test.invalid","public","test",()=>true,async(url)=>{assert.ok(url.endsWith("moti_pilot_reporting_ready"));return result(false)});
 assert.equal(await api.ready(),false);
});
test("invite/recovery session cannot update a password until owner authorization has passed",async()=>{
 const calls=[],service=admin.client("https://test.invalid","public",async(url,req)=>{calls.push({url,req});if(url.endsWith("moti_pilot_owner_ready"))return result(false);return result(null)});
 await assert.rejects(()=>service.beginSetup("synthetic-invite"),/no autorizado/);
 assert.ok(!calls.some(c=>c.req.method==="PUT"));await assert.rejects(()=>service.setPassword("synthetic password long enough"));
});
test("confirmed owner setup changes password through Supabase Auth and ends the setup session",async()=>{
 const calls=[],service=admin.client("https://test.invalid","public",async(url,req)=>{calls.push({url,req});if(url.endsWith("moti_pilot_owner_ready"))return result(true);if(url.endsWith("/user"))return result({id:"owner"});return result(null)});
 assert.equal(await service.beginSetup("synthetic-invite"),true);
 await assert.rejects(()=>service.setPassword("short"),/12 y 128/);
 assert.equal(await service.setPassword("synthetic password long enough"),true);
 assert.ok(calls.some(c=>c.url.endsWith("/user")&&c.req.method==="PUT"));
 await assert.rejects(()=>service.summary(),/Inicia sesión/);
});
test("abandoned MFA enrollment is replaced on explicit restart without touching other factors",async()=>{
 let factors=[
  {id:"old",status:"unverified",factor_type:"totp",friendly_name:"MOTI Admin"},
  {id:"other",status:"unverified",factor_type:"totp",friendly_name:"Other app"},
  {id:"phone",status:"unverified",factor_type:"phone",friendly_name:"MOTI Admin phone"}
 ],sequence=0;
 const deleted=[],service=admin.client("https://test.invalid","public",async(url,req)=>{
  if(url.includes("/token?"))return result({access_token:"aal1"});
  if(url.endsWith("moti_pilot_owner_ready"))return result(true);
  if(url.endsWith("/user"))return result({factors});
  if(req.method==="DELETE"){
   const id=url.split("/").pop();deleted.push(id);factors=factors.filter(f=>f.id!==id);return result({id});
  }
  if(url.endsWith("/factors")){
   assert.ok(!factors.some(f=>f.friendly_name==="MOTI Admin"),"name must be freed before enrolling");
   const id="fresh"+(++sequence);factors.push({id,status:"unverified",factor_type:"totp",friendly_name:"MOTI Admin"});
   return result({id,totp:{secret:"TESTONLY"+sequence}});
  }
  return result(null);
 });
 assert.equal((await service.login("owner@example.invalid","synthetic")).length,0);
 assert.deepEqual(deleted,[],"login alone must not alter enrollment");
 const first=await service.enroll();assert.equal(first.id,"fresh1");
 const second=await service.enroll();assert.equal(second.id,"fresh2");
 assert.deepEqual(deleted,["old","fresh1"]);assert.ok(factors.some(f=>f.id==="other")&&factors.some(f=>f.id==="phone"));
});
test("a verified factor blocks enrollment and never reaches DELETE",async()=>{
 const calls=[],service=admin.client("https://test.invalid","public",async(url,req)=>{
  calls.push({url,method:req.method});
  if(url.includes("/token?"))return result({access_token:"aal1"});
  if(url.endsWith("moti_pilot_owner_ready"))return result(true);
  if(url.endsWith("/user"))return result({factors:[{id:"ok",status:"verified",factor_type:"totp",friendly_name:"MOTI Admin"},{id:"unfinished",status:"unverified",factor_type:"totp",friendly_name:"MOTI Admin"}]});
  return result(null);
 });
 assert.equal((await service.login("owner@example.invalid","synthetic")).length,1);
 await assert.rejects(()=>service.enroll(),/Ya existe un autenticador verificado/);
 assert.ok(!calls.some(c=>c.method==="DELETE"||c.url.endsWith("/factors")));
});
test("MFA invalid codes produce a recovery instruction and never authorize the panel",async()=>{
 const calls=[],service=admin.client("https://test.invalid","public",async(url,req)=>{
  calls.push(url);
  if(url.includes("/token?"))return result({access_token:"aal1"});
  if(url.endsWith("moti_pilot_owner_ready"))return result(true);
  if(url.endsWith("/user"))return result({factors:[{id:"f",factor_type:"totp",status:"verified"}]});
  if(url.endsWith("/challenge"))return result({id:"c"});
  if(url.endsWith("/verify"))return {ok:false,status:422,json:async()=>({error_code:"mfa_verification_failed",msg:"Sensitive server error is not rendered"})};
  return result(null);
 });
 await service.login("owner@example.invalid","synthetic");
 await assert.rejects(()=>service.verify("f","123456"),/El código no coincide/);
 assert.ok(!calls.some(u=>u.endsWith("moti_pilot_summary")));
});

test("named feedback requires explicit true, never sends a profile name or user identifier, and keeps anonymous legacy compatibility",async()=>{
 const calls=[],uid="fixture-athlete";
 const api=feedback.api({auth:{getSession:async()=>({data:{session:{user:{id:uid},access_token:"fixture-token"}}})}},"https://test.invalid","public",uid,()=>true,async(url,options)=>{calls.push({url,options});return result("request")});
 for(const choice of [undefined,false,"true",true])await api.submit("question","Synthetic support request","request",choice);
 assert.deepEqual(calls.map(c=>c.url.split("/").at(-1)),["moti_pilot_submit","moti_pilot_submit","moti_pilot_submit","moti_pilot_submit_named"]);
 for(const c of calls)assert.deepEqual(Object.keys(JSON.parse(c.options.body)).sort(),["build_number","report_category","report_description","request_id"]);
 assert.ok(calls.every(c=>c.options.headers.Authorization==="Bearer fixture-token"));
});
test("feedback has an unchecked per-message name consent, includes the choice in retry identity and disables it during submission",()=>{
 const src=fs.readFileSync(path.join(root,"assets/moti-feedback.js"),"utf8");
 assert.match(src,/<input type="checkbox" name="shareName">/);
 assert.doesNotMatch(src,/<input[^>]*name="shareName"[^>]*checked/);
 assert.match(src,/Compartir mi nombre de perfil con MOTI Admin/);
 assert.match(src,/JSON\.stringify\(\{\.\.\.input,shareName\}\)/);
 assert.match(src,/shareName\.disabled=true/);assert.match(src,/shareName\.disabled=false/);
 assert.match(src,/pending\.id,shareName\)/);
});
test("Admin labels only server-provided profile names and handles legacy or deleted profiles without identity inference",()=>{
 assert.equal(admin.senderLabel({sender_name:"  Nombre de prueba  ",sender_role:"athlete"}),"Nombre de prueba · Atleta");
 assert.equal(admin.senderLabel({sender_name:"Profe de prueba",sender_role:"coach"}),"Profe de prueba · Entrenador");
 assert.equal(admin.senderLabel({sender_role:"athlete",description:"Soy una persona"}),"Atleta · Nombre no compartido o no disponible");
 assert.equal(admin.senderLabel({sender_role:"unknown",sender_name:null}),"Cuenta anterior · Nombre no compartido o no disponible");
 assert.equal(admin.senderLabel({sender_role:"athlete",sender_name:"<img src=x>"}),"<img src=x> · Atleta");
 const src=fs.readFileSync(path.join(root,"assets/moti-admin.js"),"utf8");
 assert.match(src,/GymFeedback\.textNode\(article,"strong",senderLabel\(row\),"report-sender"\)/);
});
