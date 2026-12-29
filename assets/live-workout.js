// Presentation and timer helpers. These functions never modify session records.
const GymLive=(()=>{
 const durations=Object.freeze([60,90,120,180]);
 function preferences(value){
  return {enabled:value?.enabled===true,seconds:durations.includes(value?.seconds)?value.seconds:120};
 }
 function firstPending(exercise){
  if(!exercise||exercise.routineRetired||!Array.isArray(exercise.checks))return -1;
  return exercise.checks.findIndex(value=>value===false);
 }
 function nextPending(exercises,current=0,skip=()=>false){
  if(!Array.isArray(exercises)||!exercises.length)return null;
  const start=Math.max(0,Math.min(exercises.length-1,Number.isInteger(current)?current:0));
  for(let offset=0;offset<exercises.length;offset++){
   const index=(start+offset)%exercises.length;
   if(skip(exercises[index]))continue;
   const set=firstPending(exercises[index]);
   if(set>=0)return {index,set};
  }
  return null;
 }
 function activeSet(exercise,requested){
  const pending=firstPending(exercise);
  if(pending<0)return -1;
  return Number.isInteger(requested)&&exercise.checks[requested]===false?requested:pending;
 }
 function secondsRemaining(state,now=Date.now()){
  if(!state)return 0;
  const ms=state.running?Number(state.deadline)-now:Number(state.remaining);
  return Number.isFinite(ms)?Math.max(0,Math.ceil(ms/1000)):0;
 }
 function extendRest(state,extraSeconds,now=Date.now()){
  if(!state||!Number.isInteger(extraSeconds)||extraSeconds<=0)return state;
  const current=state.running?Math.max(0,Number(state.deadline)-now):Math.max(0,Number(state.remaining));
  const remaining=Math.min(600000,(Number.isFinite(current)?current:0)+extraSeconds*1000);
  return {...state,remaining,deadline:now+remaining,running:state.running||current===0};
 }
 return {durations,preferences,firstPending,nextPending,activeSet,secondsRemaining,extendRest};
})();
