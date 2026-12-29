// A temporary alternative is an independent extra linked to its original
// routine exercise. Older clients preserve extras without reinterpreting
// logged movements or marking the original as performed.
const GymAlternatives=(()=>{
 const ownId=exercise=>gymPlanExerciseId(exercise);
 const name=exercise=>String(exercise?.name||"").trim().toLowerCase();
 const group=exercise=>typeof exercise?.kind==="string"&&Object.hasOwn(exerciseMuscles,exercise.kind)?exerciseMuscles[exercise.kind]:null;
 function reps(exercise){
  if(exercise?.parts?.length)return null;
  const match=String(exercise?.reps??"").trim().match(/^([1-9]\d{0,2})$/);
  return match&&Number(match[1])<=100?Number(match[1]):null;
 }
 function remaining(exercise){
  if(!exercise||exercise.isExtra||exercise.routineRetired||!ownId(exercise)||!Array.isArray(exercise.checks)||!Number.isInteger(exercise.sets)||exercise.sets<1||exercise.sets>30||!reps(exercise)||!group(exercise))return 0;
  return exercise.checks.slice(0,exercise.sets).filter(done=>done===false).length;
 }
 function linked(original,exercises){
  const id=ownId(original);
  return id?(exercises||[]).find(e=>e.isExtra===true&&e.alternativeFor?.originalId===id&&e.alternativeFor.originalKind===original.kind&&String(e.alternativeFor.originalName||"").trim().toLowerCase()===name(original))||null:null;
 }
 function compatible(original,candidate){
  return Boolean(remaining(original)&&candidate&&typeof candidate.name==="string"&&name(candidate)&&
    name(candidate)!==name(original)&&group(original)===group(candidate)&&reps(candidate)&&
    Array.isArray(candidate.steps)&&candidate.steps.every(step=>typeof step==="string"));
 }
 function options(original,catalog,exercises){
  if(!remaining(original)||linked(original,exercises))return [];
  const seen=new Set(),result=[];
  for(const candidate of catalog||[]){
   if(!compatible(original,candidate)||(exercises||[]).some(e=>!e.isExtra&&!e.routineRetired&&e.kind===candidate.kind&&name(e)===name(candidate)))continue;
   const signature=candidate.kind+"|"+name(candidate);
   if(seen.has(signature))continue;
   seen.add(signature);result.push(candidate);
  }
  return result.sort((a,b)=>Number(b.kind===original.kind)-Number(a.kind===original.kind)||a.name.localeCompare(b.name,"es"));
 }
 function create(original,candidate,exercises,sets,repetitions,id){
  if(!options(original,[candidate],exercises).length)throw Error("No hay una alternativa disponible para este ejercicio.");
  if(!Number.isInteger(sets)||sets<1||sets>remaining(original)||!Number.isInteger(repetitions)||repetitions<1||repetitions>100)throw Error("Revisa las series pendientes y las repeticiones acordadas con el profe.");
  if(typeof id!=="string"||!/^extra-[a-zA-Z0-9-]{1,90}$/.test(id)||(exercises||[]).some(e=>e.id===id))throw Error("No se pudo identificar la alternativa.");
  return {id,name:candidate.name,kind:candidate.kind,sets,reps:repetitions,isExtra:true,steps:gymRoutineCopy(candidate.steps),checks:Array(sets).fill(false),
   alternativeFor:{originalId:ownId(original),originalName:original.name,originalKind:original.kind}};
 }
 function label(exercise){
  return exercise?.isExtra===true&&typeof exercise.alternativeFor?.originalName==="string"&&exercise.alternativeFor.originalName.trim()?exercise.alternativeFor.originalName.slice(0,150):null;
 }
 return {group,reps,remaining,linked,compatible,options,create,label};
})();
