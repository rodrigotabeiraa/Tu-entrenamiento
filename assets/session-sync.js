// Session snapshots exclude the local timestamp and UI-only reference labels.
// A server timestamp is used exclusively as the compare-and-swap revision.
function gymSessionSnapshot(session) {
  if (!session) return null;
  return {
    week:session.week, day:Number(session.day), date:session.date,
    exercises:JSON.parse(JSON.stringify(session.exercises || [])).map(exercise=>{
      if(exercise&&typeof exercise==="object")delete exercise.priorWeights;
      return exercise;
    })
  };
}

function gymSessionEqual(a,b) {
  if (a === b) return true;
  if (a == null || b == null || typeof a !== typeof b) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length &&
      a.every((item,index)=>gymSessionEqual(item,b[index]));
  }
  if (typeof a !== "object") return false;
  const ak=Object.keys(a).sort(),bk=Object.keys(b).sort();
  return ak.length === bk.length && ak.every((key,index)=>
    key === bk[index] && gymSessionEqual(a[key],b[key]));
}

function gymExerciseIdentity(exercise) {
  return exercise?.id || JSON.stringify([exercise?.name,exercise?.kind,Boolean(exercise?.isExtra)]);
}

// Three-way merging: an unchanged value never overwrites an edit on the
// other device. Structural changes that cannot be aligned are conflicts.
function mergeGymSession(base,local,remote) {
  const conflicts=[];
  const isObject=value=>value !== null && typeof value === "object" && !Array.isArray(value);
  function merge(before,mine,theirs,path) {
    if (gymSessionEqual(mine,theirs)) return mine;
    if (gymSessionEqual(before,mine)) return theirs;
    if (gymSessionEqual(before,theirs)) return mine;
    const field=path.at(-1);
    if (Array.isArray(mine) && Array.isArray(theirs) &&
        (Array.isArray(before) || (before == null && ["logs","weights","reps","weightNoReference"].includes(field)))) {
      const original=before || [];
      const flexible=["logs","weights","reps","weightNoReference"].includes(field);
      const sameLength=mine.length === original.length && theirs.length === original.length;
      const safeLengths=sameLength || (flexible && mine.length>=original.length && theirs.length>=original.length);
      const sameExercises=field!=="exercises" || (sameLength &&
        original.every((ex,i)=>gymExerciseIdentity(ex)===gymExerciseIdentity(mine[i]) &&
                               gymExerciseIdentity(ex)===gymExerciseIdentity(theirs[i])));
      if (safeLengths && sameExercises) {
        return Array.from({length:Math.max(original.length,mine.length,theirs.length)},(_,i)=>{
          // JSON represents unfilled array entries as null.
          const normalize=value=>flexible && value===null?undefined:value;
          return merge(normalize(original[i]),normalize(mine[i]),normalize(theirs[i]),[...path,i]) ?? null;
        });
      }
    } else if (isObject(mine) && isObject(theirs) && (isObject(before) || (before == null && path.length > 0))) {
      const original=before || {};
      const result={};
      for (const key of new Set([...Object.keys(original),...Object.keys(mine),...Object.keys(theirs)])) {
        // Avoid special object prototype keys when reconstructing JSON.
        const own=(obj,k)=>Object.hasOwn(obj,k)?obj[k]:undefined;
        const value=merge(own(original,key),own(mine,key),own(theirs,key),[...path,key]);
        if (value !== undefined) Object.defineProperty(result,key,{value,enumerable:true,writable:true,configurable:true});
      }
      return result;
    }
    conflicts.push(path.join(".") || "sesión");
    return mine;
  }
  const merged=merge(base,local,remote,[]);
  return {value:merged,conflicts};
}

function gymSessionSlot(session) {
  return session.week+"|"+session.day;
}

function gymSessionFromRow(row) {
  return row?gymSessionSnapshot({week:row.week_start,day:row.training_day,date:row.trained_on,exercises:row.exercises}):null;
}

// Each pending save is stored under the immutable account UUID. A unique
// operation ID and version protect newer local edits from late acknowledgments.
function createGymSessionOutbox(profileId,storage,makeId=()=>crypto.randomUUID(),now=()=>Date.now()) {
  const prefix="gym-session-outbox-v1:"+profileId+":";
  const lastBySlot=new Map(),volatile=new Map(),claimed=new Set();
  let lastCreatedAt=0;
  function readEntry(key) {
    try { const raw=storage.getItem(key);return raw?JSON.parse(raw):null; }
    catch { return null; }
  }
  function list() {
    const entries=new Map(volatile);
    try {
      for (let i=0;i<storage.length;i++) {
        const key=storage.key(i);
        if (!key?.startsWith(prefix)) continue;
        const entry=readEntry(key);
        if (entry?.id && entry?.version && entry?.local && entry.profileId===profileId && !entries.has(key))
          entries.set(key,{...entry,key,durable:true});
      }
    } catch {}
    return [...entries.values()].sort((a,b)=>a.createdAt-b.createdAt || a.id.localeCompare(b.id));
  }
  function storeEntry(entry) {
    try {
      storage.setItem(entry.key,JSON.stringify({
        id:entry.id,version:entry.version,profileId,base:entry.base,local:entry.local,
        createdAt:entry.createdAt,claimed:entry.claimed
      }));
      volatile.delete(entry.key);
      return {...entry,durable:true};
    } catch {
      const pending={...entry,durable:false};
      volatile.set(entry.key,pending);
      return pending;
    }
  }
  function enqueue(base,local) {
    if (gymSessionEqual(base,local)) return null;
    const slot=gymSessionSlot(local),previousKey=lastBySlot.get(slot);
    const previous=previousKey?(volatile.get(previousKey)||readEntry(previousKey)):null;
    // Coalesce only our own unsent operation, using a NEW key. Never
    // overwrite a queued operation another browser tab might be reading.
    const coalesce=previous && !claimed.has(previousKey) && gymSessionEqual(previous.local,base);
    const id=makeId(),key=prefix+id;
    const createdAt=coalesce?previous.createdAt:Math.max(now(),lastCreatedAt+1);
    lastCreatedAt=Math.max(lastCreatedAt,createdAt);
    let entry=storeEntry({id,key,version:makeId(),profileId,base:coalesce?previous.base:base,local,
      createdAt,claimed:false});
    if(coalesce&&entry.durable){
      acknowledge({...previous,key:previousKey});
    }else if(coalesce){
      // The old operation is still queued. Keep the new operation's base
      // equal to the preceding edit rather than the earlier cloud version.
      entry=storeEntry({...entry,base,createdAt:++lastCreatedAt});
    }
    lastBySlot.set(slot,key);
    return entry;
  }
  function claim(entry) {
    const current=volatile.get(entry.key)||readEntry(entry.key);
    if (!current || current.version!==entry.version) return null;
    claimed.add(entry.key);
    return {...entry};
  }
  function acknowledge(entry) {
    const memory=volatile.get(entry.key),stored=readEntry(entry.key);
    if (memory && memory.version!==entry.version) return false;
    if (stored && stored.version!==entry.version) return false;
    try { storage.removeItem(entry.key); }
    catch { if(!memory||stored)return false; }
    volatile.delete(entry.key);
    claimed.delete(entry.key);
    return true;
  }
  function ensureDurable() {
    for (const entry of [...volatile.values()]) storeEntry(entry);
    return !volatile.size;
  }
  function archive(slot,local,remote,pending=[]) {
    const key="gym-session-conflict-v1:"+profileId+":"+slot+":"+makeId();
    storage.setItem(key,JSON.stringify({slot,local,remote,pending,savedAt:new Date(now()).toISOString()}));
    return key;
  }
  return {list,enqueue,claim,acknowledge,ensureDurable,archive,hasVolatile:()=>volatile.size>0,prefix};
}

// Stable ordering and small pages avoid PostgREST's default result limit.
async function loadGymSessionPages(client,profileId,pageSize=100) {
  const rows=[];
  for (let offset=0;;offset+=pageSize) {
    let query=client.from("gym_sessions")
      .select("profile_id,week_start,training_day,trained_on,exercises,updated_at");
    if(profileId)query=query.eq("profile_id",profileId);
    const {data,error}=await query.order("week_start",{ascending:false}).order("training_day")
      .order("profile_id").page(offset,pageSize);
    if (error) throw error;
    rows.push(...(data||[]));
    if (!data || data.length<pageSize) return rows;
  }
}

// Retry an atomic compare-and-swap when another device modifies the row.
async function syncGymSessionEntry(entry,initialRow,write,maxAttempts=4) {
  let row=initialRow;
  for (let attempt=0;attempt<maxAttempts;attempt++) {
    const remote=gymSessionFromRow(row);
    const result=mergeGymSession(entry.base,entry.local,remote);
    if (result.conflicts.length) return {status:"conflict",row,paths:result.conflicts};
    if (gymSessionEqual(result.value,remote)) return {status:"ok",row};
    const response=await write(result.value,row?.updated_at||null);
    if (response.status==="ok") return response;
    if (response.status!=="conflict") throw Error("No se pudo sincronizar la sesión.");
    row=response.row;
  }
  return {status:"retry"};
}
