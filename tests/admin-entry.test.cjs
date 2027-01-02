const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.resolve(__dirname,"..");
const read=f=>fs.readFileSync(path.join(root,f),"utf8");
const html=read("index.html"),admin=read("moti-admin.html"),dashboard=read("assets/athlete-dashboard.js");
const storageKey="gym-moti-supabase-session";
function fixture({role="athlete",profileError=false,wrongId=false,stale=null,logoutFails=false}={}){
 const values=new Map(stale?[[storageKey,JSON.stringify(stale)]]:[]),calls=[],writes=[];
 const next={access_token:"provisional-token",refresh_token:"provisional-refresh",expires_at:Math.floor(Date.now()/1000)+3600,user:{id:"sample-user"}};
 const res=(data,ok=true,status=ok?200:503)=>({ok,status,json:async()=>data});
 const fetch=async(url,options)=>{
  calls.push({url,options,stored:values.get(storageKey)});
  if(url.includes("/token?")||url.includes("/gym-sign-in"))return res(next);
  if(url.includes("/gym_profiles?")){
   if(profileError)return res({error:"fixture"},false);
   return res(role?[{id:wrongId?"someone-else":"sample-user",role}]:[]);
  }
  if(url.includes("/logout?scope=local")){if(logoutFails)throw Error("offline");return res(null,true,204)}
  throw Error("Unexpected network request: "+url);
 };
 const localStorage={getItem:key=>values.get(key)??null,setItem:(key,value)=>{writes.push({key,value});values.set(key,value)},removeItem:key=>values.delete(key)};
 const ctx=vm.createContext({fetch,localStorage,URLSearchParams,Date});
 vm.runInContext(read("assets/account-login.js"),ctx);
 const client=html.slice(html.indexOf("function createGymClient("),html.indexOf("const gymSupabase=createGymClient("));
 vm.runInContext(client,ctx);
 const service=vm.runInContext('createGymClient("https://fixture.invalid","public")',ctx);
 return {service,values,calls,writes,next};
}
test("main login and the athlete profile reach the dedicated Admin page without transmitting credentials",()=>{
 const section=html.slice(html.indexOf('<section id="authGate"'),html.indexOf('<section id="passwordChangeGate"'));
 assert.match(section,/<\/form><a class="moti-admin-entry" href="moti-admin\.html" rel="noreferrer">/);
 assert.match(dashboard,/href="moti-admin\.html" target="_blank" rel="noopener noreferrer"/);
 assert.match(admin,/<a href="\.\/">← Volver a GYM MOTI<\/a>/);
 assert.match(admin,/Content-Security-Policy/);assert.match(admin,/script-src 'self'/);assert.match(admin,/form-action 'none'/);
 assert.doesNotMatch(section,/href="moti-admin\.html[?#]/);
 assert.doesNotMatch(html,/src="assets\/moti-admin(?:-page)?\.js/);
 assert.doesNotMatch(read("assets/moti-admin.js"),/localStorage|sessionStorage/);
});
for(const role of ["athlete","coach"]){
 test("sports "+role+" session is saved only after its own profile is checked",async()=>{
  const f=fixture({role});const signed=await f.service.auth.signInWithPassword({identifier:"sample@example.invalid",password:"fixture"});
  assert.equal(signed.error,null);assert.equal(signed.data.user.id,"sample-user");
  assert.equal(f.calls.length,2);assert.equal(f.calls[1].stored,undefined);
  const profile=new URL(f.calls[1].url);
  assert.equal(profile.searchParams.get("id"),"eq.sample-user");assert.equal(profile.searchParams.get("select"),"id,role");
  assert.equal(f.calls[1].options.headers.Authorization,"Bearer provisional-token");
  assert.equal(JSON.parse(f.values.get(storageKey)).access_token,"provisional-token");
  assert.equal(f.writes.length,1);
 });
}
test("sports username login retains the existing alias endpoint and verifies its returned profile",async()=>{
 const f=fixture();assert.equal((await f.service.auth.signInWithPassword({identifier:"alias",password:"fixture"})).error,null);
 assert.match(f.calls[0].url,/functions\/v1\/gym-sign-in$/);assert.match(f.calls[1].url,/gym_profiles\?/);
});
for(const scenario of [{role:null},{role:"owner"},{role:"athlete",wrongId:true}]){
 test("non-sports or mismatched profile is refused and only provisional scope is revoked "+JSON.stringify(scenario),async()=>{
  const f=fixture(scenario);const result=await f.service.auth.signInWithPassword({identifier:"sample@example.invalid",password:"fixture"});
  assert.equal(result.error.code,"gym_sports_profile_required");
  assert.equal(f.values.has(storageKey),false);assert.equal(f.writes.length,0);
  assert.equal(f.calls.length,3);assert.match(f.calls[2].url,/logout\?scope=local$/);
  assert.equal(f.calls[2].options.headers.Authorization,"Bearer provisional-token");
  assert.ok(f.calls.every(c=>c.stored===undefined));
 });
}
test("unavailable profile lookup and failed local revoke still never persist a provisional token",async()=>{
 const f=fixture({profileError:true,logoutFails:true});
 const result=await f.service.auth.signInWithPassword({identifier:"sample@example.invalid",password:"fixture"});
 assert.equal(result.error.code,"gym_sports_access_unavailable");assert.equal(f.writes.length,0);assert.equal(f.values.has(storageKey),false);
 assert.match(f.calls.at(-1).url,/logout\?scope=local$/);
});
test("cleanup of an existing invalid sports session is scoped and cannot discard a different current account",async()=>{
 const stale={access_token:"old-token",user:{id:"old-owner"},expires_at:Math.floor(Date.now()/1000)+3600};
 const f=fixture({stale});await f.service.auth.discardSession("different");
 assert.equal(f.calls.length,0);assert.ok(f.values.has(storageKey));
 await f.service.auth.discardSession("old-owner");assert.equal(f.values.has(storageKey),false);
 assert.match(f.calls[0].url,/logout\?scope=local$/);assert.equal(f.calls[0].options.headers.Authorization,"Bearer old-token");
 assert.match(html,/await gymSupabase\.auth\.discardSession\(user\.id\)/);
});
