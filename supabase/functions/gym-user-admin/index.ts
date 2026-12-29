import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store"
};
const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: cors });

const validPassword = (value: unknown): value is string =>
  typeof value === "string" && value.length >= 8 && new TextEncoder().encode(value).length <= 72;
const tempMetadata = () => ({
  gym_password_change_required: true,
  gym_password_reset_id: crypto.randomUUID()
});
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
    .from("gym_profiles").select("role,is_active").eq("id", caller.id).maybeSingle();
  if (profileError || !callerProfile) return reply(403, { error: "No tienes acceso a esta cuenta." });

  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return reply(400, { error: "Solicitud inválida." }); }
  if (!body || typeof body !== "object") return reply(400, { error: "Solicitud inválida." });

  // Only the authenticated athlete can complete their own temporary password.
  // Reauthenticate through Supabase Auth; never accept a client-supplied user ID.
  if (body.action === "complete_password_change") {
    if (callerProfile.role !== "athlete" || !callerProfile.is_active ||
        caller.app_metadata?.gym_password_change_required !== true || !caller.email) {
      return reply(403, { error: "Esta cuenta no tiene un cambio de contraseña pendiente. Vuelve a iniciar sesión." });
    }
    const currentPassword = body.currentPassword;
    const newPassword = body.newPassword;
    if (typeof currentPassword !== "string" || !currentPassword || currentPassword.length > 128 ||
        !validPassword(newPassword) || currentPassword === newPassword) {
      return reply(400, { error: "Elige una contraseña diferente, de al menos 8 caracteres y hasta 72 bytes." });
    }
    const publicKey = request.headers.get("apikey") || "";
    if (!publicKey) return reply(401, { error: "No se pudo validar la conexión." });
    const proofClient = createClient(url, publicKey, { auth: { persistSession:false, autoRefreshToken:false, detectSessionInUrl:false } });
    const { data: proof, error: proofError } = await proofClient.auth.signInWithPassword({
      email: caller.email, password: currentPassword
    });
    if (proofError?.status === 429) return reply(429, { error: "Demasiados intentos. Espera un momento." });
    if (proofError || proof.user?.id !== caller.id || !proof.session) {
      return reply(400, { error: "La contraseña temporal no es correcta." });
    }
    try {
      // Confirm that no different reset has superseded this one.
      const { data: fresh, error: freshError } = await admin.auth.admin.getUserById(caller.id);
      if (freshError || !fresh.user ||
          fresh.user.app_metadata?.gym_password_change_required !== true ||
          fresh.user.app_metadata?.gym_password_reset_id !== caller.app_metadata?.gym_password_reset_id) {
        return reply(409, { error: "La contraseña temporal cambió. Vuelve a iniciar sesión." });
      }
      const { error: changeError } = await admin.auth.admin.updateUserById(caller.id, {
        password: newPassword,
        app_metadata: {
          gym_password_change_required: false,
          gym_password_reset_id: null,
          gym_password_changed_at: new Date().toISOString()
        }
      });
      if (changeError) return reply(400, { error: "No se pudo guardar la contraseña. Elige otra e inténtalo de nuevo." });
      // Invalidate earlier refresh sessions. RLS also denies pre-change sessions.
      try { await admin.auth.admin.signOut(proof.session.access_token, "global"); } catch {}
      return reply(200, { ok: true });
    } finally {
      // The proof session is never returned to the browser.
      try { await admin.auth.admin.signOut(proof.session.access_token, "local"); } catch {}
    }
  }

  if (callerProfile.role !== "coach") {
    return reply(403, { error: "Solo el profe puede administrar cuentas." });
  }

  if (body.action === "create_user") {
    const email = String(body.email || "").trim().toLowerCase();
    const displayName = String(body.displayName || "").trim();
    const password = String(body.password || "");
    if (!/^\S+@\S+\.\S+$/.test(email) || displayName.length < 1 || displayName.length > 60 || !validPassword(password)) {
      return reply(400, { error: "Ingresa nombre, correo válido y contraseña temporal de al menos 8 caracteres." });
    }
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: displayName },
      app_metadata: tempMetadata()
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
    if (!/^[0-9a-f-]{36}$/i.test(userId) || !validPassword(password)) {
      return reply(400, { error: "La contraseña temporal debe tener al menos 8 caracteres." });
    }
    const { data: target, error: targetError } = await admin
      .from("gym_profiles").select("id,role").eq("id", userId).maybeSingle();
    if (targetError || !target || target.role !== "athlete") {
      return reply(404, { error: "No se encontró esa cuenta de usuario." });
    }
    const { error } = await admin.auth.admin.updateUserById(userId, { password, app_metadata: tempMetadata() });
    if (error) return reply(400, { error: error.message || "No se pudo cambiar la contraseña." });
    return reply(200, { ok: true });
  }

  return reply(400, { error: "Acción no reconocida." });
});


