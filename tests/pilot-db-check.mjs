// Isolated PostgreSQL/WASM test; requires @electric-sql/pglite in a temporary directory.
// No real data, no network connection to Supabase, no dependency in the application.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
const root=fileURLToPath(new URL("../",import.meta.url));
const modulePath=process.env.MOTI_PGLITE_MODULE;
if(!modulePath)throw Error("Set MOTI_PGLITE_MODULE to the installed PGlite entry point.");
const {PGlite}=await import(pathToFileURL(modulePath));
const db=new PGlite();
try{
 await db.exec(`
 create role anon; create role authenticated;
 create schema auth;
 create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
 create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
 create table auth.users(id uuid primary key,email_confirmed_at timestamptz,is_anonymous boolean,banned_until timestamptz,last_sign_in_at timestamptz,raw_app_meta_data jsonb default '{}');
 create table auth.mfa_factors(id uuid primary key,user_id uuid references auth.users, status text,factor_type text);
 create table auth.sessions(id uuid primary key,user_id uuid references auth.users,aal text,factor_id uuid,not_after timestamptz,created_at timestamptz default now());
 create table public.gym_profiles(id uuid primary key references auth.users,role text,is_active boolean,created_at timestamptz default now());
 create table public.gym_routines(profile_id uuid references public.gym_profiles, plan jsonb);
 create table public.gym_sessions(profile_id uuid references public.gym_profiles,updated_at timestamptz,trained_on date,exercises jsonb);
 grant usage on schema auth to authenticated,anon;
 grant execute on function auth.uid(),auth.jwt() to authenticated,anon;
 `);
 const existing=fs.readFileSync(path.join(root,"supabase/migrations/20261229200444_gym_required_personal_password.sql"),"utf8").split("-- Sync is SECURITY DEFINER")[0].replace(/^begin;\s*/,"");
 await db.exec(existing);
 await db.exec(fs.readFileSync(path.join(root,"supabase/proposals/pilot_admin_feedback.sql"),"utf8"));
 const uid=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0"), sid=n=>uid(n+100), rid=n=>uid(n+200), factor=uid(300);
 for(let n=1;n<=5;n++){
  await db.query("insert into auth.users(id,email_confirmed_at,is_anonymous,last_sign_in_at) values($1,now(),false,now())",[uid(n)]);
  await db.query("insert into auth.sessions(id,user_id,aal) values($1,$2,'aal1')",[sid(n),uid(n)]);
 }
 for(const [n,role] of [[1,"athlete"],[2,"athlete"],[3,"coach"],[5,"athlete"]])await db.query("insert into public.gym_profiles(id,role,is_active) values($1,$2,true)",[uid(n),role]);
 await db.query("update auth.users set raw_app_meta_data='{\"gym_password_change_required\":true}' where id=$1",[uid(5)]);
 await db.query("insert into moti_pilot_private.owner(user_id) values($1)",[uid(4)]);
 await db.query("insert into auth.mfa_factors values($1,$2,'verified','totp')",[factor,uid(4)]);
 await db.query("update auth.sessions set factor_id=$1,aal='aal2' where id=$2",[factor,sid(4)]);
 await db.query("insert into public.gym_routines values($1,'{\"secret\":\"private routine\"}')",[uid(1)]);
 await db.query("insert into public.gym_sessions values($1,now(),current_date,'{\"secret\":\"private exercise\"}')",[uid(1)]);
 async function identity(n,aal="aal1"){
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claims',$1,false)",[n?JSON.stringify({sub:uid(n),session_id:sid(n),aal}):"{}"]);
  await db.exec(n?"set role authenticated":"set role anon");
 }
 const one=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
 const deny=async(sql,args=[])=>assert.rejects(()=>db.query(sql,args));
 const send=(n,body="Synthetic report for permissions")=>one("select public.moti_pilot_submit('error',$1,2026122923,$2)",[body,rid(n)]);
 const mine=()=>one("select public.moti_pilot_my_reports()");
 await identity(null);await deny("select public.moti_pilot_my_reports()");
 await identity(1);assert.equal(await one("select public.moti_pilot_reporting_ready()"),true);assert.equal(await send(1),rid(1));assert.equal(await send(1),rid(1));
 assert.equal((await mine()).length,1);await deny("select public.moti_pilot_summary()");
 await deny("select * from moti_pilot_private.feedback");
 await deny("insert into moti_pilot_private.owner(user_id) values($1)",[uid(1)]);
 await deny("select public.moti_pilot_respond($1,'resolved','bad')",[rid(1)]);
 await deny("select public.moti_pilot_inbox(0)");
 await deny("select public.moti_pilot_submit('error','short',2026122923,$1)",[rid(99)]);
 await identity(2);assert.equal((await mine()).length,0);await send(2);
 await identity(3,"aal2");assert.equal(await one("select public.moti_pilot_owner_ready()"),false);await deny("select public.moti_pilot_summary()");await send(3);assert.equal((await mine()).length,1);
 await identity(5);await deny("select public.moti_pilot_my_reports()");await deny("select public.moti_pilot_submit('error','Synthetic blocked report',2026122923,$1)",[rid(5)]);
 await identity(4);assert.equal(await one("select public.moti_pilot_owner_ready()"),true);await deny("select public.moti_pilot_summary()");
 await identity(4,"aal2");const summary=await one("select public.moti_pilot_summary()");
 assert.equal(summary.athletes,3);assert.equal(summary.coaches,1);assert.equal(summary.open_reports,3);assert.equal(summary.routine_assignments,1);assert.ok(!JSON.stringify(summary).includes("secret"));
 const inbox=await one("select public.moti_pilot_inbox(0)");assert.equal(inbox.length,3);assert.ok(inbox.every(x=>!("sender_id" in x)));assert.ok(!JSON.stringify(inbox).includes("private exercise"));
 assert.equal(await one("select public.moti_pilot_respond($1,'resolved','Synthetic response')",[rid(1)]),true);
 await deny("select public.moti_pilot_my_reports()");await deny("select * from moti_pilot_private.audit");
 await identity(1);assert.equal((await mine())[0].response,"Synthetic response");assert.equal((await mine())[0].status,"resolved");
 for(let n=10;n<=18;n++)await send(n);await deny("select public.moti_pilot_submit('error','Too many reports today',2026122923,$1)",[rid(19)]);assert.equal((await mine()).length,10);
 await db.exec("reset role");
 assert.equal(await one("select count(*)::int from moti_pilot_private.audit"),3);
 await db.query("update auth.mfa_factors set status='unverified' where id=$1",[factor]);
 await identity(4,"aal2");await deny("select public.moti_pilot_summary()");
 await db.exec("reset role");await db.query("update auth.mfa_factors set status='verified' where id=$1",[factor]);
 await db.query("delete from auth.sessions where id=$1",[sid(4)]);await identity(4,"aal2");await deny("select public.moti_pilot_summary()");
 await db.exec("reset role");await db.query("delete from moti_pilot_private.owner");await identity(1);assert.equal(await one("select public.moti_pilot_reporting_ready()"),false);await deny("select public.moti_pilot_submit('error','Support is not enabled yet',2026122923,$1)",[rid(22)]);assert.equal((await mine()).length,10);
 await db.exec("reset role");assert.equal(await one("select plan->>'secret' from public.gym_routines"),"private routine");
 assert.equal(await one("select exercises->>'secret' from public.gym_sessions"),"private exercise");
 console.log("PASS: PostgreSQL synthetic permissions, MFA, revoked sessions, isolation, idempotency, limits, audit and preservation.");
}finally{await db.close()}
