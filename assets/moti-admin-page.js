// Never persist or forward an invite/recovery token; remove it from the URL before use.
(()=>{
 const fragment=new URLSearchParams(location.hash.slice(1));
 const type=fragment.get("type");
 const setupToken=["invite","recovery"].includes(type)?fragment.get("access_token"):null;
 if(location.hash)history.replaceState(null,"",location.pathname+location.search);
 GymPilotAdmin.start(document,undefined,setupToken);
})();
