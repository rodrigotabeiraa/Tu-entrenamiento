const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const coach=fs.readFileSync(path.join(__dirname,"../Area-del-profe.html"),"utf8");
const css=fs.readFileSync(path.join(__dirname,"../assets/coach.css"),"utf8");
test("create athlete password starts masked and has a separate accessible non-submit button",()=>{
 const dialog=coach.match(/<dialog id="newUserDialog"[\s\S]*?<\/dialog>/)[0];
 assert.match(dialog,/<label for="newUserPassword">Contraseña temporal<\/label>/);
 assert.match(dialog,/<input id="newUserPassword" type="password" autocomplete="new-password" minlength="8" maxlength="128" required>/);
 assert.match(dialog,/<button[^>]+id="toggleNewUserPassword" type="button" aria-controls="newUserPassword" aria-label="Mostrar contraseña" aria-pressed="false">Mostrar<\/button>/);
 assert.match(css,/\.coach-create-password-controls input\s*\{[^}]*min-width:0/);
});
test("password toggling preserves the exact value, resets on reopen and clears on dialog close",()=>{
 const input={type:"password",value:"Temporary-123 "},button={textContent:"Mostrar",attributes:{},setAttribute(k,v){this.attributes[k]=v}};
 const dialog={addEventListener(event,fn){assert.equal(event,"close");this.closeHandler=fn},showModal(){this.open=true}};
 const form={reset(){input.value=""}},status={};
 const map={"#newUserPassword":input,"#toggleNewUserPassword":button,"#newUserDialog":dialog,"#newUserForm":form,"#newUserMessage":status};
 const context=vm.createContext({el:s=>map[s]});
 vm.runInContext(coach.slice(coach.indexOf("function setNewUserPasswordVisible("),coach.indexOf("function openResetAthletePassword(")),context);
 vm.runInContext(coach.slice(coach.indexOf('el("#toggleNewUserPassword").onclick'),coach.indexOf('el("#toggleTeacherPassword").onclick')),context);
 button.onclick();
 assert.equal(input.type,"text");assert.equal(input.value,"Temporary-123 ");
 assert.equal(button.textContent,"Ocultar");assert.equal(button.attributes["aria-pressed"],"true");assert.equal(button.attributes["aria-label"],"Ocultar contraseña");
 button.onclick();
 assert.equal(input.type,"password");assert.equal(input.value,"Temporary-123 ");
 assert.equal(button.textContent,"Mostrar");assert.equal(button.attributes["aria-pressed"],"false");
 button.onclick();dialog.closeHandler();assert.equal(input.type,"password");assert.equal(input.value,"");
 input.value="old";button.onclick();context.openCreateAthlete();
 assert.equal(dialog.open,true);assert.equal(input.type,"password");assert.equal(input.value,"");assert.equal(button.textContent,"Mostrar");
 assert.match(coach,/email:el\("#newUserEmail"\)\.value\.trim\(\),password:el\("#newUserPassword"\)\.value/);
});
