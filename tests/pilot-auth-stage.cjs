// Disposable local stack only; never point this fixture at a hosted database.
const fs=require("fs"),{spawn}=require("child_process"),path=require("path"),{createRequire}=require("module");
const stage=process.env.MOTI_STAGE_DIR;
if(!stage||!path.isAbsolute(stage))throw Error("Set MOTI_STAGE_DIR to the disposable local staging directory.");
const {Client}=createRequire(path.join(stage,"package.json"))("pg");
const root=path.resolve(__dirname,"..");process.chdir(stage);
(async()=>{
const c=new Client({host:"127.0.0.1",port:55439,user:"postgres",database:"motitest2"});await c.connect();
const schema=`
create table public.gym_profiles(id uuid primary key references auth.users,role text,is_active boolean default true,created_at timestamptz default now());
create table public.gym_routines(profile_id uuid references public.gym_profiles, plan jsonb);
create table public.gym_sessions(profile_id uuid references public.gym_profiles,updated_at timestamptz,trained_on date,exercises jsonb);
grant usage on schema auth to authenticated,anon;
grant execute on function auth.uid(),auth.jwt() to authenticated,anon;
`;
await c.query(schema);
const existing=fs.readFileSync(root+"/supabase/migrations/20261229200444_gym_required_personal_password.sql","utf8").split("-- Sync is SECURITY DEFINER")[0].replace(/^begin;\s*/,"");
await c.query(existing);
await c.query(`
alter table public.gym_profiles enable row level security;
alter table public.gym_routines enable row level security;
alter table public.gym_sessions enable row level security;
create function public.gym_is_coach() returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.gym_profiles p where p.id=auth.uid() and p.role='coach') $$;
create policy profiles_read on public.gym_profiles for select to authenticated using (id=auth.uid() or public.gym_is_coach());
create policy routines_read on public.gym_routines for select to authenticated using (profile_id=auth.uid() or public.gym_is_coach());
create policy sessions_read on public.gym_sessions for select to authenticated using (profile_id=auth.uid() or public.gym_is_coach());
grant select on public.gym_profiles,public.gym_sessions,public.gym_routines to authenticated;
`);
await c.query(fs.readFileSync(root+"/supabase/proposals/pilot_admin_feedback.sql","utf8"));
await c.end();
const env={...process.env,PGRST_DB_URI:"postgres://authenticator@127.0.0.1:55439/motitest2?sslmode=disable",PGRST_DB_SCHEMAS:"public",PGRST_DB_ANON_ROLE:"anon",PGRST_SERVER_HOST:"127.0.0.1",PGRST_SERVER_PORT:"55441",PGRST_JWT_SECRET:fs.readFileSync("jwt.local","utf8")};
const log=fs.openSync("postgrest.log","a"),proc=spawn("./postgrest",[],{env,detached:true,stdio:["ignore",log,log]});fs.writeFileSync("postgrest.pid",String(proc.pid));proc.unref();
console.log("Candidate applied only in isolated PostgreSQL; PostgREST started");
})().catch(e=>{console.error(e.message);process.exit(1)})
