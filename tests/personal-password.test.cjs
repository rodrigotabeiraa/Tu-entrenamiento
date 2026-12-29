const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const read=f=>fs.readFileSync(path.join(__dirname,"..",f),"utf8"),html=read("index.html"),edge=read("supabase/functions/gym-user-admin/index.ts");
const {stripTypeScriptTypes}=require("node:module");
const target="22222222-2222-4222-8222-222222222222";
const pending={gym_password_change_required:true,gym_password_reset_id:"reset-id"};
function mockEdge({role="athlete",active=true,metadata=pending,prove=true,freshMetadata=metadata}={}){
 const calls=[];let handler;
 const caller={id:"self",email:"athlete@example.invalid",app_metadata:metadata};
 const admin={
  auth:{getUser:async()=>({data:{user:caller}}),admin:{
   createUser:async input=>{calls.push(["create",input]);return {data:{user:{id:target}}}},
   updateUserById:async(id,input)=>{calls.push(["update",id,input]);return {}},
   getUserById:async()=>({data:{user:{...caller,app_metadata:freshMetadata}}}),
   signOut:async(token,scope)=>{calls.push(["signout",scope]);return {}}
  }},
  from:()=>({select(){return this},eq(_,id){this.id=id;return this},maybeSingle(){return Promise.resolve({data:this.id==="self"?{role,is_active:active}:{id:target,role:"athlete"}})},upsert(){return Promise.resolve({})}})
 };
 const proof={auth:{signInWithPassword:async credentials=>{
  calls.push(["proof",credentials]);return prove?{data:{user:{id:"self"},session:{access_token:"proof-token"}},error:null}:{data:{user:null,session:null},error:{status:400}};
 }}};
 const context=vm.createContext({TextEncoder,Response,Request,crypto:{randomUUID:()=>"new-reset-id"},
  Deno:{env:{get:k=>({SUPABASE_URL:"https://example.invalid",SUPABASE_SERVICE_ROLE_KEY:"server-key"})[k]},serve:fn=>handler=fn},
  createClient:(_,key)=>key==="server-key"?admin:proof});
 vm.runInContext(stripTypeScriptTypes(edge.replace(/^import .*?;\s*/,""),{mode:"strip"}),context);
 return {calls,request(body){return handler(new Request("https://example.invalid",{method:"POST",headers:{Authorization:"Bearer caller-token",apikey:"public-key","Content-Type":"application/json"},body:JSON.stringify(body)}))}};
}
const good={action:"complete_password_change",currentPassword:"Temporal123",newPassword:"Personal456"};
test("coach create and reset flag each new temporary password, never returning it",{skip:!stripTypeScriptTypes},async()=>{
 const c=mockEdge({role:"coach",metadata:{}}),created=await c.request({action:"create_user",email:"test@example.invalid",displayName:"Test",password:"Temporal123"});
 assert.equal(created.status,200);const result=await created.json();assert.equal(result.user.password,undefined);
 const create=c.calls.find(x=>x[0]==="create")[1];assert.equal(create.app_metadata.gym_password_change_required,true);
 const reset=await c.request({action:"reset_password",userId:target,password:"Temporary456"});
 assert.equal(reset.status,200);const update=c.calls.find(x=>x[0]==="update");assert.equal(update[1],target);assert.equal(update[2].app_metadata.gym_password_change_required,true);
});
test("athlete must prove current password and can only complete their own pending account",{skip:!stripTypeScriptTypes},async()=>{
 const c=mockEdge(),res=await c.request({...good,userId:target});
 assert.equal(res.status,200);assert.deepEqual(await res.json(),{ok:true});
 const update=c.calls.find(x=>x[0]==="update");assert.equal(update[1],"self");assert.equal(update[2].password,good.newPassword);assert.equal(update[2].app_metadata.gym_password_change_required,false);assert.ok(update[2].app_metadata.gym_password_changed_at);
 assert.ok(c.calls.some(x=>x[0]==="signout"&&x[1]==="global"));
});
test("reject incorrect, equal, too long, inactive, nonpending, stale reset and nonathlete password completion",{skip:!stripTypeScriptTypes},async()=>{
 for(const [opts,body,status] of [
  [{prove:false},good,400],[{}, {...good,newPassword:good.currentPassword},400],
  [{},{...good,newPassword:"🔒".repeat(20)},400],[{active:false},good,403],[{metadata:{}},good,403],
  [{role:"coach"},good,403],[{freshMetadata:{...pending,gym_password_reset_id:"newer"}},good,409],
  [{}, {action:"reset_password",userId:target,password:"Temporal123"},403]
 ]){
  const c=mockEdge(opts),res=await c.request(body);assert.equal(res.status,status);assert.ok(!c.calls.some(x=>x[0]==="update"));
 }
});
test("personal password gate consults current server account state before loading routine",async()=>{
 const src=html.slice(html.indexOf("async function checkPersonalPassword("),html.indexOf('el("#showPersonalPasswords").onchange'));
 const user={id:"self"},profile={role:"athlete"},calls=[];
 const c=vm.createContext({authUser:user,syncContext:null,gymSupabase:{auth:{getAccount:async()=>({data:{...user,app_metadata:pending}})}},showPasswordChangeGate:(u,p)=>calls.push([u.id,p.role])});
 vm.runInContext(src,c);assert.equal(await c.checkPersonalPassword(user,profile),false);assert.deepEqual(calls,[["self","athlete"]]);
 c.gymSupabase.auth.getAccount=async()=>({data:{...user,app_metadata:{}}});
 assert.equal(await c.checkPersonalPassword(user,profile),true);
 c.gymSupabase.auth.getAccount=async()=>({error:{code:"network_error"}});
 await assert.rejects(c.checkPersonalPassword(user,profile),/No se pudo verificar/);
 assert.match(html,/if\(!await checkPersonalPassword\(user,data\)\)return;\s*activeRoutineVersion=null/);
 assert.match(html,/id="confirmPersonalPassword"[^>]*autocomplete="new-password"/);
});
