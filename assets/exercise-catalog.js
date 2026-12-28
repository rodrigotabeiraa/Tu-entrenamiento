const exerciseMuscles = {
  chest:"Pecho", fly:"Pecho", incline:"Pecho",
  shoulder:"Hombros", lateral:"Hombros", upright:"Hombros",
  row:"Espalda", rowProne:"Espalda", pulldown:"Espalda",
  curl:"Bíceps", curlDumbbell:"Bíceps", dumbCurl:"Bíceps",
  triceps:"Tríceps", dip:"Tríceps",
  legpress:"Cuádriceps", quad:"Cuádriceps", goblet:"Cuádriceps", lunge:"Cuádriceps",
  legcurl:"Isquiotibiales", calf:"Pantorrillas", abductor:"Abductores", adductor:"Aductores",
  abdominalMachine:"Abdominales", backExtensionMachine:"Lumbar", torsoRotationMachine:"Oblicuos"
};

const recommendedExtras = [
  {
    name:"Abdominales en máquina", shortName:"Abdominales", kind:"abdominalMachine", reps:12,
    photo:"assets/exercises/abdominal-machine.jpg",
    steps:["Ajusta el asiento y apoya los codos en las almohadillas.", "Acerca el pecho hacia las caderas y vuelve con control."]
  },
  {
    name:"Extensión lumbar en máquina", shortName:"Extensión lumbar", kind:"backExtensionMachine", reps:12,
    photo:"assets/exercises/back-extension-machine.jpg",
    steps:["Apoya los pies y acomoda la cadera contra el soporte.", "Extiende el torso de forma controlada y vuelve despacio al inicio."]
  },
  {
    name:"Rotación de torso en máquina", shortName:"Rotación de torso", kind:"torsoRotationMachine", reps:12,
    photo:"assets/exercises/torso-rotation-machine.jpg",
    parts:[{label:"Lado izquierdo",kind:"torsoRotationMachine"},{label:"Lado derecho",kind:"torsoRotationMachine"}],
    steps:["Ajusta los apoyos de pecho y rodillas.", "Gira en el recorrido elegido y vuelve lentamente. Repite del otro lado."]
  }
];

function muscleGroup(exercise) {
  const kinds = exercise.parts?.length ? exercise.parts.map(part=>part.kind) : [exercise.kind];
  const groups = new Set(kinds.map(kind=>Object.hasOwn(exerciseMuscles,kind) ? exerciseMuscles[kind] : "Otros"));
  return groups.size > 1 ? "Combinados" : [...groups][0];
}

function groupExercises(exercises) {
  const groups = new Map();
  exercises.forEach((exercise,index)=>{
    const group = muscleGroup(exercise);
    if (!groups.has(group)) groups.set(group,[]);
    groups.get(group).push({exercise,index});
  });
  return [...groups].sort(([a],[b])=>a.localeCompare(b,"es"));
}

function buildExtraCatalog(plans, available) {
  const recommendedKinds = new Set(recommendedExtras.map(exercise=>exercise.kind));
  const seen = new Set();
  const catalog = [...recommendedExtras];
  const library = plans.flatMap(plan=>Object.values(plan.days).flat());
  for (const exercise of [...available,...library]) {
    const key = exercise.kind + ":" + exercise.name.trim().toLocaleLowerCase("es");
    if (seen.has(key) || recommendedKinds.has(exercise.kind)) continue;
    seen.add(key);
    catalog.push(exercise);
  }
  return catalog;
}
