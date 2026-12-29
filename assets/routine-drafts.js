// Local-only coach routine drafts. Cloud publishing retains its version CAS.
// The local revision also prevents a tab from replacing another tab's draft.
const GymRoutineDrafts=(()=>{
 const key=(coachId,athleteId)=>"gym-routine-draft-v1:"+coachId+":"+athleteId;
 function validVersion(v){return v===null||Number.isSafeInteger(v)&&v>=1}
 function read(storage,coachId,athleteId){
  if(!coachId||!athleteId)throw Error("No se encontró la cuenta vinculada.");
  const raw=storage.getItem(key(coachId,athleteId));if(raw===null)return null;
  const v=JSON.parse(raw);
  if(v?.type!=="gym-routine-draft-v1"||v.coachId!==coachId||v.athleteId!==athleteId||typeof v.revision!=="string"||!v.revision||
     !validVersion(v.baseVersion)||!isGymRoutinePlan(v.plan))throw Error("No se pudo leer el borrador anterior. Se conservará sin sobrescribir.");
  return {...v,plan:normalizeGymRoutine(v.plan)};
 }
 function write(storage,coachId,athleteId,baseVersion,plan,expectedRevision,makeId=()=>crypto.randomUUID()){
  if(!validVersion(baseVersion)||!isGymRoutinePlan(plan))throw Error("Completa los campos válidos antes de guardar el borrador local.");
  const current=read(storage,coachId,athleteId);
  if((current?.revision||null)!==(expectedRevision||null))throw Error("Otra pestaña cambió el borrador local. Descarga tus cambios para no perderlos.");
  const row={type:"gym-routine-draft-v1",coachId,athleteId,baseVersion,revision:makeId(),plan:normalizeGymRoutine(plan)};
  storage.setItem(key(coachId,athleteId),JSON.stringify(row));
  const verified=read(storage,coachId,athleteId);
  if(verified?.revision!==row.revision)throw Error("No se pudo verificar el guardado local. Descarga el borrador.");
  return verified;
 }
 function remove(storage,coachId,athleteId,expectedRevision){
  const current=read(storage,coachId,athleteId);
  if(!current)return true;
  if(current.revision!==expectedRevision)return false;
  storage.removeItem(key(coachId,athleteId));return true;
 }
 function canonical(value){
  if(Array.isArray(value))return value.map(canonical);
  if(value&&typeof value==="object")return Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])]));
  return value;
 }
 function resolve(saved,published){
  if(!saved)return {action:"published"};
  if(published?.plan&&JSON.stringify(canonical(normalizeGymRoutine(published.plan)))===JSON.stringify(canonical(saved.plan)))return {action:"already-published"};
  const current=published?Number(published.version):null;
  return {action:"restore",conflict:saved.baseVersion!==current,baseVersion:saved.baseVersion,plan:normalizeGymRoutine(saved.plan)};
 }
 return {key,read,write,remove,resolve};
})();
