const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const context = vm.createContext({});
for (const file of ["assets/account-login.js", "assets/report-validation.js"]) {
  vm.runInContext(read(file), context, { filename: file });
}

const {readRememberedGymIdentifier, rememberGymIdentifier, isGymReport,
  isGymReportSession, isGymReportExercise} = context;
const key = "gym-moti-remembered-login";
function storageWith(raw) {
  const values = new Map(raw === undefined ? [] : [[key, raw]]);
  return {
    getItem: name => values.get(name) ?? null,
    setItem: (name, value) => values.set(name, value),
    removeItem: name => values.delete(name)
  };
}

test("legacy remembered passwords are removed while the alias survives", () => {
  const storage = storageWith(JSON.stringify({identifier:"moti-user",password:"example-only"}));
  assert.equal(readRememberedGymIdentifier(storage), "moti-user");
  assert.deepEqual(JSON.parse(storage.getItem(key)), {identifier:"moti-user"});
});

test("legacy email-only entry is migrated, without keeping extra fields", () => {
  const storage = storageWith(JSON.stringify({email:"athlete@example.test",password:"example-only"}));
  assert.equal(readRememberedGymIdentifier(storage), "athlete@example.test");
  assert.deepEqual(JSON.parse(storage.getItem(key)), {identifier:"athlete@example.test"});
});

test("malformed legacy entries are removed", () => {
  for (const raw of ["broken-json", JSON.stringify({password:"example-only"}), "null"]) {
    const storage = storageWith(raw);
    assert.equal(readRememberedGymIdentifier(storage), "");
    assert.equal(storage.getItem(key), null);
  }
});

test("remember and forget store the identifier exclusively", () => {
  const storage = storageWith();
  rememberGymIdentifier(" moti-user ", true, storage);
  assert.deepEqual(JSON.parse(storage.getItem(key)), {identifier:"moti-user"});
  rememberGymIdentifier("moti-user", false, storage);
  assert.equal(storage.getItem(key), null);
});

test("legacy unsafe value is removed when migration cannot rewrite it", () => {
  const storage = storageWith(JSON.stringify({identifier:"moti-user",password:"example-only"}));
  storage.setItem = () => { throw new Error("storage unavailable"); };
  assert.equal(readRememberedGymIdentifier(storage), "");
  assert.equal(storage.getItem(key), null);
});

const exercise = {
 name:"Press de pecho", sets:3, checks:[true,false,true],
 logs:[{weights:["20"],reps:["12"]},null,{weights:[],reps:[10]}]
};
const session = {day:1, date:"2026-12-28", exercises:[exercise]};
const report = {type:"gym-report-v3", person:"test",name:"Prueba",week:"2026-12-28",sessions:[session]};

test("normal reports, legacy sessions without dates and inherited weights remain valid", () => {
  assert.equal(isGymReport(report), true);
  assert.equal(isGymReportSession({...session,date:undefined}), true);
  assert.equal(isGymReportExercise({...exercise,isExtra:true,parts:[{label:"Movimiento",kind:"chest"}]}), true);
  assert.equal(isGymReport({...report,sessions:[]}), true);
});

test("unsafe series values and malformed shapes are rejected", () => {
  for (const sets of ["3", "<b>test</b>", null, 0, 2.5, 31, {}, Infinity]) {
    assert.equal(isGymReportExercise({...exercise,sets}), false);
  }
  for (const bad of [
    null, {...exercise,checks:"true"}, {...exercise,checks:[1]},
    {...exercise,parts:"broken"}, {...exercise,logs:[false]},
    {...exercise,logs:[{weights:{unexpected:1}}]}
  ]) assert.equal(isGymReportExercise(bad), false);
  assert.equal(isGymReport({...report,sessions:[{...session,exercises:[{...exercise,sets:"3"}]}]}), false);
});

test("both HTML pages have syntactically valid inline scripts", () => {
  for (const file of ["index.html","Area-del-profe.html"]) {
    let count = 0;
    for (const match of read(file).matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      if (/\bsrc\s*=/.test(match[1])) continue;
      new vm.Script(match[2],{filename:file});
      count++;
    }
    assert.ok(count > 0);
  }
});

test("coach report loader and renderer accept valid data, skip invalid data, escape untrusted text", async () => {
  const html = read("Area-del-profe.html");
  const getFunction = (name, following) => html.slice(
    html.indexOf("function " + name + "("), html.indexOf("function " + following + "("));
  const valid = {...exercise,name:"<b>exercise</b>",logs:[{weights:["<b>weight</b>"],reps:["12"]}]};
  const invalid = {...exercise,name:"Unexpected series value",sets:"<b>invalid</b>"};
  const cloudRows = [
    {profile_id:"test-id",week_start:"2026-12-28",training_day:1,trained_on:"2026-12-28",exercises:[valid]},
    {profile_id:"test-id",week_start:"2026-12-28",training_day:3,trained_on:"2026-12-30",exercises:[invalid]}
  ];
  const query = {select(){return this},order(){return this},page(){return Promise.resolve({data:cloudRows,error:null})}};
  const elements = {};
  const ctx = vm.createContext({
    gymSupabase:{from:()=>query}, teacherUser:{id:"test-coach"}, profileIds:{test:"test-id"},plans:{test:{name:"Atleta"}},
    reports:[], rejectedCloudSessions:0,rejectedCachedReports:[],
    reportFilter:null,labels:{1:"Lunes",3:"Miércoles",5:"Viernes"},
    document:{querySelectorAll:()=>[]},
    el:selector=>elements[selector]??=( {}),
    message:()=>{},save:()=>{},renderCoachBodyPanel:()=>{},renderCoachProgressPanel:()=>{},refreshTeacherReports:()=>{}
  });
  vm.runInContext(read("assets/report-validation.js"),ctx);
  vm.runInContext(read("assets/session-sync.js"),ctx);
  vm.runInContext(read("assets/routine-versions.js"),ctx);
  vm.runInContext(read("assets/adaptive-coach.js"),ctx);
  vm.runInContext(read("assets/training-loads.js"),ctx);
  vm.runInContext(read("assets/exercise-alternatives.js"),ctx);
  vm.runInContext(html.split("\n").find(line=>line.startsWith("const h=")),ctx);
  vm.runInContext(getFunction("logSummary","read"),ctx);
  vm.runInContext("async "+getFunction("loadCloudTeacherReports","saveCloudPlan").replace(/async\s*$/,""),ctx);
  vm.runInContext(getFunction("renderReports","renderCoachProgressPanel"),ctx);
  await ctx.loadCloudTeacherReports();
  assert.equal(ctx.rejectedCloudSessions,1);
  assert.equal(ctx.reports.length,1);
  assert.equal(ctx.reports[0].sessions.length,1);
  ctx.renderReports();
  assert.match(elements["#reportPanel"].innerHTML,/&lt;b&gt;exercise&lt;\/b&gt;/);
  assert.match(elements["#reportPanel"].innerHTML,/&lt;b&gt;weight&lt;\/b&gt;/);
  assert.match(elements["#reportPanel"].innerHTML,/Hay registros con formato no válido/);
  assert.doesNotMatch(elements["#reportPanel"].innerHTML,/<b>(invalid|exercise|weight)<\/b>/);
  assert.doesNotMatch(elements["#reportPanel"].innerHTML,/Unexpected series value/);
  // Imported input traverses the actual onchange handler in the coach page.
  const file={text:async()=>JSON.stringify({...report,sessions:[{...session,exercises:[invalid]}]})};
  await elements["#reportsFile"].onchange({target:{files:[file]}});
  assert.equal(ctx.reports.length,1);
  assert.doesNotMatch(elements["#reportPanel"].innerHTML,/Unexpected series value/);
});
