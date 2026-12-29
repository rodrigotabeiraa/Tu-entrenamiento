// Distinguish an explicit load from an inherited reference. Empty fields
// stay empty while editing; a placeholder and conversion show the reference.
const GymLoads = (() => {
  function own(exercise,set,move) {
    const value=exercise.logs?.[set]?.weights?.[move];
    return value===undefined||value===null||value===""?"":value;
  }
  function value(exercise,set,move) {
    for(let i=set;i>=0;i--){
      const weight=own(exercise,i,move);
      if(weight!=="")return weight;
      if(exercise.logs?.[i]?.weightNoReference?.[move]===true)return "";
    }
    return "";
  }
  function fields(exercise,set,move){
    const explicit=own(exercise,set,move),effective=value(exercise,set,move);
    return {explicit,effective,inherited:explicit===""&&effective!=="",noReference:explicit===""&&exercise.logs?.[set]?.weightNoReference?.[move]===true};
  }
  // The decimal keyboard can produce a comma in es-UY. Do not reset the
  // input on each keystroke, including a trailing decimal separator.
  function parseDraft(input){
    if(typeof input!=="string")return {valid:false};
    const text=input.trim();
    if(text==="")return {valid:true,value:""};
    if(!/^(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(text))return {valid:false};
    const n=Number(text.replace(",","."));
    return Number.isFinite(n)&&n>=0?{valid:true,value:String(n)}:{valid:false};
  }
  function put(exercise,set,move,load){
    exercise.logs??=[];
    exercise.logs[set]??={weights:[],reps:[]};
    exercise.logs[set].weights??=[];
    exercise.logs[set].weights[move]=load;
    if(exercise.logs[set].weightNoReference?.[move]===true)exercise.logs[set].weightNoReference[move]=false;
  }
  function blockReference(exercise,set,move){
    exercise.logs??=[];
    exercise.logs[set]??={weights:[],reps:[]};
    exercise.logs[set].weightNoReference??=[];
    exercise.logs[set].weightNoReference[move]=true;
  }
  function edit(exercise,set,move,load){
    const previous=exercise.logs?.[set]?.weights?.[move];
    if(previous===load&&exercise.logs?.[set]?.weightNoReference?.[move]!==true)return false;
    const later=[];
    for(let i=set+1;i<exercise.checks.length;i++){
      if(exercise.checks[i]===true&&own(exercise,i,move)===""){
        later.push([i,value(exercise,i,move)]);
      }
    }
    put(exercise,set,move,load);
    // Do not silently rewrite the load of a completed subsequent series.
    for(const [i,old] of later){
      if(String(value(exercise,i,move))!==String(old)){
        if(old==="")blockReference(exercise,i,move);else put(exercise,i,move,old);
      }
    }
    return true;
  }
  function freezeCompleted(exercise,set,movementCount){
    for(let j=0;j<movementCount;j++){
      const field=fields(exercise,set,j);
      if(field.inherited)put(exercise,set,j,field.effective);
      else if(field.effective==="")blockReference(exercise,set,j);
    }
  }
  return {own,value,fields,parseDraft,edit,freezeCompleted};
})();
