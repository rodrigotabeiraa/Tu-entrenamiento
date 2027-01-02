const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),origin='https://moti.test',storageKey='gym-moti-supabase-session';
const emails={'athlete@example.invalid':'athlete','coach@example.invalid':'coach','owner@example.invalid':'owner','temporary@example.invalid':'temporary'};
const userFor=role=>({id:role+'-fixture',email:role+'@example.invalid',app_metadata:role==='temporary'?{gym_password_change_required:true}:{},...(role==='owner'?{factors:[{id:'totp-fixture',factor_type:'totp',status:'verified',friendly_name:'MOTI Auth'}]}:{})});
const tokenFor=role=>role==='owner'?'owner-aal1':role+'-token';
const sessionFor=role=>({access_token:tokenFor(role),refresh_token:'fixture-refresh-'+role,expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,user:userFor(role)});
const roles={'athlete-token':'athlete','coach-token':'coach','owner-aal1':'owner','owner-aal2':'owner','temporary-token':'temporary'};
(async()=>{
 // Optional local Chromium package, installed outside this repository.
 const packed=process.env.MOTI_CHROMIUM_MODULE?require(process.env.MOTI_CHROMIUM_MODULE):null;
 const browser=await chromium.launch({executablePath:packed?await packed.executablePath():process.env.MOTI_CHROME_PATH,headless:true,args:packed?packed.args.filter(a=>a!=='--single-process'):['--no-sandbox']});
 const calls=[],errors=[];
 try{
 const context=await browser.newContext({viewport:{width:390,height:844},timezoneId:'America/Montevideo'});
 context.on('page',page=>page.on('pageerror',e=>errors.push(e.message)));
 await context.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),method=req.method(),auth=req.headers().authorization?.replace('Bearer ','')||'',role=roles[auth],body=req.postDataJSON();
  if(url.origin===origin){
   const file=path.resolve(root,'.'+decodeURIComponent(url.pathname)+(url.pathname.endsWith('/')?'index.html':''));
   if(!file.startsWith(root+'/')||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404,body:''});
   const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'}[path.extname(file)]||'application/octet-stream';
   return route.fulfill({path:file,contentType:mime});
  }
  if(url.hostname!=='sqfziboliplkftfwwfxk.supabase.co')return route.fulfill({status:404,body:''});
  const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'};
  const reply=(data,status=200)=>route.fulfill({status,contentType:'application/json',headers,...(status===204?{}:{body:JSON.stringify(data)})});
  if(method==='OPTIONS')return reply(null,204);
  calls.push({path:url.pathname,query:url.search,method,auth});
  const p=url.pathname;
  if(p.endsWith('/token')){
   const r=emails[body.email];
   return r&&body.password==='fixture-password'?reply(sessionFor(r)):reply({error_code:'invalid_credentials'},400);
  }
  if(p.endsWith('/gym-sign-in'))return body.username==='fixture-alias'&&body.password==='fixture-password'?reply(sessionFor('athlete')):reply({},401);
  if(p.endsWith('/logout'))return reply(null,204);
  if(p.endsWith('/auth/v1/user'))return role?reply(userFor(role)):reply({},401);
  if(p.endsWith('/gym_profiles')){
   if(!role||role==='owner')return reply([]);
   const own={id:role+'-fixture',role:role==='coach'?'coach':'athlete',display_name:role==='coach'?'Entrenador ficticio':'Atleta ficticio',legacy_key:null,is_active:true,session_count:3};
   return reply(req.headers().accept?.includes('object+json')?own:[own]);
  }
  if(p.endsWith('/gym_routines'))return reply([]);
  if(p.endsWith('/gym_can_access_training'))return reply(true);
  if(p.endsWith('/moti_pilot_owner_ready'))return reply(role==='owner');
  if(p.endsWith('/factors/totp-fixture/challenge'))return reply({id:'challenge-fixture'});
  if(p.endsWith('/factors/totp-fixture/verify'))return body?.code==='123456'&&role==='owner'?reply({access_token:'owner-aal2'}):reply({error_code:'mfa_verification_failed'},422);
  if(p.endsWith('/moti_pilot_summary'))return auth==='owner-aal2'?reply({athletes:2,coaches:1,new_accounts_7d:2,active_7d:2,routine_assignments:2,session_records_7d:5,open_reports:0}):reply({},403);
  if(p.endsWith('/moti_pilot_inbox'))return auth==='owner-aal2'?reply([]):reply({},403);
  if(method==='GET'&&p.startsWith('/rest/v1/'))return reply([]);
  return reply({},403);
 });
 const page=await context.newPage();
 const sportsLogin=async(email)=>{
  await page.locator('#loginEmail').fill(email);await page.locator('#loginPassword').fill('fixture-password');
  await page.locator('#loginForm button[type=submit]').click();
 };
 const adminLogin=async(p,email)=>{
  await p.locator('#adminEmail').fill(email);await p.locator('#adminPassword').fill('fixture-password');
  await p.locator('#adminLogin button[type=submit]').click();
 };
 const stored=p=>p.evaluate(k=>localStorage.getItem(k),storageKey);
 const overflow=async p=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await page.goto(origin+'/');
 await page.locator('#authGate .moti-admin-entry').waitFor({state:'visible'});
 for(const width of [320,390]){
  await page.setViewportSize({width,height:844});await overflow(page);

 }
 // An owner entering the sports form never receives a persistent sports session.
 await sportsLogin('owner@example.invalid');
 await page.getByText('Esta cuenta no tiene acceso deportivo.',{exact:false}).waitFor();
 assert.equal(await stored(page),null);
 assert.ok(calls.some(c=>c.path.endsWith('/logout')&&c.query==='?scope=local'&&c.auth==='owner-aal1'));
 await page.locator('#authGate .moti-admin-entry').click();
 await page.waitForURL(origin+'/moti-admin.html');
 await page.locator('#adminLogin').waitFor({state:'visible'});await overflow(page);

 // A sporting account does not gain Admin access.
 const before=calls.length;
 await adminLogin(page,'athlete@example.invalid');
 await page.getByText('Esta cuenta no tiene acceso administrativo.').waitFor();
 assert.equal(await page.locator('#adminPanel').isVisible(),false);
 assert.ok(!calls.slice(before).some(c=>c.path.includes('/factors/')||c.path.endsWith('/moti_pilot_summary')));
 // Owner enters from main page, must complete MFA before summary can be requested.
 await adminLogin(page,'owner@example.invalid');
 await page.locator('#adminFactor').waitFor({state:'visible'});
 assert.equal(await page.locator('#adminPanel').isVisible(),false);
 assert.equal(await stored(page),null);
 await page.locator('#adminCode').fill('000000');await page.locator('#adminVerify').click();
 await page.getByText('El código no coincide.',{exact:false}).waitFor();
 assert.equal(await page.locator('#adminPanel').isVisible(),false);
 assert.ok(!calls.some(c=>c.path.endsWith('/moti_pilot_summary')));
 await page.locator('#adminCode').fill('123456');await page.locator('#adminVerify').click();
 await page.locator('#adminPanel').waitFor({state:'visible'});
 await page.getByText('Acceso verificado.').waitFor();await overflow(page);
 assert.equal(await stored(page),null);
 assert.ok(calls.filter(c=>c.path.endsWith('/moti_pilot_summary')).every(c=>c.auth==='owner-aal2'));
 await page.locator('.admin-back a').click();await page.waitForURL(origin+'/');
 await sportsLogin('temporary@example.invalid');await page.locator('#passwordChangeGate').waitFor({state:'visible'});
 await page.locator('#passwordChangeExit').click();await page.locator('#authGate').waitFor({state:'visible'});
 // Existing ordinary coach and athlete routes still work from the same portal.
 await sportsLogin('coach@example.invalid');await page.locator('iframe.coachPanel').waitFor({state:'visible'});
 assert.equal(JSON.parse(await stored(page)).user.id,'coach-fixture');
 await page.locator('#logout').click();await page.locator('#authGate').waitFor({state:'visible'});
 await sportsLogin('fixture-alias');await page.locator('#athleteStart').waitFor({state:'visible'});
 assert.equal(JSON.parse(await stored(page)).user.id,'athlete-fixture');
 await page.locator('[data-moti-nav=profile]').click();await page.locator('#athleteProfileMenu .moti-admin-entry').waitFor({state:'visible'});
 await overflow(page);
 const [adminTab]=await Promise.all([context.waitForEvent('page'),page.locator('#athleteProfileMenu .moti-admin-entry').click()]);
 await adminTab.waitForURL(origin+'/moti-admin.html');await adminLogin(adminTab,'owner@example.invalid');await adminTab.locator('#adminFactor').waitFor({state:'visible'});
 await adminTab.locator('#adminCode').fill('123456');await adminTab.locator('#adminVerify').click();
 await adminTab.locator('#adminPanel').waitFor({state:'visible'});
 assert.equal(JSON.parse(await stored(page)).user.id,'athlete-fixture');assert.equal(JSON.parse(await stored(adminTab)).user.id,'athlete-fixture');
 await adminTab.locator('#adminLogout').click();await adminTab.locator('#adminLogin').waitFor({state:'visible'});
 assert.equal(JSON.parse(await stored(page)).user.id,'athlete-fixture');
 assert.ok(!calls.some(c=>c.path.endsWith('/logout')&&c.auth.startsWith('owner')&&c.query!=='?scope=local'));
 assert.equal(errors.length,0,errors.join('\n'));
 console.log(JSON.stringify({checks:['main login navigation 320/390','owner rejected by sports form without persisted credentials','athlete rejected by admin','wrong TOTP rejected','AAL2 verified','admin return','temporary password gate','coach iframe','athlete alias','profile opens admin in separate tab','athlete session preserved when admin closes','no JS errors'],mockRequests:calls.length,errors}));
 await context.close();
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
