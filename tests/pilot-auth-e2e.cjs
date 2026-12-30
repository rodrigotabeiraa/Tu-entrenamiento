// Against a disposable local-only Auth + PostgREST + PostgreSQL stack. Never run against hosted projects.
const assert=require("node:assert/strict"),fs=require("fs"),crypto=require("crypto"),vm=require("vm"),path=require("path"),{createRequire}=require("module");
const stage=process.env.MOTI_STAGE_DIR;
if(!stage||!path.isAbsolute(stage))throw Error("Set MOTI_STAGE_DIR to the disposable local staging directory.");
const {Client}=createRequire(path.join(stage,"package.json"))("pg");
const root=path.resolve(__dirname,"..");
const context=vm.createContext({fetch,crypto});
for(const f of ["moti-feedback","moti-admin"])vm.runInContext(fs.readFileSync(root+"/assets/"+f+".js","utf8"),context);
const {GymFeedback,GymPilotAdmin}=vm.runInContext("({GymFeedback,GymPilotAdmin})",context);
const secret=fs.readFileSync(path.join(stage,"jwt.local"),"utf8");
const enc=x=>Buffer.from(JSON.stringify(x)).toString("base64url");
const JWTrole=role=>{const h=enc({alg:"HS256",typ:"JWT"}),p=enc({role,exp:Math.floor(Date.now()/1000)+3600});return h+"."+p+"."+crypto.createHmac("sha256",secret).update(h+"."+p).digest("base64url")};
const serviceToken=JWTrole("service_role"),anonToken=JWTrole("anon"),pass=crypto.randomBytes(24).toString("base64url")+"A!9";
const authBase="http://127.0.0.1:55440",restBase="http://127.0.0.1:55441",base="http://127.0.0.1";
const fetcher=async(url,opts)=>{const u=new URL(url);assert.equal(u.hostname,"127.0.0.1");if(u.pathname.startsWith("/auth/v1/"))return fetch(authBase+u.pathname.slice(8)+u.search,opts);if(u.pathname.startsWith("/rest/v1/"))return fetch(restBase+u.pathname.slice(8)+u.search,opts);throw Error("Unexpected route")};
async function req(host,path,body,token){const r=await fetch(host+path,{method:body===undefined?"GET":"POST",headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});const t=await r.text();let j;try{j=JSON.parse(t)}catch{j=t}return {ok:r.ok,status:r.status,data:j}}
async function create(label){const email=label+"-"+crypto.randomBytes(4).toString("hex")+"@example.test";const res=await req(authBase,"/admin/users",{email,password:pass,email_confirm:true},serviceToken);if(!res.ok)throw Error("create "+label+" "+res.status+" "+JSON.stringify(res.data));return {email,id:res.data.id}}
async function login(u){const r=await req(authBase,"/token?grant_type=password",{email:u.email,password:pass});if(!r.ok)throw Error("login "+r.status+" "+JSON.stringify(r.data));return r.data}
const rpc=(token,name,args={})=>req(restBase,"/rpc/"+name,args,token);
const ok=async(p,label)=>{const r=await p;assert.equal(r.ok,true,label+" status "+r.status+" "+JSON.stringify(r.data));return r.data};
const deny=async(p,label)=>{const r=await p;assert.ok(!r.ok,label+" unexpectedly allowed "+r.status);return r};
function totp(secret){const alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";let acc=0,bits=0;const bytes=[];for(const ch of secret.toUpperCase().replace(/=+$/,"")){acc=(acc<<5)|alphabet.indexOf(ch);bits+=5;if(bits>=8){bytes.push((acc>>>(bits-8))&255);bits-=8}}const counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));const hash=crypto.createHmac("sha1",Buffer.from(bytes)).update(counter).digest(),offset=hash[hash.length-1]&15;return ((hash.readUInt32BE(offset)&0x7fffffff)%1000000).toString().padStart(6,"0")}
(async()=>{
 const db=new Client({host:"127.0.0.1",port:55439,user:"postgres",database:"motitest2"});await db.connect();
 const a=await create("athlete-a"),b=await create("athlete-b"),coach=await create("coach"),owner=await create("owner"),pending=await create("pending");
 for(const [u,role] of [[a,"athlete"],[b,"athlete"],[coach,"coach"],[pending,"athlete"]])await db.query("insert into public.gym_profiles(id,role) values($1,$2)",[u.id,role]);
 await db.query("update auth.users set raw_app_meta_data=raw_app_meta_data||'{\"gym_password_change_required\":true}'::jsonb where id=$1",[pending.id]);
 await db.query("insert into moti_pilot_private.owner(user_id) values($1)",[owner.id]);
 await db.query("insert into public.gym_routines values($1,'{\"secret\":\"SYNTHETIC ROUTINE\"}')",[a.id]);
 await db.query("insert into public.gym_sessions values($1,now(),current_date,'{\"secret\":\"SYNTHETIC SESSION\"}')",[a.id]);
 const at=(await login(a)).access_token,bt=(await login(b)).access_token,ct=(await login(coach)).access_token,pt=(await login(pending)).access_token;
 const id=crypto.randomUUID();
 await deny(rpc(anonToken,"moti_pilot_my_reports"),"anonymous");
 for(const token of [at,bt,ct,pt]){await deny(rpc(token,"moti_pilot_summary"),"sports account summary");await deny(rpc(token,"moti_pilot_inbox",{page_offset:0}),"sports account inbox")}
 await deny(rpc(pt,"moti_pilot_submit",{report_category:"error",report_description:"Synthetic pending account",build_number:2026122923,request_id:crypto.randomUUID()}),"temporary password gate");
 assert.equal(await ok(rpc(at,"moti_pilot_reporting_ready"),"owner MFA still unconfigured"),false);
 await deny(rpc(at,"moti_pilot_submit",{report_category:"error",report_description:"Cannot send before owner MFA",build_number:2026122923,request_id:id}),"feedback unconfigured");
 const unauthorized=GymPilotAdmin.client(base,"public",fetcher);
 await assert.rejects(()=>unauthorized.login(a.email,pass),/no tiene acceso/);
 const passwordOnly=await login(owner);
 assert.equal(await ok(rpc(passwordOnly.access_token,"moti_pilot_owner_ready"),"owner readiness"),true);
 await deny(rpc(passwordOnly.access_token,"moti_pilot_summary"),"owner AAL1");
 const setup=GymPilotAdmin.client(base,"public",fetcher);
 assert.equal(await setup.beginSetup(passwordOnly.access_token),true);
 const updatedPass=pass+"changed";
 assert.equal(await setup.setPassword(updatedPass),true);
 let loginResult=await req(authBase,"/token?grant_type=password",{email:owner.email,password:updatedPass});
 assert.equal(loginResult.ok,true,"actual new password login");
 const svc=GymPilotAdmin.client(base,"public",fetcher);
 assert.equal((await svc.login(owner.email,updatedPass)).length,0);
 const abandoned=await svc.enroll();
 assert.ok(abandoned.id&&abandoned.secret);
 await svc.logout();
 assert.equal((await svc.login(owner.email,updatedPass)).length,0);
 const factor=await svc.enroll();
 assert.ok(factor.id&&factor.secret&&factor.id!==abandoned.id);
 const abandonedExists=await db.query("select count(*)::int as n from auth.mfa_factors where id=$1",[abandoned.id]);assert.equal(abandonedExists.rows[0].n,0);
 const summary=await svc.verify(factor.id,totp(factor.secret));
 assert.equal(summary.athletes,3);assert.equal(summary.coaches,1);assert.equal(summary.open_reports,0);assert.equal(summary.routine_assignments,1);
 assert.equal(await ok(rpc(at,"moti_pilot_reporting_ready"),"verified owner ready"),true);
 const feedback=GymFeedback.api({auth:{getSession:async()=>({data:{session:{access_token:at,user:{id:a.id}}}})}},base,"public",a.id,()=>true,fetcher);
 assert.equal(await feedback.submit("error","Synthetic report across the real API",id),id);
 assert.equal(await feedback.submit("error","Synthetic report across the real API",id),id);
 assert.equal((await feedback.list()).length,1);
 assert.deepEqual(await ok(rpc(bt,"moti_pilot_my_reports"),"other athlete"),[]);
 assert.deepEqual(await ok(rpc(ct,"moti_pilot_my_reports"),"coach own"),[]);
 await deny(rpc(ct,"moti_pilot_respond",{report_id:id,new_status:"resolved",reply:"unauthorized"}),"coach reply");
 assert.equal(await ok(rpc(ct,"moti_pilot_submit",{report_category:"suggestion",report_description:"Synthetic coach feedback",build_number:2026122923,request_id:crypto.randomUUID()}),"coach send").then(x=>typeof x),"string");

 const inbox=await svc.inbox(0);assert.equal(inbox.length,2);assert.ok(inbox.every(r=>!("sender_id" in r)));assert.ok(!JSON.stringify(inbox).includes("SYNTHETIC ROUTINE"));
 assert.equal(await svc.respond(id,"resolved","Synthetic response"),true);
 assert.equal((await feedback.list())[0].response,"Synthetic response");
 const s=await db.query("select s.aal::text as aal, f.status::text as status, f.factor_type::text as type from auth.sessions s join auth.mfa_factors f on f.id=s.factor_id where s.user_id=$1 and s.aal='aal2'",[owner.id]);assert.ok(s.rows.some(r=>r.aal==="aal2"&&r.status==="verified"&&r.type==="totp"),"real auth factor association");
 await svc.logout();await assert.rejects(()=>svc.summary(),/Inicia sesión/);
 const ownerAgain=GymPilotAdmin.client(base,"public",fetcher);const factors=await ownerAgain.login(owner.email,updatedPass);assert.equal(factors.length,1);
 await assert.rejects(()=>ownerAgain.enroll(),/Ya existe un autenticador verificado/);
 // A new challenge for the same factor must use a fresh TOTP period if replay protection applies.
 const remain=30000-(Date.now()%30000);await new Promise(r=>setTimeout(r,remain+1200));
 await ownerAgain.verify(factors[0].id,totp(factor.secret));
 await db.query("delete from moti_pilot_private.owner where user_id=$1",[owner.id]);await assert.rejects(()=>ownerAgain.summary());assert.equal(await ok(rpc(at,"moti_pilot_reporting_ready"),"owner revoked"),false);
 await ownerAgain.logout();
 await db.end();
 console.log("PASS: actual GoTrue password login + TOTP enrollment/challenge/re-login, signed JWT PostgREST RPC, negative auth, owner revocation, reporter isolation, audit/privacy, response.");
})().catch(e=>{console.error(e.stack);process.exit(1)})
