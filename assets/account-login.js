// Remember only the identifier. Passwords belong in the browser's password manager.
const gymRememberedLoginKey = "gym-moti-remembered-login";

function readRememberedGymIdentifier(storage) {
  try {
    storage = storage || localStorage;
    const raw = storage.getItem(gymRememberedLoginKey);
    if (raw === null) return "";
    let saved;
    try { saved = JSON.parse(raw); }
    catch {
      storage.removeItem(gymRememberedLoginKey);
      return "";
    }
    const candidate = saved?.identifier || saved?.email;
    const identifier = typeof candidate === "string" ? candidate.trim() : "";
    // Rewrite legacy entries immediately, including those containing a password.
    if (identifier) {
      const clean = JSON.stringify({identifier});
      if (raw !== clean) storage.setItem(gymRememberedLoginKey, clean);
    } else {
      storage.removeItem(gymRememberedLoginKey);
    }
    return identifier;
  } catch {
    // If a rewrite fails, try to remove the unsafe legacy value instead.
    try { storage?.removeItem(gymRememberedLoginKey); } catch {}
    return "";
  }
}

function rememberGymIdentifier(identifier, remember, storage) {
  try {
    storage = storage || localStorage;
    if (remember && typeof identifier === "string" && identifier.trim()) {
      storage.setItem(gymRememberedLoginKey, JSON.stringify({identifier:identifier.trim()}));
    } else {
      storage.removeItem(gymRememberedLoginKey);
    }
  } catch {
    try { storage?.removeItem(gymRememberedLoginKey); } catch {}
  }
}

async function requestGymUsernameSession(base, key, username, password) {
  try {
    const response = await fetch(base + "/functions/v1/gym-sign-in", {
      method:"POST",
      headers:{apikey:key,"Content-Type":"application/json"},
      body:JSON.stringify({username,password})
    });
    const payload = await response.json().catch(()=>null);
    if (response.ok && payload?.access_token && payload.user) return {data:payload,error:null};
    if (response.status === 401) return {data:null,error:{message:"Revisa el usuario y la contraseña."}};
    if (response.status === 429) return {data:null,error:{message:"Hubo muchos intentos. Espera un momento y vuelve a intentar."}};
  } catch {}
  return {data:null,error:{message:"No se pudo ingresar con usuario. Puedes intentarlo con tu correo."}};
}

// A valid Auth login is not necessarily a sports account. Check the caller's
// own server-authorized profile *before* saving a sports session. In particular,
// a platform-owner password-only session must not be stored by this client.
async function gymSportsProfileAccess(base,key,session,fetcher=fetch) {
  if(!session?.access_token||typeof session.user?.id!=="string"||!session.user.id)
    return {ok:false,code:"gym_sports_access_unavailable"};
  try {
    const params=new URLSearchParams({select:"id,role",id:"eq."+session.user.id});
    const response=await fetcher(base+"/rest/v1/gym_profiles?"+params,{
      method:"GET",cache:"no-store",headers:{apikey:key,Authorization:"Bearer "+session.access_token}
    });
    if(!response.ok)return {ok:false,code:"gym_sports_access_unavailable"};
    const rows=await response.json();
    if(!Array.isArray(rows))return {ok:false,code:"gym_sports_access_unavailable"};
    if(rows.length===1&&rows[0]?.id===session.user.id&&["athlete","coach"].includes(rows[0]?.role))return {ok:true};
    return {ok:false,code:"gym_sports_profile_required"};
  }catch{return {ok:false,code:"gym_sports_access_unavailable"}}
}

// Revoke only the rejected provisional session, never all sessions of the
// account (the owner may already have a separate verified Admin session).
async function gymDiscardAuthSession(base,key,session,fetcher=fetch) {
  if(!session?.access_token)return;
  try{await fetcher(base+"/auth/v1/logout?scope=local",{
    method:"POST",cache:"no-store",headers:{apikey:key,Authorization:"Bearer "+session.access_token}
  })}catch{}
}

function gymAccountActions(base,key,getSession,storeUser) {
  async function request(path,method,body) {
    try {
      const session=await getSession();
      if(!session?.access_token)return {error:{code:"session_not_found"}};
      const response=await fetch(base+"/auth/v1/"+path,{
        method,
        headers:{apikey:key,Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},
        ...(body?{body:JSON.stringify(body)}:{})
      });
      const data=await response.json().catch(()=>null);
      if(!response.ok)return {error:{code:data?.code||data?.error_code,status:response.status}};
      if(path==="user"){
        if(!data?.id||data.id!==session.user.id)return {error:{code:"invalid_user_response"}};
        storeUser(data);
      }
      return {data,error:null};
    }catch{
      return {error:{code:"network_error"}};
    }
  }
  return {
    getAccount:()=>request("user","GET"),
    updateDisplayName:displayName=>request("user","PUT",{data:{display_name:displayName}}),
    updateEmail:email=>request("user","PUT",{email}),
    changePassword:({currentPassword,newPassword,code})=>request("user","PUT",{
      current_password:currentPassword,password:newPassword,...(code?{nonce:code}:{})
    }),
    requestPasswordCode:()=>request("reauthenticate","GET")
  };
}
