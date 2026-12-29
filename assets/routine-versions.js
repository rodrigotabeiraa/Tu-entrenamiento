// Stable exercise identities connect a routine version to a training record.
function gymRoutineCopy(value){return JSON.parse(JSON.stringify(value))}
function gymPlanExerciseId(exercise){return exercise?.planExerciseId||exercise?.id||null}
function gymMovementSignature(exercise){
  return JSON.stringify([exercise?.kind||"", (Array.isArray(exercise?.parts)?exercise.parts:[]).map(part=>[part?.kind||"",part?.label||""])]);
}
function sameGymMovement(a,b){return gymMovementSignature(a)===gymMovementSignature(b)}
function gymExerciseName(exercise){return String(exercise?.name||"").trim().toLocaleLowerCase("es")}
function gymLegacyExerciseKey(exercise){return gymExerciseName(exercise)+"|"+gymMovementSignature(exercise)}
function gymRoutineHash(text){
  let hash=2166136261;
  for(let i=0;i<text.length;i++){hash^=text.charCodeAt(i);hash=Math.imul(hash,16777619)}
  return (hash>>>0).toString(36);
}

function isGymRoutineExercise(exercise){
  return Boolean(exercise&&typeof exercise==="object"&&typeof exercise.name==="string"&&exercise.name.trim()&&
    Number.isInteger(exercise.sets)&&exercise.sets>=1&&exercise.sets<=30&&
    (typeof exercise.reps==="string"||typeof exercise.reps==="number")&&String(exercise.reps).trim()&&
    typeof exercise.kind==="string"&&exercise.kind.trim()&&Array.isArray(exercise.steps)&&
    exercise.steps.every(step=>typeof step==="string")&&
    (exercise.parts==null||(Array.isArray(exercise.parts)&&exercise.parts.every(part=>
      part&&typeof part.kind==="string"&&typeof part.label==="string"))));
}
// Preserve the original slot identifiers. The last three are new, never
// reassigned to historical sessions: visible 1/2/3/4/5/6 → stored 1/3/5/2/4/6.
const gymRoutineSlotIds=Object.freeze([1,3,5,2,4,6]);
function gymRoutineCount(plan){return Number.isInteger(plan?.sessionCount)&&plan.sessionCount>=1&&plan.sessionCount<=6?plan.sessionCount:3}
function gymRoutineSlots(plan){return gymRoutineSlotIds.slice(0,gymRoutineCount(plan))}
function gymCreateRoutine(name,count){
 if(!Number.isInteger(count)||count<1||count>6)throw Error("Selecciona entre 1 y 6 sesiones.");
 return {name,sessionCount:count,days:Object.fromEntries(gymRoutineSlotIds.map(d=>[d,[]]))};
}
function gymResizeRoutine(plan,count){
 const result=gymCreateRoutine(plan.name,count);
 for(const d of gymRoutineSlotIds){
  const exercises=plan.days?.[d]||[];
  if(!gymRoutineSlots(result).includes(d)&&exercises.length)throw Error("Quita o reorganiza los ejercicios de la sesión "+(gymRoutineSlotIds.indexOf(d)+1)+" antes de reducir la cantidad.");
  result.days[d]=gymRoutineCopy(exercises);
 }
 return normalizeGymRoutine({...gymRoutineCopy(plan),...result});
}
function isGymRoutinePlan(plan){
  if(!plan||typeof plan.name!=="string"||!plan.name.trim()||plan.name.length>60||!plan.days||typeof plan.days!=="object"||Array.isArray(plan.days))return false;
  const explicit=Object.hasOwn(plan,"sessionCount");
  if(explicit&&(!Number.isInteger(plan.sessionCount)||plan.sessionCount<1||plan.sessionCount>6))return false;
  const active=gymRoutineSlots(plan);
  if(Object.keys(plan.days).some(k=>!gymRoutineSlotIds.map(String).includes(k)))return false;
  // Legacy plans retain exactly their original three arrays and no metadata.
  return gymRoutineSlotIds.every(d=>{
   const values=plan.days[d],required=explicit||[1,3,5].includes(d);
   if(values===undefined)return !required;
   return Array.isArray(values)&&values.length<=30&&(active.includes(d)||values.length===0)&&values.every(isGymRoutineExercise);
  });
}
function normalizeGymRoutine(plan){
  if(!isGymRoutinePlan(plan))throw Error("La rutina tiene un formato no válido.");
  const result=gymRoutineCopy(plan),seen=new Set();
  result.days??={};
  for(const day of gymRoutineSlotIds.filter(d=>Object.hasOwn(result.days,d))){
    const exercises=Array.isArray(result.days[day])?result.days[day]:[];
    result.days[day]=exercises;
    exercises.forEach((exercise,index)=>{
      let id=exercise.id;
      if(typeof id!=="string"||!/^[a-zA-Z0-9_-]{1,100}$/.test(id)||seen.has(id)){
        const prefix="legacy-"+day+"-"+gymRoutineHash(gymLegacyExerciseKey(exercise));
        id=prefix+"-"+index;
        while(seen.has(id))id+="-x";
      }
      exercise.id=id;
      seen.add(id);
    });
  }
  return result;
}

function gymExerciseHasProgress(exercise){
  if(["comfortable","challenging","limit"].includes(exercise?.effortFeedback?.effort))return true;
  if((exercise.checks||[]).some(Boolean)||(exercise.checks||[]).length>exercise.sets)return true;
  const hasValue=values=>Array.isArray(values)&&values.some(value=>value!=null&&value!=="");
  return (Array.isArray(exercise.logs)?exercise.logs:[]).some(log=>hasValue(log?.reps)||
    (!exercise.routineInheritedOnly&&hasValue(log?.weights)));
}
function gymExpectedSeries(exercise){
  if(exercise.isExtra)return 0;
  const sets=Number(exercise.sets)||0;
  return exercise.routineRetired?(exercise.checks||[]).slice(0,sets).filter(Boolean).length:sets;
}

function gymHistoricalExercise(exercise,previous){
  const identity=gymPlanExerciseId(exercise);
  const exact=previous.filter(item=>sameGymMovement(item,exercise)&&identity&&gymPlanExerciseId(item)===identity);
  if(exact.length===1)return exact[0];
  if(exact.length>1)return null;
  const matches=previous.filter(item=>!item.isExtra&&!gymPlanExerciseId(item)&&gymLegacyExerciseKey(item)===gymLegacyExerciseKey(exercise));
  return matches.length===1?matches[0]:null;
}
function gymPlannedExercise(exercise,version){
  const fresh=gymRoutineCopy(exercise);
  for(const field of ["logs","checks","isExtra","routineRetired","routineTargetPreserved","routineInheritedOnly","priorWeights","planExerciseId","routineVersion","adaptiveFeedback","effortFeedback","alternativeFor"])delete fresh[field];
  return {...fresh,planExerciseId:exercise.id,routineVersion:version,checks:Array(exercise.sets).fill(false)};
}

// Reconcile only the currently opened week. Exercise IDs plus movement
// identity prevent logged weights being assigned to a different movement.
// An already-started exercise retains its original prescription for this
// session. Removed or replaced exercises with progress become read-only.
function reconcileGymRoutineSession(existing,planned,version){
  const previous=gymRoutineCopy(existing||[]),used=new Set(),next=[];
  const plannedLegacyCounts=new Map();
  for(const exercise of planned){
    const key=gymLegacyExerciseKey(exercise);
    plannedLegacyCounts.set(key,(plannedLegacyCounts.get(key)||0)+1);
  }
  for(const exercise of planned){
    let candidates=previous.map((item,index)=>({item,index})).filter(({item,index})=>
      !used.has(index)&&!item.isExtra&&gymPlanExerciseId(item)===exercise.id&&sameGymMovement(item,exercise));
    if(!candidates.length&&plannedLegacyCounts.get(gymLegacyExerciseKey(exercise))===1){
      candidates=previous.map((item,index)=>({item,index})).filter(({item,index})=>
        !used.has(index)&&!item.isExtra&&!gymPlanExerciseId(item)&&gymLegacyExerciseKey(item)===gymLegacyExerciseKey(exercise));
    }
    // Prefer an active copy; only reconnect an archived one if it is unique.
    const active=candidates.filter(({item})=>!item.routineRetired);
    const match=active.length===1?active[0]:active.length===0&&candidates.length===1?candidates[0]:null;
    if(!match){next.push(gymPlannedExercise(exercise,version));continue}
    used.add(match.index);
    if(!gymExerciseHasProgress(match.item)){
      // An inherited reference is not actual work; carry it only for the
      // same movement if the prescribed series count still fits.
      const fresh=gymPlannedExercise(exercise,version);
      if(match.item.routineInheritedOnly&&match.item.logs&&match.item.sets===exercise.sets){
        fresh.logs=gymRoutineCopy(match.item.logs);fresh.routineInheritedOnly=true;
      }
      next.push(fresh);
      continue;
    }
    const recorded=match.item;
    recorded.id=exercise.id;
    recorded.planExerciseId=exercise.id;
    recorded.routineVersion=version;
    delete recorded.routineRetired;
    if(recorded.sets!==exercise.sets||String(recorded.reps)!==String(exercise.reps)){
      recorded.routineTargetPreserved=true;
    }else delete recorded.routineTargetPreserved;
    next.push(recorded);
  }
  // Remaining entries are user-added extras or recorded work from a plan
  // that was removed or substituted. Keep them after active exercises.
  for(let i=0;i<previous.length;i++){
    if(used.has(i))continue;
    const exercise=previous[i];
    if(exercise.isExtra){next.push(exercise);continue}
    if(!gymExerciseHasProgress(exercise))continue;
    const originalId=gymPlanExerciseId(exercise);
    if(originalId)exercise.planExerciseId=originalId;
    if(!exercise.routineRetired){
      exercise.id="retired-"+gymRoutineHash(JSON.stringify([originalId,gymLegacyExerciseKey(exercise),exercise.routineVersion||0,i]));
    }
    exercise.routineRetired=true;
    delete exercise.routineTargetPreserved;
    next.push(exercise);
  }
  // Retired entries must have unique session IDs even after replacements.
  const ids=new Set();
  next.forEach((exercise,i)=>{
    if(!exercise.id||ids.has(exercise.id)){
      let id="session-"+gymRoutineHash(JSON.stringify([gymLegacyExerciseKey(exercise),i,exercise.routineVersion||0]));
      while(ids.has(id))id+="-x";
      exercise.id=id;
    }
    ids.add(exercise.id);
  });
  return next;
}
