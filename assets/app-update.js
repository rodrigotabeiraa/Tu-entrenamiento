// A release check is deliberately informational. Never reload a workout
// automatically; the caller must confirm that their local changes are safe.
const GymAppUpdate=(()=>{
 const BUILD=2027010226;
 const LABEL="02/01/2027 · r26";
 function isNewer(manifest,current=BUILD){
  return Number.isSafeInteger(manifest?.build)&&manifest.build>current;
 }
 async function check(fetcher=fetch){
  try{
   const res=await fetcher("app-version.json?t="+Date.now(),{cache:"no-store",credentials:"same-origin"});
   if(!res.ok)return false;
   return isNewer(await res.json());
  }catch{return false}
 }
 function reloadUrl(href){
  const url=new URL(href);
  url.searchParams.set("v",String(Date.now()));
  return url.toString();
 }
 return {BUILD,LABEL,isNewer,check,reloadUrl};
})();
