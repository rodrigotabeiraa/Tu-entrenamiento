// An original schematic, not an anatomical diagnosis. The geometry is drawn
// on a canvas and the same groups are available as accessible text buttons.
const GymMuscleMap=(()=>{
 const W=180,H=360;
 const silhouette=[
  ["M74 48 Q81 43 90 45 Q99 43 106 48 L106 56 Q122 59 133 72 L124 108 Q119 127 112 144 Q116 157 116 173 Q107 190 90 189 Q73 190 64 173 Q64 157 68 144 Q61 127 56 108 L47 72 Q58 59 74 56 Z",false],
  ["M55 67 Q44 64 39 83 L34 109 Q30 125 29 137 L23 163 Q19 177 20 186 Q24 195 31 190 L39 169 Q47 149 50 136 L55 111 Q62 90 61 78 Z",true],
  ["M65 164 Q77 174 88 180 L87 223 Q84 250 81 269 Q79 284 77 298 L74 329 Q78 340 74 345 L55 345 Q50 341 56 335 L58 304 Q54 286 57 270 Q58 257 58 249 Q50 221 53 199 Q54 179 65 164 Z",true]
 ];
 const shape=(group,path,mirror=true)=>({group,path,mirror});
 const front=[
  shape("Hombros","M54 68 Q43 68 40 82 L41 99 Q51 102 57 91 L64 77 Z"),
  shape("Pecho","M63 72 Q75 66 88 72 L88 98 Q74 106 59 96 L58 86 Z"),
  shape("Bíceps","M40 103 Q48 101 53 104 L47 129 Q43 138 36 133 L36 119 Z"),
  shape("Abdominales","M76 104 L88 106 L88 142 Q84 154 80 161 L75 146 Q70 128 76 104 Z"),
  shape("Oblicuos","M62 103 Q66 106 73 106 Q67 129 76 152 L68 150 Q61 132 59 116 Z"),
  shape("Abductores","M64 154 Q70 157 73 167 L63 192 Q56 194 56 187 Z"),
  shape("Cuádriceps","M64 177 Q72 173 78 181 Q80 201 76 223 L70 249 Q64 253 60 243 L56 219 Q55 195 64 177 Z"),
  shape("Aductores","M79 181 L86 185 L85 218 Q83 234 77 244 L75 235 Q79 208 79 181 Z")
 ];
 const back=[
  shape("Hombros","M54 68 Q43 68 40 82 L41 99 Q51 101 58 89 L63 77 Z"),
  shape("Espalda","M63 72 Q75 65 88 72 L88 111 Q79 124 75 132 L67 124 Q59 113 59 97 Z"),
  shape("Tríceps","M40 103 Q48 101 53 104 L48 129 Q43 138 36 133 L36 119 Z"),
  shape("Lumbar","M80 125 L88 115 L88 161 Q83 163 79 153 L76 136 Z"),
  shape("Abductores","M64 154 Q69 156 73 166 L63 190 Q56 192 56 185 Z"),
  shape("Isquiotibiales","M62 198 Q70 191 79 196 L86 203 L84 228 Q80 245 75 253 L66 250 Q58 242 57 223 Z"),
  shape("Pantorrillas","M63 265 Q73 257 81 265 L78 286 L73 313 Q68 318 63 307 L59 287 Q58 275 63 265 Z")
 ];
 const palette=["#45434b","#97414e","#dc4659","#ff8a95"];
 function level(n){return n===0?0:n<=3?1:n<=7?2:3}
 function mirrored(ctx,path,mirror,paint){
  paint(new Path2D(path));
  if(mirror){ctx.save();ctx.translate(W,0);ctx.scale(-1,1);paint(new Path2D(path));ctx.restore()}
 }
 function draw(canvas,side,groups,selected){
  const ctx=canvas.getContext("2d");if(!ctx)return false;
  ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
  ctx.clearRect(0,0,W,H);
  const body=path=>{ctx.fillStyle="#24232a";ctx.strokeStyle="#77717d";ctx.lineWidth=1.1;ctx.fill(path);ctx.stroke(path)};
  for(const [path,mirror] of silhouette)mirrored(ctx,path,mirror,body);
  ctx.beginPath();ctx.ellipse(90,27,18,22,0,0,Math.PI*2);ctx.fillStyle="#24232a";ctx.strokeStyle="#77717d";ctx.lineWidth=1;ctx.fill();ctx.stroke();
  // Light neutral joints and forearms are deliberately not attributed to a group.
  ctx.beginPath();ctx.moveTo(90,74);ctx.lineTo(90,160);ctx.strokeStyle="#66616b";ctx.lineWidth=0.7;ctx.stroke();
  for(const region of side==="front"?front:back){
   const count=groups[region.group]?.count||0;
   const paint=path=>{
    ctx.fillStyle=palette[level(count)];ctx.strokeStyle=region.group===selected?"#fff6f6":"#211e24";ctx.lineWidth=region.group===selected?1.8:0.9;
    ctx.fill(path);ctx.stroke(path);
   };
   mirrored(ctx,region.path,region.mirror,paint);
  }
  ctx.setTransform(1,0,0,1,0,0);
  return true;
 }
 function hit(canvas,side,x,y){
  const ctx=canvas.getContext("2d");if(!ctx)return null;
  for(const region of [...(side==="front"?front:back)].reverse()){
   const path=new Path2D(region.path);
   if(ctx.isPointInPath(path,x,y)||region.mirror&&ctx.isPointInPath(path,W-x,y))return region.group;
  }
  return null;
 }
 function range(today,period){
  const start=GymInsights.weekStart(today);
  if(period==="previous")return {start:GymInsights.shift(start,-7),end:GymInsights.shift(start,-1)};
  if(period==="four")return {start:GymInsights.shift(start,-21),end:today};
  return {start,end:today};
 }
 function render(root,history,athlete,today,blocked=false){
  if(!root)return;
  if(blocked){root.textContent="Resuelve las diferencias de sincronización para consultar tu mapa.";return}
  const sessions=GymInsights.records(history,athlete,today);
  root.innerHTML='<label>Período del mapa<select data-map-period><option value="week">Esta semana</option><option value="previous">Semana anterior</option><option value="four">Últimas 4 semanas</option></select></label>'+
   '<div class="muscle-kpis" data-map-summary></div>'+
   '<div class="muscle-figures"><figure><canvas data-muscle-front width="360" height="720" aria-hidden="true"></canvas><figcaption>Frente</figcaption></figure><figure><canvas data-muscle-back width="360" height="720" aria-hidden="true"></canvas><figcaption>Espalda</figcaption></figure></div>'+
   '<div class="muscle-legend" aria-label="Colores: series registradas">'+["0","1–3","4–7","8+"].map((label,i)=>'<span><i style="background:'+palette[i]+'" aria-hidden="true"></i>'+label+'</span>').join("")+'</div>'+
   '<p class="muted dash-caption">Toca una zona o selecciona un grupo. El color representa la cantidad de series asociadas, no fatiga ni recuperación muscular.</p>'+
   '<div class="muscle-groups" data-map-groups aria-label="Grupos musculares"></div><div class="muscle-detail" data-map-detail aria-live="polite"></div>'+
   '<p class="muted dash-caption">Clasificación por músculo principal del catálogo. Una serie combinada puede contar para varios grupos; las realizadas sin clasificación aparecen en Otros. No estima la activación de músculos secundarios.</p>';
  const find=selector=>root.querySelector(selector);
  const period=find("[data-map-period]"),summary=find("[data-map-summary]"),groupRoot=find("[data-map-groups]"),detail=find("[data-map-detail]");
  const canvases=[["front",find("[data-muscle-front]")],["back",find("[data-muscle-back]")]];
  let data,selected=null;
  const buttons=new Map();
  for(const group of GymInsights.GROUPS){
   const button=document.createElement("button");
   button.type="button";button.className="muscle-chip";button.onclick=()=>choose(group);
   button.setAttribute("aria-pressed","false");groupRoot.append(button);buttons.set(group,button);
  }
  function choose(group){
   if(!data||!Object.hasOwn(data.groups,group))return;
   selected=group;
   for(const [name,button] of buttons)button.setAttribute("aria-pressed",String(name===group));
   // Text nodes protect exercise names from being interpreted as markup.
   const entry=data.groups[group];
   const heading=document.createElement("h4");heading.textContent=group+" · "+entry.count+" "+(entry.count===1?"serie":"series");
   detail.replaceChildren(heading);
   if(!entry.exercises.length){const p=document.createElement("p");p.className="muted";p.textContent="Sin series registradas en este período.";detail.append(p)}
   else{
    const list=document.createElement("ul");
    for(const exercise of entry.exercises){
     const li=document.createElement("li"),name=document.createElement("span"),count=document.createElement("strong");
     name.textContent=exercise.name;count.textContent=String(exercise.count);li.append(name,count);list.append(li);
    }
    detail.append(list);
   }
   for(const [side,canvas] of canvases){
    try{if(!draw(canvas,side,data.groups,selected))canvas.hidden=true}catch{canvas.hidden=true}
   }
  }
  function refresh(){
   const bounds=range(today,period.value);
   data=GymInsights.muscleTotals(sessions,bounds.start,bounds.end);
   summary.innerHTML='<div><strong>'+data.total+'</strong><small>Series realizadas</small></div><div><strong>'+data.trained+'</strong><small>Grupos registrados</small></div>';
   for(const [name,button] of buttons){button.textContent=name+" · "+data.groups[name].count;button.dataset.level=String(level(data.groups[name].count))}
   const first=GymInsights.GROUPS.reduce((best,name)=>data.groups[name].count>data.groups[best].count?name:best,"Pecho");
   choose(selected||first);
  }
  for(const [side,canvas] of canvases)canvas.onclick=event=>{
   const rect=canvas.getBoundingClientRect();
   if(!rect.width||!rect.height)return;
   try{const group=hit(canvas,side,(event.clientX-rect.left)*W/rect.width,(event.clientY-rect.top)*H/rect.height);if(group)choose(group)}catch{}
  };
  period.onchange=refresh;refresh();
 }
 return {W,H,front,back,palette,level,draw,hit,range,render};
})();
