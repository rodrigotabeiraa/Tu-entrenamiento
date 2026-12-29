// Recovery accepts only the current athlete's own valid session snapshots.
// Existing cloud history is never automatically overwritten.
const GymRecovery=(()=>{
 function dateMs(value){
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
  const d=new Date(value+"T00:00:00Z");
  return Number.isNaN(d.getTime())||d.toISOString().slice(0,10)!==value?null:d.getTime();
 }
 function sessionSnapshot(session,athlete,week=session?.week){
  const start=dateMs(week);
  if(start===null||new Date(start).getUTCDay()!==1||!session||session.person!=null&&session.person!==athlete||
    session.week!=null&&session.week!==week||![1,3,5,2,4,6].includes(session.day)||!isGymReportSession(session)||
    !session.exercises.every(isGymRoutineExercise))return null;
  const date=session.date||([1,3,5].includes(session.day)?new Date(start+(session.day-1)*86400000).toISOString().slice(0,10):null);
  if(dateMs(date)===null)return null;
  return gymSessionSnapshot({...session,week,date});
 }
 function reportSnapshots(report,athlete){
  if(!isGymReport(report)||report.person!==athlete||report.sessions.length>6)throw Error("El respaldo no corresponde a tu cuenta o no tiene el formato válido.");
  const snapshots=report.sessions.map(s=>sessionSnapshot(s,athlete,report.week));
  if(snapshots.some(s=>!s)||new Set(snapshots.map(gymSessionSlot)).size!==snapshots.length)throw Error("El respaldo tiene sesiones inválidas o repetidas.");
  return snapshots;
 }
 function backupSnapshots(report,athlete,profileId){
  if(report?.type!=="gym-pending-v2")return reportSnapshots(report,athlete);
  if(report.profileId!==profileId||report.person!==athlete||!Array.isArray(report.pending)||report.pending.length>1000)
   throw Error("El respaldo de cambios pendientes no corresponde a tu cuenta o no es válido.");
  const latest=new Map();
  for(const entry of report.pending){
   const snapshot=sessionSnapshot(entry?.local,athlete);
   if(!snapshot)throw Error("El respaldo contiene una sesión inválida.");
   latest.set(gymSessionSlot(snapshot),snapshot);
  }
  return [...latest.values()];
 }
 const checked=s=>s?.exercises?.reduce((n,e)=>n+(e.checks||[]).filter(x=>x===true).length,0)||0;
 function legacyCandidates({legacy,athlete,remote,pending=[],seen={},alreadyMigrated=false}){
  const candidates=[],reviewed={...seen},deferred=[];
  for(const old of Object.values(legacy||{})){
   if(old?.person!==athlete)continue;
   const snapshot=sessionSnapshot(old,athlete);
   if(!snapshot)continue;
   const slot=gymSessionSlot(snapshot),serialized=JSON.stringify(snapshot);
   // Scope the marker to the exact old record and revision. A later edit
   // from an older tab is eligible again, even after the first migration.
   const fingerprint=String(old.updatedAt||"")+"|"+serialized.length+"|"+gymRoutineHash(serialized);
   if(reviewed[slot]===fingerprint)continue;
   const row=remote.get(slot),cloud=gymSessionFromRow(row);
   const localPending=pending.filter(entry=>gymSessionSlot(entry.local)===slot);
   if(gymSessionEqual(snapshot,cloud)||localPending.some(e=>gymSessionEqual(e.local,snapshot)&&e.durable)){
    reviewed[slot]=fingerprint;continue;
   }
   if(localPending.length){deferred.push({slot,snapshot});continue;}
   const newer=Date.parse(old.updatedAt)>Date.parse(row?.updated_at);
   // A client without a trustworthy clock can still retain additional
   // completed series. Such a mismatch must be reviewed, never auto-merged
   // against an existing cloud row without a known common ancestor.
   if(!alreadyMigrated||!row||newer||checked(snapshot)>checked(cloud)){
    candidates.push({slot,snapshot,fingerprint});
   }
  }
  return {candidates,reviewed,deferred};
 }
 function queueReport(snapshots,ctx){
  let added=0,identical=0,deferred=0;
  for(const snapshot of snapshots){
   const slot=gymSessionSlot(snapshot),pending=ctx.queue.list().filter(entry=>gymSessionSlot(entry.local)===slot);
   if(gymSessionEqual(snapshot,gymSessionFromRow(ctx.remote.get(slot)))||pending.some(e=>gymSessionEqual(e.local,snapshot))){identical++;continue}
   if(pending.length){deferred++;continue}
   // With a NULL base a different existing cloud row becomes an explicit
   // conflict. The athlete must choose after seeing both versions.
   const entry=ctx.queue.enqueue(null,snapshot);
   if(entry)added++;
  }
  return {added,identical,deferred};
 }
 return {sessionSnapshot,reportSnapshots,backupSnapshots,legacyCandidates,queueReport,checked};
})();
