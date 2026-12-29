const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const path=require("node:path");

const ctx=vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname,"../assets/session-sync.js"),"utf8"),ctx);
const {gymSessionSnapshot,gymSessionEqual,mergeGymSession,createGymSessionOutbox,
 syncGymSessionEntry,loadGymSessionPages}=ctx;
const clone=value=>JSON.parse(JSON.stringify(value));
const base={week:"2026-12-28",day:1,date:"2026-12-28",exercises:[
 {id:"press-1",name:"Press",sets:3,checks:[false,false,false],reps:12,kind:"chest",steps:[]}
]};
const row=(snapshot,updated_at)=>({
 week_start:snapshot.week,training_day:snapshot.day,trained_on:snapshot.date,
 exercises:clone(snapshot.exercises),updated_at
});
function edit(snapshot,set,weight){
 const next=clone(snapshot);
 next.exercises[0].checks[set]=true;
 next.exercises[0].logs??=[];
 next.exercises[0].logs[set]={weights:[weight],reps:["12"]};
 return clone(next);
}
function fakeStorage(){
 const values=new Map();
 return {
  get length(){return values.size}, key:i=>[...values.keys()][i]??null,
  getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),
  removeItem:key=>values.delete(key)
 };
}
const idFactory=()=>{let count=0;return ()=>"entry-"+(++count).toString().padStart(4,"0")};

test("series edits on different devices merge weights, reps and checkmarks",()=>{
 const local=edit(base,0,"20"),remote=edit(base,2,"30");
 const result=mergeGymSession(base,local,remote);
 assert.equal(result.conflicts.length,0);
 assert.deepEqual(clone(result.value.exercises[0].checks),[true,false,true]);
 assert.deepEqual(clone(result.value.exercises[0].logs),[
  {weights:["20"],reps:["12"]},null,{weights:["30"],reps:["12"]}
 ]);
});

test("incompatible weight edits are a conflict, not an overwrite",()=>{
 const result=mergeGymSession(base,edit(base,0,"20"),edit(base,0,"25"));
 assert.ok(result.conflicts.some(path=>path.includes("weights")));
});

test("structural reordering and simultaneous changes require resolution",()=>{
 const initial=clone(base);
 initial.exercises.push({...clone(initial.exercises[0]),id:"row-2",name:"Remo"});
 const local=clone(initial);local.exercises.reverse();
 const remote=edit(initial,0,"22");
 assert.ok(mergeGymSession(initial,local,remote).conflicts.includes("exercises"));
});

test("a new independently created session cannot overwrite an existing one",()=>{
 assert.equal(mergeGymSession(null,edit(base,0,"20"),edit(base,1,"25")).conflicts.length,1);
 assert.equal(mergeGymSession(null,edit(base,0,"20"),null).conflicts.length,0);
});

test("UI-only labels and timestamps are excluded from synchronization",()=>{
 const input=clone(base);input.updatedAt="123";input.person="test";input.exercises[0].priorWeights="Referencia";
 assert.equal(gymSessionEqual(gymSessionSnapshot(input),base),true);
});

test("pending session survives reopening and is isolated by account",()=>{
 const storage=fakeStorage(),ids=idFactory();
 const original=createGymSessionOutbox("athlete-1",storage,ids);
 original.enqueue(base,edit(base,0,"20"));
 const reopen=createGymSessionOutbox("athlete-1",storage,ids);
 assert.equal(reopen.list().length,1);
 assert.equal(reopen.list()[0].local.exercises[0].logs[0].weights[0],"20");
 assert.equal(createGymSessionOutbox("athlete-2",storage,ids).list().length,0);
});

test("a late acknowledgment cannot remove a new edit",()=>{
 const storage=fakeStorage(),queue=createGymSessionOutbox("athlete",storage,idFactory(),()=>1);
 const first=queue.enqueue(base,edit(base,0,"20"));
 const inflight=queue.claim(first);
 const next=edit(first.local,1,"25");
 const second=queue.enqueue(first.local,next);
 assert.notEqual(first.key,second.key);
 assert.equal(queue.acknowledge(inflight),true);
 assert.equal(queue.list().length,1);
 assert.equal(queue.list()[0].local.exercises[0].logs[1].weights[0],"25");
});

test("unsent changes coalesce without rewriting an operation key",()=>{
 const storage=fakeStorage(),queue=createGymSessionOutbox("athlete",storage,idFactory(),()=>1);
 const first=queue.enqueue(base,edit(base,0,"20"));
 const second=queue.enqueue(first.local,edit(first.local,1,"25"));
 assert.notEqual(first.key,second.key);
 assert.equal(queue.list().length,1);
 assert.equal(gymSessionEqual(queue.list()[0].base,base),true);
 assert.equal(queue.list()[0].local.exercises[0].checks.filter(Boolean).length,2);
});

test("storage failure leaves a visible volatile draft and retains earlier durable changes",()=>{
 const storage=fakeStorage(),queue=createGymSessionOutbox("athlete",storage,idFactory(),()=>1);
 const first=queue.enqueue(base,edit(base,0,"20"));
 const setItem=storage.setItem;
 storage.setItem=()=>{throw Error("quota")};
 const later=queue.enqueue(first.local,edit(first.local,1,"25"));
 assert.equal(later.durable,false);
 assert.equal(queue.hasVolatile(),true);
 assert.equal(queue.list().length,2);
 storage.setItem=setItem;
 assert.equal(queue.ensureDurable(),true);
 assert.equal(queue.hasVolatile(),false);
 assert.equal(queue.list().length,2);
});

test("a failed network write leaves the durable outbox intact",async()=>{
 const storage=fakeStorage(),queue=createGymSessionOutbox("athlete",storage,idFactory());
 const entry=queue.enqueue(base,edit(base,0,"20"));
 await assert.rejects(()=>syncGymSessionEntry(entry,row(base,"rev-1"),async()=>{throw Error("offline")}));
 assert.equal(queue.list().length,1);
});

test("CAS retry merges a concurrent cloud change using the new revision",async()=>{
 const local=edit(base,0,"20"),remote=edit(base,1,"30"),calls=[];
 const result=await syncGymSessionEntry({base,local},row(base,"rev-1"),async(snapshot,revision)=>{
  calls.push({snapshot,revision});
  if(calls.length===1)return {status:"conflict",row:row(remote,"rev-2")};
  return {status:"ok",row:row(snapshot,"rev-3")};
 });
 assert.equal(result.status,"ok");
 assert.equal(calls[1].revision,"rev-2");
 assert.deepEqual(clone(result.row.exercises[0].checks),[true,true,false]);
});

test("same-field conflict never invokes the server write",async()=>{
 let calls=0;
 const result=await syncGymSessionEntry({base,local:edit(base,0,"20")},row(edit(base,0,"25"),"rev-2"),async()=>{
  calls++;throw Error("should not write");
 });
 assert.equal(result.status,"conflict");
 assert.equal(calls,0);
});

test("an already applied operation is acknowledged without repeating a write",async()=>{
 const local=edit(base,0,"20");
 const result=await syncGymSessionEntry({base,local},row(local,"rev-2"),async()=>{throw Error("should not write")});
 assert.equal(result.status,"ok");
});

test("resolution archive preserves both versions and every pending snapshot",()=>{
 const storage=fakeStorage(),queue=createGymSessionOutbox("athlete",storage,idFactory());
 const a=edit(base,0,"20"),b=edit(base,0,"25");
 const archive=queue.archive("2026-12-28|1",a,b,[{base,local:a}]);
 const data=JSON.parse(storage.getItem(archive));
 assert.deepEqual(data.local,a);
 assert.deepEqual(data.remote,b);
 assert.deepEqual(data.pending,[{base,local:a}]);
});

test("history loading paginates instead of stopping at the first batch",async()=>{
 const offsets=[];
 const client={from:()=>({select(){return this},eq(){return this},order(){return this},
  page(offset,size){offsets.push(offset);return Promise.resolve({data:Array.from({length:Math.min(size,Math.max(0,205-offset))},(_,i)=>offset+i),error:null})}})};
 const result=await loadGymSessionPages(client,"athlete",100);
 assert.equal(result.length,205);
 assert.deepEqual(offsets,[0,100,200]);
});
