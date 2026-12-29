// Read-only analytics for the selected weekly report. Volume is load × logged
// repetitions, not a single lift, energy expenditure or a strength estimate.
const GymWeekly=(()=>{
 const KG=0.45359237;
 const fmt=(n,d=1)=>n.toLocaleString("es-UY",{maximumFractionDigits:d});
 const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 function numeric(value,integer=false){
  if(typeof value!=="number"&&typeof value!=="string")return null;
  if(typeof value==="string"&&!/^\s*\d+(?:[.,]\d+)?\s*$/.test(value))return null;
  const n=Number(String(value).replace(",","."));
  return Number.isFinite(n)&&n>=0&&(!integer||Number.isSafeInteger(n))?n:null;
 }
 const reference=[
  [1,"una botella de agua de 1 kg"],[5,"una mancuerna de 5 kg"],[20,"una bolsa de 20 kg"],
  [25,"un perro de 25 kg"],[150,"una moto de 150 kg"],[500,"un caballo de 500 kg"],
  [1000,"un auto de 1.000 kg"],[5000,"un elefante de 5.000 kg"]
 ];
 function equivalent(kg){
  if(!Number.isFinite(kg)||kg<=0)return null;
  const [mass,label]=reference.filter(([m])=>kg>=m).at(-1)||reference[0];
  const ratio=kg/mass;
  return (ratio<0.0001?"menos de 0,0001 veces":fmt(ratio,ratio<0.01?4:2)==="1"?"una vez":fmt(ratio,ratio<0.01?4:2)+" veces")+" la masa de "+label;
 }
 function aggregate(sessions){
  const out={sessions:0,series:0,expected:0,extra:0,plannedDone:0,reps:0,parts:0,repsKnown:0,loaded:0,kg:0,groups:[],days:[],peak:null};
  const groups=new Map();
  for(const s of sessions||[]){
   if(!(s.exercises||[]).some(e=>(e.checks||[]).some(v=>v===true)))continue;
   const day={day:s.day,date:s.date||null,series:0,reps:0,kg:0,loaded:0};
   for(const e of s.exercises||[]){
    out.expected+=gymExpectedSeries(e);
    const parts=e.parts?.length?e.parts:[e];
    (e.checks||[]).forEach((checked,i)=>{
     if(checked!==true)return;
     day.series++;out.series++;
     if(e.isExtra||i>=e.sets)out.extra++;
     else out.plannedDone++;
     for(let j=0;j<parts.length;j++){
      const part=parts[j]||{};
      const group=Object.hasOwn(exerciseMuscles,part.kind)?exerciseMuscles[part.kind]:"Otros";
      const g=groups.get(group)||{name:group,series:0,parts:0,reps:0,repsKnown:0,loaded:0,kg:0};
      if(!parts.slice(0,j).some(p=>(Object.hasOwn(exerciseMuscles,p?.kind)?exerciseMuscles[p.kind]:"Otros")===group))g.series++;
      g.parts++;out.parts++;
      const reps=numeric(e.logs?.[i]?.reps?.[j],true);
      const lb=numeric(GymLoads.value(e,i,j));
      if(reps!==null){g.reps+=reps;g.repsKnown++;out.reps+=reps;out.repsKnown++;day.reps+=reps}
      if(lb!==null&&reps!==null&&Number.isFinite(lb*reps*KG)){
       const kg=lb*reps*KG;
       g.loaded++;out.loaded++;day.loaded++;g.kg+=kg;out.kg+=kg;day.kg+=kg;
       if(lb>0&&reps>0&&(!out.peak||lb>out.peak.lb))out.peak={name:String(e.name||"Ejercicio")+(parts.length>1&&part.label?" · "+part.label:""),lb};
      }
      groups.set(group,g);
     }
    });
   }
   if(day.series){out.sessions++;out.days.push(day)}
  }
  out.groups=[...groups.values()].sort((a,b)=>b.kg-a.kg||b.series-a.series||a.name.localeCompare(b.name,"es"));
  return out;
 }
 function compare(history,p,w,today,blocked=false){
  const start=GymInsights.shift(w,-7),end=GymInsights.shift(w,6);
  if(!start||!end||w>today||blocked)return null;
  const days=Math.min(6,Math.floor((GymInsights.dateMs(today)-GymInsights.dateMs(w))/86400000));
  const cutoff=GymInsights.shift(start,days);
  const sessions=GymInsights.records(history,p,today).filter(s=>s.week===start&&s.date<=cutoff&&s.exercises.some(e=>GymInsights.countChecks(e)));
  return sessions.length?{start,end:cutoff,stats:aggregate(sessions),partial:days<6}:null;
 }
 function date(value){return typeof value==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(value)?value.split("-").reverse().join("/"):""}
 const delta=(a,b,d=0)=>{const n=a-b;return (n>0?"+":n<0?"-":"")+fmt(Math.abs(n),d)};
 function narrative(a){
  if(!a.series)return "Todavía no hay series realizadas en esta semana. Tu historia se construye a partir de los registros que vayas guardando.";
  let text="Esta semana registraste "+a.sessions+" "+(a.sessions===1?"sesión":"sesiones")+" y "+fmt(a.series,0)+" series"+(a.repsKnown?", con "+fmt(a.reps,0)+" repeticiones registradas":"")+".";
  if(a.kg>0){
   text+=" Sumaste "+fmt(a.kg)+" kg de volumen registrado.";
   const top=a.groups.find(g=>g.kg>0&&g.name!=="Otros");
   if(top)text+=" "+top.name+" fue el grupo con mayor volumen conocido ("+fmt(top.kg)+" kg).";
   const busy=a.days.reduce((best,d)=>!best||d.series>best.series?d:best,null);
   if(a.sessions>1&&busy)text+=" Tu sesión con más series fue "+(date(busy.date)?"la del "+date(busy.date):({1:"la sesión 1",3:"la sesión 2",5:"la sesión 3",2:"la sesión 4",4:"la sesión 5",6:"la sesión 6"}[busy.day]||"una sesión registrada"))+", con "+busy.series+" series.";
  }else text+=" Aún no hay volumen externo positivo calculable con las cargas y repeticiones disponibles.";
  return text;
 }
 const disclaimer="Volumen estimado = carga registrada × repeticiones registradas (lb convertidas a kg). No representa una carga levantada de una vez. Los datos deportivos son referencias históricas, no objetivos de carga. Las repeticiones pueden incluir las previstas al marcar una serie; en ejercicios combinados se cuenta cada parte registrada.";
 const coverage=a=>a.loaded+" de "+a.parts+" registros de movimiento con carga y repeticiones válidas.";
 function comparison(a,previous){
  if(!previous)return "Sin una semana anterior comparable disponible.";
  const b=previous.stats;
  return "Frente al "+date(previous.start)+"–"+date(previous.end)+(previous.partial?" (mismo tramo de la semana)":"")+": "+delta(a.series,b.series)+" series"+(a.repsKnown&&b.repsKnown?", "+delta(a.reps,b.reps)+" repeticiones registradas":"")+(a.loaded&&b.loaded?", "+delta(a.kg,b.kg,1)+" kg de volumen registrado":"")+". "+(a.loaded!==a.parts||b.loaded!==b.parts?"Cobertura de datos variable; no indica una mejora de fuerza.":"La diferencia describe registros, no una recomendación de aumentar carga.");
 }
 // Editorial calendar: append paired entries, never shuffle or wrap. Stable
 // week dates keep past reports and both PDF exporters on the same edition.
 const editorialStart="2026-12-14";
 const sources={
  iwfParis:["IWF · París 2024","https://iwf.sport/2024/08/14/paris-2024-produced-26-new-records-and-nasar-got-eight-of-them/"],
  parisLifts:["Resultados de halterofilia · París 2024","https://barbend.com/news/2024-olympics-results-weightlifting/"],
  iwfLi:["IWF · categoría 61 kg, París 2024","https://iwf.sport/2024/08/07/paris-men-61kg-li-fabin-wins-again-for-china-thailand-and-usa-on-podium-and-five-bombouts-in-dramatic-opener/"],
  iwfTokyo:["IWF · Tokio 2020","https://iwf.sport/2021/08/05/talakhadze-makes-history-in-dramatic-tokyo-2020-olympic-games-conclusion/"],
  athletics100:["World Athletics · 100 m","https://www.worldathletics.org/en/stats/records/by-event?discipline=100m&gender=men"],
  wa2025:["World Athletics · marcas históricas, 2025","https://worldathletics.org/en/competitions/world-athletics-championships/world-athletics-championships-tokyo-2025-7190593/news/feature/record-watch-world-athletics-championships-tokyo-25"],
  waParis:["World Athletics · marcas ratificadas en 2024","https://www.worldathletics.org/en/news/ratified-world-records-chebet-duplantis-mclaughlin-levrone-chepngetich-kawano"],
  wa2026:["World Athletics · marcas ratificadas en 2026","https://www.worldathletics.org/en/news/ratified-world-records-sawe-ehammer-charlton-mcrae-yan-duplantis-assefa"],
  waJump:["World Athletics · salto alto, 2024","https://www.worldathletics.org/en/news/ratified-world-records-mahuchikh-eisa-hibbert-yan"],
  waTriple:["World Athletics · Belgrado 2022","https://www.worldathletics.org/en/news/ratified-world-records-rojas-duplantis-holloway-belgrade-indoor"],
  waThrows:["World Athletics · marcas ratificadas en 2025","https://www.worldathletics.org/en/news/ratified-world-records-alekna-chebet-duplantis"],
  waMiddle:["World Athletics · marcas ratificadas en 2024","https://www.worldathletics.org/en/news/ratified-world-records-ingebrigtsen-duplantis-hull"],
  fifa2022:["FIFA · Catar 2022 en cifras","https://publications.fifa.com/es/annual-report-2022/tournaments-and-events/fifa-world-cup-quatar-2022/fifa-world-cup-qatar-2022-in-numbers/"],
  fifaUy:["FIFA · historia de Uruguay","https://www.fifa.com/es/articles/cuantas-veces-gano-la-seleccion-de-uruguay-la-copa-mundial-de-la-fifa"],
  fifaBoot:["FIFA · goleadores de los mundiales","https://www.fifa.com/en/articles/top-goalscorers-leading-marksmen-golden-boot-fifa-world-cup-qatar-2022"],
  fifaWomen:["FIFA · premios del Mundial 2023","https://www.fifa.com/en/tournaments/womens/womensworldcup/australia-new-zealand2023/awards"],
  fifaWomenHistory:["FIFA · goleadoras de los mundiales","https://www.fifa.com/en/tournaments/womens/womensworldcup/articles/every-fifa-womens-world-cup-top-scorer-akers-prinz-marta-sawa-rapinoe"],
  uefaMessi:["UEFA · Messi en Champions","https://www.uefa.com/uefachampionsleague/news/02a7-212c29181390-c681db1beaba-1000--lionel-messi-in-the-champions-league-records-stats-who-he-/"],
  uefaCristiano:["UEFA · Cristiano en Champions","https://www.uefa.com/uefachampionsleague/news/02a7-2136b8f054ea-76a61b3f9d24-1000--cristiano-ronaldo-in-the-champions-league-records-stats-wh/"],
  uefaSeason:["UEFA · marcas de Cristiano Ronaldo","https://www.uefa.com/uefachampionsleague/news/0253-0d820b46805f-b78ccae2c451-1000--what-uefa-r/"],
  uefaAssist:["UEFA · asistencias en Champions","https://www.uefa.com/uefachampionsleague/news/0297-1d3e8b524832-5bf371ab86ce-1000--most-assists-in-the-champions-league-cristiano-ronaldo-lea/"],
  swimParis:["World Aquatics · récords de París 2024","https://www.worldaquatics.com/news/4072580/deux-delight-marchand-delivers-two-olympic-records-on-night-five"],
  swimPan:["World Aquatics · Pan Zhanle, París 2024","https://www.worldaquatics.com/news/4072542/pan-zhanle-sets-100m-freestyle-world-record-paris-2024olympic-games"],
  swimFinke:["World Aquatics · Bobby Finke, París 2024","https://www.worldaquatics.com/news/4075653/usa-bobby-finke-men-1500m-freestyle-world-record-wr-paris-2024-olympic-games"],
  cycling:["UCI · velódromo de París 2024","https://www.uci.org/article/olympic-games-paris-2024-dutch-stars-set-the-velodrome-alight/3FRFdkyihYHqA3rtoyouhv"],
  nbaWilt:["NBA · partido de Wilt Chamberlain en 1962","https://www.nba.com/news/history-top-moments-wilt-chamberlain-scores-100"],
  nbaCurry:["NBA · Stephen Curry, temporada 2015/16","https://pr.nba.com/stephen-curry-2015-16-kia-nba-mvp-award-warriors/"],
  nbaKobe:["Jr. NBA · historia de las anotaciones","https://jr.nba.com/wilts-100-point-game/"],
  tennis:["ATP Tour · Grand Slam, estadísticas de 2026","https://www.atptour.com/en/news/grand-slams-tournaments-records-stats"],
  tennisGuide:["ATP · guía estadística 2026","https://www.atptour.com/-/media/files/media-guide/2026/2026-atp-media-guide-rankings-stats-results-updated.pdf#page=55"],
  ifab:["IFAB · regla 1 del fútbol","https://www.theifab.com/laws/latest/the-field-of-play/"]
 };
 const lift=(id,name,kg,category,move,source="parisLifts",event="París 2024")=>({id,category:"Halterofilia",value:kg+" kg",text:name+" consiguió esa marca en "+move+" (categoría "+category+") en "+event+".",kg,source});
 const mark=(id,category,value,text,source)=>({id,category,value,text,source});
 const performances=[
  lift("li-fabin","Li Fabin",143,"61 kg","arrancada","iwfLi"),
  mark("bolt","Atletismo","9,58 s","Usain Bolt completó los 100 m en 9,58 segundos en Berlín, en 2009.","athletics100"),
  lift("nasar","Karlos Nasar",224,"89 kg","dos tiempos","iwfParis"),
  lift("reeves","Olivia Reeves",117,"71 kg","arrancada","iwfParis"),
  mark("mahuchikh","Atletismo","2,10 m","Yaroslava Mahuchikh superó 2,10 m en salto alto en París, el 7 de julio de 2024.","waJump"),
  lift("talakhadze","Lasha Talakhadze",265,"+109 kg","dos tiempos","iwfTokyo","Tokio 2020"),
  lift("koanda","Solfrid Koanda",154,"81 kg","dos tiempos","iwfParis"),
  mark("rudisha","Atletismo","1:40,91","David Rudisha hizo los 800 m en 1 minuto, 40,91 segundos en 2012.","wa2025"),
  lift("juniansyah","Rizki Juniansyah",199,"73 kg","dos tiempos","iwfParis"),
  lift("luo","Luo Shifang",107,"59 kg","arrancada","iwfParis"),
  mark("duplantis","Atletismo","6,25 m","Mondo Duplantis saltó 6,25 m con pértiga durante los Juegos de París 2024.","waParis"),
  lift("morris","Hampton Morris",172,"61 kg","dos tiempos","iwfLi"),
  lift("hou","Hou Zhihui",117,"49 kg","dos tiempos","iwfParis"),
  mark("rojas","Atletismo","15,74 m","Yulimar Rojas alcanzó 15,74 m en triple salto en Belgrado, en marzo de 2022.","waTriple"),
  lift("lopez","Yeison López",180,"89 kg","arrancada"),
  lift("charron","Maude Charron",130,"59 kg","dos tiempos"),
  mark("crouser","Atletismo","23,56 m","Ryan Crouser lanzó la bala a 23,56 m en 2023.","wa2025"),
  lift("liu","Liu Huanhua",220,"102 kg","dos tiempos"),
  lift("sara","Sara Ahmed",151,"81 kg","dos tiempos","iwfParis"),
  mark("sawe","Atletismo","1 h 59 min 30 s","Sabastian Sawe completó el maratón de Londres de abril de 2026 en 1:59:30.","wa2026"),
  lift("wenwen","Li Wenwen",173,"+81 kg","dos tiempos"),
  lift("emily","Emily Campbell",162,"+81 kg","dos tiempos"),
  mark("van-niekerk","Atletismo","43,03 s","Wayde van Niekerk recorrió 400 m en 43,03 segundos en 2016.","wa2025"),
  lift("wichuma","Weeraphon Wichuma",198,"73 kg","dos tiempos","iwfParis"),
  lift("cambei","Mihaela-Valentina Cambei",93,"49 kg","arrancada"),
  mark("chebet","Atletismo","28:54,14","Beatrice Chebet corrió 10.000 m en 28 minutos y 54,14 segundos en Eugene, en 2024.","waParis"),
  lift("lalayan","Varazdat Lalayan",252,"+102 kg","dos tiempos"),
  lift("neisi","Neisi Dajomes",122,"81 kg","arrancada"),
  mark("mclaughlin","Atletismo","50,37 s","Sydney McLaughlin-Levrone completó los 400 m con vallas en 50,37 segundos en París 2024.","waParis"),
  lift("yusur","Ali Ammar Yusur",200,"+102 kg","arrancada","iwfParis"),
  lift("park","Park Hyejeong",168,"+81 kg","dos tiempos"),
  mark("alekna","Atletismo","75,56 m","Mykolas Alekna lanzó el disco a 75,56 m el 13 de abril de 2025 en Ramona.","waThrows"),
  lift("palacios","Angie Palacios",116,"71 kg","arrancada","iwfParis"),
  lift("silachai","Theerapong Silachai",171,"61 kg","dos tiempos"),
  mark("hull","Atletismo","5:19,70","Jessica Hull corrió 2.000 m en 5 minutos y 19,70 segundos en Mónaco en 2024.","waMiddle"),
  lift("pizzolato","Antonino Pizzolato",212,"89 kg","dos tiempos"),
  lift("khambao","Surodchana Khambao",88,"49 kg","arrancada"),
  mark("zelezný","Atletismo","98,48 m","Jan Zelezny alcanzó 98,48 m en lanzamiento de jabalina en 1996.","wa2025"),
  lift("minasyan","Gor Minasyan",245,"+102 kg","dos tiempos"),
  mark("assefa","Atletismo","2:15:41","Tigst Assefa completó el maratón femenino de Londres de 2026 en 2:15:41.","wa2026")
 ];
 const sports=[
  mark("uru-1930","Fútbol","4–2","Uruguay venció 4–2 a Argentina en la final del primer Mundial, en 1930.","fifaUy"),
  mark("pan","Natación","46,40 s","Pan Zhanle ganó los 100 m libre en 46,40 segundos en París 2024.","swimPan"),
  mark("mbappe-shot","Fútbol","123,34 km/h","La volea con la que Kylian Mbappé igualó 2–2 la final de Catar 2022 alcanzó los 123,34 km/h según FIFA.","fifa2022"),
  mark("nadal","Tenis","14 títulos","Rafael Nadal conquistó 14 torneos de Roland Garros en individuales.","tennis"),
  mark("curry","Básquetbol","402 triples","Stephen Curry encestó 402 triples en la temporada regular 2015/16 de la NBA.","nbaCurry"),
  mark("messi","Fútbol","129 goles","Lionel Messi anotó 129 goles en 163 partidos de la Champions League, sin contar la fase clasificatoria.","uefaMessi"),
  mark("ledecky","Natación","15:30,02","Katie Ledecky nadó los 1.500 m libre en 15:30,02 en París 2024.","swimParis"),
  mark("uci-ned","Ciclismo","65,936 km/h","El equipo masculino neerlandés de velocidad en pista promedió 65,936 km/h en su final de París 2024.","cycling"),
  mark("miyazawa","Fútbol","5 goles","Hinata Miyazawa fue la máxima goleadora del Mundial femenino de 2023 con cinco tantos.","fifaWomen"),
  mark("marchand","Natación","1:51,21","Léon Marchand ganó los 200 m mariposa de París 2024 con un tiempo de 1:51,21.","swimParis"),
  mark("federer","Tenis","8 títulos","Roger Federer ganó ocho títulos individuales de Wimbledon.","tennis"),
  mark("cristiano","Fútbol","140 goles","Cristiano Ronaldo marcó 140 goles en 183 partidos de la Champions League, sin incluir la clasificación.","uefaCristiano"),
  mark("wilt","Básquetbol","100 puntos","Wilt Chamberlain anotó 100 puntos en un solo encuentro de la NBA el 2 de marzo de 1962.","nbaWilt"),
  mark("mckeown","Natación","57,33 s","Kaylee McKeown hizo los 100 m espalda en 57,33 segundos en París 2024.","swimParis"),
  mark("fontaine","Fútbol","13 goles","Just Fontaine marcó 13 goles en el Mundial de Suecia 1958.","fifaBoot"),
  mark("djokovic-aus","Tenis","10 títulos","Novak Djokovic sumaba diez títulos individuales del Abierto de Australia en la guía ATP de 2026.","tennisGuide"),
  mark("uci-aus","Ciclismo","3:42,151","Australia completó la persecución masculina por equipos en 3:42,151 en la primera ronda de París 2024.","cycling"),
  mark("diani","Fútbol","3 asistencias","Kadidiatou Diani registró tres asistencias y cuatro goles en el Mundial femenino de 2023.","fifaWomen"),
  mark("finke","Natación","14:30,67","Bobby Finke ganó los 1.500 m libre en París 2024 con 14:30,67.","swimFinke"),
  mark("kobe","Básquetbol","81 puntos","Kobe Bryant llegó a 81 puntos en un partido de la NBA en 2006.","nbaKobe"),
  mark("di-maria","Fútbol","41 asistencias","Ángel Di María acumuló 41 asistencias en Champions League según el balance de UEFA de 2024.","uefaAssist"),
  mark("ocallaghan","Natación","1:53,27","Mollie O'Callaghan completó los 200 m libre en 1:53,27 en París 2024.","swimParis"),
  mark("sampras","Tenis","7 títulos","Pete Sampras ganó las siete finales individuales de Wimbledon que disputó.","tennisGuide"),
  mark("kempes","Fútbol","6 goles","Mario Kempes terminó el Mundial de Argentina 1978 con seis goles.","fifaBoot"),
  mark("wiffen","Natación","7:38,19","Daniel Wiffen nadó 800 m libre en 7:38,19 en París 2024.","swimParis"),
  mark("uci-nz","Ciclismo","4:04,679","Nueva Zelanda registró 4:04,679 en la clasificación femenina de persecución por equipos de París 2024.","cycling"),
  mark("uruguay-1950","Fútbol","1950","Uruguay consiguió su segundo título mundial en Brasil 1950.","fifaUy"),
  mark("walsh","Natación","55,38 s","Gretchen Walsh hizo los 100 m mariposa en 55,38 segundos en París 2024.","swimParis"),
  mark("borg","Tenis","6 títulos","Bjorn Borg ganó seis finales individuales de Roland Garros, sin perder ninguna de las que disputó.","tennisGuide"),
  mark("eusebio","Fútbol","9 goles","Eusébio anotó nueve tantos en el Mundial de Inglaterra 1966.","fifaBoot"),
  mark("curry-assists","Básquetbol","6,7 asistencias","Stephen Curry promedió 6,7 asistencias por partido en la temporada regular 2015/16.","nbaCurry"),
  mark("cristiano-season","Fútbol","17 goles","Cristiano Ronaldo anotó 17 goles en la Champions League 2013/14.","uefaSeason"),
  mark("marchand-medley","Natación","4:02,95","Léon Marchand completó los 400 m combinados en 4:02,95 en París 2024.","swimParis"),
  mark("agassi","Tenis","8 Grand Slams","Andre Agassi ganó ocho torneos de Grand Slam en individuales y al menos uno de cada uno de los cuatro torneos.","tennisGuide"),
  mark("rapinoe","Fútbol","6 goles","Megan Rapinoe terminó el Mundial femenino de 2019 con seis goles y la Bota de Oro.","fifaWomenHistory"),
  mark("penalty","Fútbol","11 m","El punto penal está a 11 metros de la línea de meta, según la regla 1 de IFAB.","ifab"),
  mark("ronaldo-2002","Fútbol","8 goles","Ronaldo Nazário fue el máximo anotador del Mundial de 2002 con ocho goles.","fifaBoot"),
  mark("laver","Tenis","11 Grand Slams","Rod Laver se llevó once títulos individuales de Grand Slam.","tennisGuide"),
  mark("goal-size","Fútbol","7,32 × 2,44 m","Una portería reglamentaria de fútbol mide 7,32 m de ancho entre postes y 2,44 m de alto.","ifab"),
  mark("james","Fútbol","6 goles","James Rodríguez fue el máximo goleador del Mundial de Brasil 2014 con seis goles.","fifaBoot")
 ];
 // General habits, not personalized prescriptions: consistency, recording,
 // controlled technique, preparation and communication with the coach.
 const tips=[
  ["Prepara tu sesión","Revisa la rutina antes de salir y lleva agua y lo necesario para entrenar sin apuros."],
  ["Calentamiento progresivo","Comienza con movimientos suaves y aumenta el esfuerzo de forma gradual antes de tus series."],
  ["Calidad antes que kilos","Si una carga te obliga a perder el control del movimiento, avisa a tu profe antes de aumentarla."],
  ["Registra lo que hiciste","Anota las repeticiones reales de cada serie; así tu evolución refleja tu entrenamiento."],
  ["Una meta realista","Elige con tu profe una pequeña meta para la próxima sesión, como mejorar la técnica de un ejercicio."],
  ["Recuperación","Reserva tiempo para descansar entre sesiones exigentes. Si estás muy fatigado, coméntalo antes de entrenar."],
  ["Ajustes de máquina","Antes de la primera serie, verifica el asiento, el respaldo y los apoyos con las indicaciones del profe."],
  ["Constancia","Una rutina sostenible vale más que intentar compensar sesiones perdidas con entrenamiento excesivo."],
  ["Controla el regreso","Practica la fase de bajada sin dejar caer la carga, según la técnica que te enseñó tu entrenador."],
  ["Última serie","Al terminar la sesión registra cómo se sintió el esfuerzo; esa información ayuda a planificar la siguiente."],
  ["Mismo equipo","Para comparar cargas, revisa que estés usando una máquina o configuración similar a la sesión previa."],
  ["Revisa tus apoyos","En los ejercicios con apoyo, verifica que la postura sea cómoda y estable antes de comenzar."],
  ["Hidratación a mano","Ten agua disponible y bebe según tus necesidades a lo largo de la sesión."],
  ["Planifica los descansos","Respeta las pausas que te indicó el profe, sin convertir todas las series en una carrera."],
  ["No adivines la carga","Si no recuerdas el peso real de una serie, déjalo sin dato en lugar de inventarlo."],
  ["Foco en el movimiento","Antes de empezar un ejercicio, identifica el gesto principal y realiza una primera repetición controlada."],
  ["Respiración","Mantén una respiración fluida y consulta la técnica adecuada para cada ejercicio con tu profe."],
  ["Pide una devolución","Solicita una corrección puntual de un ejercicio que quieras aprender mejor."],
  ["Sin competir","Las marcas de atletas de élite son curiosidades. Compara tu progreso con tus propios registros."],
  ["Registra las alternativas","Si sustituyes un ejercicio con autorización del profe, registra la variante que realmente realizaste."],
  ["Revisa el asiento","Si cambias de máquina, vuelve a comprobar los ajustes antes de utilizarla."],
  ["Semana sostenible","Haz espacio en la agenda para tus sesiones previstas y adapta el horario a tu disponibilidad."],
  ["Diferencia esfuerzo y dolor","No ignores molestias agudas o nuevas. Detén el ejercicio y pide orientación adecuada."],
  ["Repeticiones con intención","Evita apresurar una serie solo para terminarla; mantén el control indicado por tu entrenador."],
  ["Cuenta cada movimiento","En ejercicios combinados, anota por separado las cargas y repeticiones de cada parte."],
  ["Vuelta a la calma","Tras una sesión intensa, baja el ritmo gradualmente en vez de cortar de golpe la actividad."],
  ["Progreso con contexto","Observa el total de series junto con la técnica, las sensaciones y el descanso, no solo los kilos."],
  ["Confirma antes de progresar","Si una carga se siente muy fácil en varias sesiones, solicita una revisión al profe."],
  ["Pausas útiles","Aprovecha los descansos para revisar la próxima serie y recuperar el ritmo de respiración."],
  ["Sin necesidad de agotarte","No hace falta perseguir el fallo muscular en todas las series para entrenar de manera útil."],
  ["No fuerces el rango","Utiliza el recorrido indicado que puedas realizar con control y sin dolor."],
  ["Prepara una pregunta","Anota cualquier duda sobre una máquina o movimiento para consultarla en tu próxima visita."],
  ["Compara lo comparable","Más volumen semanal no demuestra por sí solo más fuerza: influyen ejercicios, repeticiones y registros."],
  ["Cuida el espacio","Comprueba que el área alrededor de la máquina esté despejada antes de iniciar la serie."],
  ["Anota la configuración","Guardar una nota sobre el agarre o la posición del asiento puede ayudarte a reproducir la técnica."],
  ["Escucha las señales","Si una sesión se siente inusualmente exigente, comunícalo al profe en lugar de añadir carga automáticamente."],
  ["Entrenamiento flexible","Si no pudiste asistir, retoma la planificación con tu profe en lugar de acumular todas las sesiones en un día."],
  ["Celebra la adherencia","Reconoce las sesiones y las repeticiones que completaste, aunque esa semana no hayas subido los pesos."],
  ["Datos fiables","Antes de cerrar el entrenamiento, revisa que las series marcadas y las cargas correspondan a lo realizado."],
  ["Revisión semanal","Repasa junto con el profe qué ejercicios se sintieron mejor y cuáles necesitan ajustar la técnica."]
 ];
 const tipsReference="Consejos generales: ACSM (guías de fuerza, 2026) y American Heart Association (calentamiento y vuelta a la calma).";
 const editorialNote="Curiosidades históricas, no metas de entrenamiento. Una carga de competición es una sola ejecución; el volumen semanal suma carga por repeticiones y no compara fuerza ni rendimiento.";
 function editorial(w){
  const ms=GymInsights.dateMs(w),start=GymInsights.dateMs(editorialStart);
  if(ms===null||ms<start||(ms-start)%604800000!==0)return {facts:[],tip:null};
  const i=(ms-start)/604800000;
  return {facts:[performances[i],sports[i]].filter(Boolean).map(f=>({...f,sourceName:sources[f.source][0],sourceUrl:sources[f.source][1]})),tip:tips[i]||null};
 }
 function contextualTip(a){
  if(!a.series)return ["Empieza con tu rutina","Sigue la planificación del profe cuando entrenes; registra cada serie realizada."];
  if(a.loaded<a.parts)return ["Completa tus registros",a.loaded+" de "+a.parts+" registros de movimiento tienen carga y repeticiones válidas. Registra lo que conozcas, sin inventar datos."];
  return ["Revisa tus sensaciones","Completaste "+a.series+" series en "+a.sessions+" "+(a.sessions===1?"sesión":"sesiones")+". Comenta con tu profe cómo se sintieron antes de modificar cargas."];
 }
 function sportComparison(a,f){
  if(!f.kg||!Number.isFinite(a.kg)||a.kg<=0)return "";
  const ratio=a.kg/f.kg;
  return "Tus "+fmt(a.kg)+" kg acumulados representan "+(ratio<0.01?"menos de 0,01":fmt(ratio,2))+" veces la cifra de esa carga. Solo es una equivalencia numérica entre volumen y una ejecución.";
 }
 function sportContent(a,w){
  const edition=editorial(w);
  return {facts:edition.facts.map(f=>({...f,comparison:sportComparison(a,f)})),tips:[edition.tip||contextualTip(a),...(edition.tip?[contextualTip(a)]:[])]};
 }
 function renderEditorial(a,w){
  const content=sportContent(a,w);
  const facts=content.facts.length?'<section class="weekly-card weekly-editorial"><h3>Deporte en cifras</h3><div class="weekly-facts">'+content.facts.map(f=>'<article class="weekly-fact"><div class="weekly-fact-category">'+esc(f.category)+'</div><strong class="weekly-fact-value">'+esc(f.value)+'</strong><p>'+esc(f.text)+'</p>'+(f.comparison?'<p class="weekly-fact-comparison">'+esc(f.comparison)+'</p>':'')+'<a class="weekly-fact-source" href="'+esc(f.sourceUrl)+'" target="_blank" rel="noopener noreferrer">Fuente: '+esc(f.sourceName)+'</a></article>').join("")+'</div><p class="weekly-editorial-note">'+esc(editorialNote)+'</p></section>':'';
  return facts+'<section class="weekly-card weekly-editorial"><h3>Tips de entrenamiento</h3><div class="weekly-tips">'+content.tips.map(([title,body])=>'<article><strong>'+esc(title)+'</strong><p>'+esc(body)+'</p></article>').join("")+'</div><p class="weekly-editorial-note">Consejos generales; sigue la planificación de tu profe. <a class="weekly-fact-source" href="https://acsm.org/resistance-training-guidelines-update-2026/" target="_blank" rel="noopener noreferrer">ACSM</a> · <a class="weekly-fact-source" href="https://www.heart.org/en/healthy-living/exercise-and-physical-activity/fitness-basics/warm-up-cool-down" target="_blank" rel="noopener noreferrer">AHA</a></p></section>';
 }
 function editorialPDF(a,w){
  const content=sportContent(a,w);
  return [
   ...(content.facts.length?[["DEPORTE EN CIFRAS",...content.facts.flatMap(f=>[f.category+" · "+f.value+" | "+f.text+(f.comparison?" "+f.comparison:"")+" Fuente: "+f.sourceName+" (detalle en la app)."]),editorialNote]]:[]),
   ["TIPS DE ENTRENAMIENTO",...content.tips.map(([title,body])=>title+": "+body),tipsReference+" Sigue las indicaciones de tu profe."]
  ];
 }
 function pdfSections(a,previous,w){
  return [
   ["RADAR DE LA SEMANA",narrative(a),coverage(a)],
   ["ESTADÍSTICAS",fmt(a.reps,0)+" repeticiones registradas · "+(a.loaded?fmt(a.kg)+" kg acumulados":"Volumen sin datos")+" · "+a.groups.filter(g=>g.name!=="Otros").length+" grupos registrados.",a.peak?"Mayor carga individual registrada: "+a.peak.name+" · "+fmt(a.peak.lb*KG,2)+" kg.":"Sin carga individual positiva registrada.",comparison(a,previous)],
   ["VOLUMEN POR GRUPO",...a.groups.map(g=>g.name+": "+g.series+" series · "+(g.repsKnown?fmt(g.reps,0)+" reps · ":"")+(g.loaded?fmt(g.kg)+" kg acumulados":"sin volumen registrado"))],
   ["ACTIVIDAD POR SESIÓN",...a.days.map(d=>(date(d.date)||({1:"Sesión 1",3:"Sesión 2",5:"Sesión 3",2:"Sesión 4",4:"Sesión 5",6:"Sesión 6"}[d.day]||"Sesión"))+": "+d.series+" series · "+(d.loaded?fmt(d.kg)+" kg registrados":"sin volumen registrado"))],
   ...editorialPDF(a,w),
   ["CÓMO LEER EL INFORME",disclaimer]
  ].filter(s=>s.length>1);
 }
 function render(a,previous,w){
  const end=GymInsights.shift(w,6);
  const cards=[["Sesiones",a.sessions],["Series realizadas",fmt(a.series,0)],["Repeticiones registradas",a.repsKnown?fmt(a.reps,0):"—"],["Volumen registrado",a.loaded?fmt(a.kg)+" kg":"—"],["Grupos musculares",a.groups.filter(g=>g.name!=="Otros").length],["Series extra",a.extra]];
  return '<section class="weekly-hero"><div class="weekly-topline"><span class="weekly-signal">● Informe de actividad</span><span>'+esc(date(w))+' – '+esc(date(end))+'</span></div><h3>Tu semana en movimiento</h3><p>'+esc(narrative(a))+'</p>'+(a.kg>0?'<div class="weekly-mass"><span>VOLUMEN ACUMULADO</span><strong>'+esc(fmt(a.kg))+' <small>kg</small></strong></div>':'')+'</section>'+
   '<div class="weekly-grid">'+cards.map(([name,value])=>'<div class="weekly-stat"><span>'+esc(name)+'</span><strong>'+esc(value)+'</strong></div>').join("")+'</div>'+
   '<section class="weekly-card"><h3>Radar de resultados</h3><p>'+esc(comparison(a,previous))+'</p><p>'+esc(coverage(a))+' '+(a.expected?esc(a.plannedDone+" de "+a.expected+" series previstas de las sesiones registradas."):"")+'</p>'+(a.peak?'<div class="weekly-peak"><span>Mayor carga individual registrada</span><strong>'+esc(a.peak.name)+'</strong><b>'+esc(fmt(a.peak.lb*KG,2))+' kg</b></div>':'')+'</section>'+
   (a.groups.length?'<section class="weekly-card"><h3>Volumen por grupo muscular</h3><p class="muted">Volumen acumulado conocido, no una medición de fuerza.</p><div class="weekly-groups">'+a.groups.map(g=>'<div class="weekly-group"><div><strong>'+esc(g.name)+'</strong><b>'+esc(g.loaded?fmt(g.kg)+" kg":"Sin dato")+'</b></div><meter min="0" max="'+Math.max(1,a.groups[0].kg)+'" value="'+g.kg+'" aria-label="Volumen registrado de '+esc(g.name)+'"></meter><p>'+g.series+' series'+(g.repsKnown?' · '+esc(fmt(g.reps,0))+' reps':'')+(g.loaded<g.parts?' · '+g.loaded+'/'+g.parts+' con carga y reps':'')+'</p>'+'</div>').join("")+'</div></section>':'')+
   (a.days.length?'<section class="weekly-card"><h3>Tu actividad, sesión a sesión</h3><div class="weekly-days">'+a.days.map(d=>'<div><strong>'+esc({1:"Sesión 1",3:"Sesión 2",5:"Sesión 3",2:"Sesión 4",4:"Sesión 5",6:"Sesión 6"}[d.day]||"Sesión")+'</strong><small>'+esc(date(d.date))+'</small><b>'+d.series+' series</b><span>'+esc(d.loaded?fmt(d.kg)+" kg":"Sin dato de volumen")+'</span></div>').join("")+'</div></section>':'')+
   renderEditorial(a,w)+
   '<p class="weekly-method">'+esc(disclaimer)+'</p>';
 }
 return {aggregate,compare,equivalent,narrative,coverage,comparison,pdfSections,render,numeric,editorial,sportContent};
})();
