// Run against disposable PGlite only; never connects to a live project.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
const root=fileURLToPath(new URL("../",import.meta.url)),modulePath=process.env.MOTI_PGLITE_MODULE;
if(!modulePath)throw Error("Set MOTI_PGLITE_MODULE to the installed PGlite entry point.");
const {PGlite}=await import(pathToFileURL(modulePath));
const db=new PGlite();
try{
 await db.exec(`
 create role anon; create role authenticated;
 create schema auth;
 create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
 create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
 create table auth.users(id uuid primary key,email_confirmed_at timestamptz,is_anonymous boolean,banned_until timestamptz,last_sign_in_at timestamptz,raw_app_meta_data jsonb default '{}',email text);
 create table auth.mfa_factors(id uuid primary key,user_id uuid references auth.users, status text,factor_type text);
 create table auth.sessions(id uuid primary key,user_id uuid references auth.users,aal text,factor_id uuid,not_after timestamptz,created_at timestamptz default now());
 create table public.gym_profiles(id uuid primary key references auth.users,display_name text not null,role text,is_active boolean,created_at timestamptz default now());
 create table public.gym_routines(profile_id uuid references public.gym_profiles, plan jsonb);
 create table public.gym_sessions(profile_id uuid references public.gym_profiles,updated_at timestamptz,trained_on date,exercises jsonb);
 grant usage on schema auth to authenticated,anon;
 grant execute on function auth.uid(),auth.jwt() to authenticated,anon;
 alter table public.gym_profiles enable row level security;
 grant select on public.gym_profiles to authenticated;
 create policy profiles_read_self on public.gym_profiles for select to authenticated using (id=auth.uid());
 `);
 const existing=fs.readFileSync(path.join(root,"supabase/migrations/20261229200444_gym_required_personal_password.sql"),"utf8").split("-- Sync is SECURITY DEFINER")[0].replace(/^begin;\s*/,"");
 await db.exec(existing);
 await db.exec(fs.readFileSync(path.join(root,"supabase/migrations/20261230011917_gym_moti_pilot_admin_feedback.sql"),"utf8"));
 const uid=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0"),sid=n=>uid(n+100),rid=n=>uid(n+200),factor=uid(300);
 const names={1:"Atleta anterior",2:"Atleta que autoriza <b>texto</b>",3:"Profe que autoriza",5:"Atleta temporal",6:"Atleta inactivo"};
 for(let n=1;n<=6;n++){
  await db.query("insert into auth.users(id,email_confirmed_at,is_anonymous,last_sign_in_at,email) values($1,now(),false,now(),$2)",[uid(n),"individual"+n+"@example.invalid"]);
  await db.query("insert into auth.sessions(id,user_id,aal) values($1,$2,'aal1')",[sid(n),uid(n)]);
 }
 for(const [n,role] of [[1,"athlete"],[2,"athlete"],[3,"coach"],[5,"athlete"],[6,"athlete"]])await db.query("insert into public.gym_profiles(id,display_name,role,is_active) values($1,$2,$3,$4)",[uid(n),names[n],role,n!==6]);
 await db.query("update auth.users set raw_app_meta_data='{\"gym_password_change_required\":true}' where id=$1",[uid(5)]);
 await db.query("insert into moti_pilot_private.owner(user_id) values($1)",[uid(4)]);
 await db.query("insert into auth.mfa_factors values($1,$2,'verified','totp')",[factor,uid(4)]);
 await db.query("update auth.sessions set factor_id=$1,aal='aal2' where id=$2",[factor,sid(4)]);
 await db.query("insert into public.gym_routines values($1,'{\"secret\":\"private routine fixture\"}')",[uid(1)]);
 await db.query("insert into public.gym_sessions values($1,now(),current_date,'{\"secret\":\"private exercise fixture\"}')",[uid(1)]);
 async function identity(n,aal="aal1"){
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claims',$1,false)",[n?JSON.stringify({sub:uid(n),session_id:sid(n),aal}):"{}"]);
  await db.exec(n?"set role authenticated":"set role anon");
 }
 const one=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
 const deny=async(sql,args=[])=>assert.rejects(()=>db.query(sql,args));
 const send=(n,named=false)=>one("select public."+(named?"moti_pilot_submit_named":"moti_pilot_submit")+"('question','Synthetic feedback only',2027010226,$1)",[rid(n)]);
 const mine=()=>one("select public.moti_pilot_my_reports()");
 const inbox=()=>one("select public.moti_pilot_inbox(0)");
 const row=(all,n)=>all.find(r=>r.id===rid(n));
 // A real legacy submission exists before the additive migration.
 await identity(1);await send(1);
 await identity(4,"aal2");await one("select public.moti_pilot_respond($1,'resolved','Respuesta anterior')",[rid(1)]);
 await db.exec("reset role");
 await db.exec(fs.readFileSync(path.join(root,"supabase/migrations/20270102125015_moti_feedback_sender_name.sql"),"utf8"));
 await identity(4,"aal2");const legacy=row(await inbox(),1);assert.equal(legacy.sender_name,null);assert.equal(legacy.response,"Respuesta anterior");assert.equal(legacy.status,"resolved");
 // Legacy API and current named API share the same idempotency and quota.
 await identity(1);assert.equal(await send(1,true),rid(1));assert.equal(row(await mine(),1).share_sender_name,false,"retry must never identify a prior report");
 await send(10,false);
 await identity(2);await send(2,true);assert.equal(await send(2,false),rid(2));assert.equal((await mine()).length,1);
 assert.equal(row(await mine(),2).share_sender_name,true);assert.ok(!("sender_name" in row(await mine(),2)));
 await send(20,false);
 await deny("select public.moti_pilot_inbox(0)");await deny("select * from moti_pilot_private.feedback");
 await deny("select public.moti_pilot_submit_named('error','Synthetic invalid request',2027010226,$1)",[rid(1)]);
 await identity(3,"aal2");await send(3,true);await deny("select public.moti_pilot_inbox(0)");
 for(const n of [5,6,null]){await identity(n);await deny("select public.moti_pilot_submit_named('error','Synthetic forbidden feedback',2027010226,$1)",[rid(99)])}
 await identity(4);await deny("select public.moti_pilot_inbox(0)");await deny("select public.moti_pilot_submit_named('error','Owner cannot submit',2027010226,$1)",[rid(99)]);
 await identity(4,"aal2");let rows=await inbox();
 assert.equal(row(rows,1).sender_name,null);assert.equal(row(rows,10).sender_name,null);assert.equal(row(rows,20).sender_name,null);
 assert.equal(row(rows,2).sender_name,names[2]);assert.equal(row(rows,3).sender_name,names[3]);assert.equal(row(rows,3).sender_role,"coach");
 assert.ok(rows.every(r=>!Object.hasOwn(r,"sender_id")&&!Object.hasOwn(r,"email")));
 assert.doesNotMatch(JSON.stringify(rows),/example\.invalid|private routine fixture|private exercise fixture|Atleta anterior/);
 await deny("select * from moti_pilot_private.feedback");await deny("select public.moti_pilot_my_reports()");
 await one("select public.moti_pilot_respond($1,'reviewing','Respuesta a nombre autorizado')",[rid(2)]);
 await identity(2);assert.equal(row(await mine(),2).response,"Respuesta a nombre autorizado");assert.ok(!row(await mine(),1));
 for(let n=21;n<=28;n++)await send(n,n%2===0);assert.equal((await mine()).length,10);
 await deny("select public.moti_pilot_submit_named('error','Synthetic rate limit',2027010226,$1)",[rid(29)]);
 await deny("select public.moti_pilot_submit('error','Synthetic rate limit',2027010226,$1)",[rid(29)]);
 // Names are derived from an extant profile, not duplicated as historical PII.
 await db.exec("reset role");await db.query("update public.gym_profiles set display_name='Nombre actualizado' where id=$1",[uid(2)]);
 await identity(4,"aal2");assert.equal(row(await inbox(),2).sender_name,"Nombre actualizado");
 await db.exec("reset role");await db.query("delete from public.gym_profiles where id=$1",[uid(2)]);
 await identity(4,"aal2");assert.equal(row(await inbox(),2).sender_name,null);
 await db.exec("reset role");await db.query("update auth.mfa_factors set status='unverified' where id=$1",[factor]);
 await identity(4,"aal2");await deny("select public.moti_pilot_inbox(0)");
 await db.exec("reset role");await db.query("update auth.mfa_factors set status='verified' where id=$1",[factor]);
 await identity(4,"aal2");assert.equal(row(await inbox(),3).sender_name,names[3]);
 await db.exec("reset role");
 assert.equal(await one("select count(*)::int from moti_pilot_private.audit where action='inbox'"),5);
 assert.equal(await one("select plan->>'secret' from public.gym_routines"),"private routine fixture");
 assert.equal(await one("select exercises->>'secret' from public.gym_sessions"),"private exercise fixture");
 // Recovery hides names without deleting reports or consent.
 await db.exec(fs.readFileSync(path.join(root,"supabase/proposals/rollback_moti_feedback_sender_name.sql"),"utf8"));
 await identity(4,"aal2");assert.ok(!(Object.hasOwn(row(await inbox(),3),"sender_name")));
 await db.exec("reset role");assert.equal(await one("select share_sender_name from moti_pilot_private.feedback where id=$1",[rid(3)]),true);
 console.log("PASS: named-feedback migration, legacy privacy, named/anonymous idempotency and quota, MFA, roles, name removal, audit, rollback.");
}finally{await db.close()}
