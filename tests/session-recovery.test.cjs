const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const root=path.resolve(__dirname,"..");
const ctx=vm.createContext({URL});
for(const file of ["routine-versions","report-validation","session-sync","session-recovery","app-update"])
 vm.runInContext(fs.readFileSync(path.join(root,"assets",file+".js"),"utf8"),ctx);
const {recovery,update}=vm.runInContext("({recovery:GymRecovery,update:GymAppUpdate})",ctx);
const {gymSessionSnapshot,gymSessionSlot,gymSessionEqual,syncGymSessionEntry}=ctx;
const session={person:"athlete",week:"2026-12-28",day:3,date:"2026-12-29",updatedAt:"2026-12-29T10:00:00Z",
 exercises:[{id:"test",name:"Press",kind:"chest",steps:[],sets:2,reps:12,checks:[true,true]}]};
const report={type:"gym-report-v3",person:"athlete",name:"Atleta",week:session.week,sessions:[session]};
const slot=gymSessionSlot(session);
const snap=gymSessionSnapshot(session);
const cloud={week_start:snap.week,training_day:snap.day,trained_on:snap.date,
 exercises:[{...snap.exercises[0],checks:[false,false]}],updated_at:"2026-12-29T09:00:00Z"};
const remote=new Map([[slot,cloud]]);
const legacy={old:session};
test("valid own weekly reports are portable; invalid, repeated and foreign reports are rejected",()=>{
 const result=recovery.backupSnapshots(report,"athlete","test-account");
 assert.equal(result.length,1);
 assert.ok(gymSessionEqual(result[0],snap));
 assert.throws(()=>recovery.backupSnapshots(report,"another","test-account"));
 assert.throws(()=>recovery.reportSnapshots({...report,sessions:[session,session]},"athlete"));
 assert.throws(()=>recovery.reportSnapshots({...report,sessions:[{...session,date:"2026-02-30"}]},"athlete"));
 assert.throws(()=>recovery.reportSnapshots({...report,sessions:[{...session,exercises:[{...session.exercises[0],checks:[1]}]}]},"athlete"));
});
test("pending backup binds to immutable profile and keeps last snapshot for a session",()=>{
 const report={type:"gym-pending-v2",person:"athlete",profileId:"test-account",pending:[{local:{...snap,exercises:cloud.exercises}},{local:snap}]};
 const result=recovery.backupSnapshots(report,"athlete","test-account");
 assert.equal(result.length,1);
 assert.ok(gymSessionEqual(result[0],snap));
 assert.throws(()=>recovery.backupSnapshots(report,"athlete","another-account"));
});
test("later edits from obsolete tabs are recovered even after migration ran",()=>{
 const result=recovery.legacyCandidates({legacy,athlete:"athlete",remote,alreadyMigrated:true});
 assert.equal(result.candidates.length,1);
 assert.ok(gymSessionEqual(result.candidates[0].snapshot,snap));
 const seen={[slot]:result.candidates[0].fingerprint};
 assert.equal(recovery.legacyCandidates({legacy,athlete:"athlete",remote,seen,alreadyMigrated:true}).candidates.length,0);
 const modified={...session,updatedAt:"2026-12-29T11:00:00Z"};
 assert.equal(recovery.legacyCandidates({legacy:{old:modified},athlete:"athlete",remote,seen,alreadyMigrated:true}).candidates.length,1);
});
test("previous legacy version never clobbers a different pending outbox",()=>{
 const pending=[{local:{...snap,exercises:cloud.exercises},durable:true}];
 const result=recovery.legacyCandidates({legacy,athlete:"athlete",remote,pending,alreadyMigrated:true});
 assert.equal(result.candidates.length,0);
 assert.equal(result.deferred.length,1);
});
test("recovering against changed cloud history requires review, not an automatic overwrite",async()=>{
 const entries=[];
 const harness={remote,queue:{list:()=>entries,enqueue:(base,local)=>{const entry={base,local};entries.push(entry);return entry}}};
 assert.equal(recovery.queueReport([snap],harness).added,1);
 assert.equal(entries[0].base,null);
 assert.equal(recovery.queueReport([snap],harness).identical,1);
 let writes=0;
 const result=await syncGymSessionEntry(entries[0],cloud,async()=>{writes++});
 assert.equal(result.status,"conflict");
 assert.equal(writes,0);
});
test("only newer valid releases are announced; offline checks do not redirect",async()=>{
 assert.ok(update.isNewer({build:update.BUILD+1}));
 assert.equal(update.isNewer({build:update.BUILD}),false);
 assert.equal(update.isNewer({build:"9999999999"}),false);
 assert.equal(await update.check(async()=>{throw Error("offline")}),false);
 assert.equal(await update.check(async(url,options)=>{
  assert.match(url,/^app-version\.json\?t=/);
  assert.equal(options.cache,"no-store");
  return {ok:true,json:async()=>({build:update.BUILD+1})};
 }),true);
 assert.equal(new URL(update.reloadUrl("https://example.com/app/?x=1")).searchParams.get("x"),"1");
 assert.equal(JSON.parse(fs.readFileSync(path.join(root,"app-version.json"))).build,update.BUILD);
});
