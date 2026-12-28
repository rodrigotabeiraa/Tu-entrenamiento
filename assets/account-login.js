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
