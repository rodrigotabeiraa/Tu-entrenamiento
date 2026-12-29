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
