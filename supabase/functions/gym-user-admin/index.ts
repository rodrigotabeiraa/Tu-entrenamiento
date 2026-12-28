import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json"
};
const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: cors });

function secretKey(): string {
  const dictionary = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (dictionary) {
    try {
      const keys = JSON.parse(dictionary);
      if (typeof keys.default === "string") return keys.default;
      const first = Object.values(keys).find(value => typeof value === "string");
      if (typeof first === "string") return first;
    } catch {}
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (request.method !== "POST") return reply(405, { error: "Método no permitido." });

  const token = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return reply(401, { error: "Inicia sesión como profe para continuar." });

  const url = Deno.env.get("SUPABASE_URL") || "";
  const key = secretKey();
  if (!url || !key) return reply(500, { error: "Falta configurar la clave segura de Supabase en la función." });

  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await admin.auth.getUser(token);
  const caller = authData.user;
  if (authError || !caller) return reply(401, { error: "La sesión expiró. Inicia sesión otra vez." });

  const { data: callerProfile, error: profileError } = await admin
    .from("gym_profiles").select("role").eq("id", caller.id).maybeSingle();
  if (profileError || callerProfile?.role !== "coach") {
    return reply(403, { error: "Solo el profe puede administrar cuentas." });
  }

  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return reply(400, { error: "Solicitud inválida." }); }

  if (body.action === "create_user") {
    const email = String(body.email || "").trim().toLowerCase();
    const displayName = String(body.displayName || "").trim();
    const password = String(body.password || "");
    if (!/^\S+@\S+\.\S+$/.test(email) || displayName.length < 1 || displayName.length > 60 || password.length < 8 || password.length > 128) {
      return reply(400, { error: "Ingresa nombre, correo válido y contraseña temporal de al menos 8 caracteres." });
    }
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: displayName }
    });
    if (error || !data.user) return reply(400, { error: error?.message || "No se pudo crear la cuenta." });

    const { error: upsertError } = await admin.from("gym_profiles").upsert({
      id: data.user.id,
      display_name: displayName,
      role: "athlete"
    }, { onConflict: "id" });
    if (upsertError) {
      await admin.auth.admin.deleteUser(data.user.id);
      return reply(500, { error: "No se pudo crear el perfil de entrenamiento." });
    }
    return reply(200, { user: { id: data.user.id, email, display_name: displayName, role: "athlete" } });
  }

  if (body.action === "reset_password") {
    const userId = String(body.userId || "");
    const password = String(body.password || "");
    if (!/^[0-9a-f-]{36}$/i.test(userId) || password.length < 8 || password.length > 128) {
      return reply(400, { error: "La contraseña temporal debe tener al menos 8 caracteres." });
    }
    const { data: target, error: targetError } = await admin
      .from("gym_profiles").select("id,role").eq("id", userId).maybeSingle();
    if (targetError || !target || target.role !== "athlete") {
      return reply(404, { error: "No se encontró esa cuenta de usuario." });
    }
    const { error } = await admin.auth.admin.updateUserById(userId, { password });
    if (error) return reply(400, { error: error.message || "No se pudo cambiar la contraseña." });
    return reply(200, { ok: true });
  }

  return reply(400, { error: "Acción no reconocida." });
});


