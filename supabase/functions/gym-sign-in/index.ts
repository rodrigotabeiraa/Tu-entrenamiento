import { createClient } from "npm:@supabase/supabase-js@2";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
  "Content-Type": "application/json",
};

function configuredKeys(name: string, legacy: string) {
  const fallback = Deno.env.get(legacy);
  const keys: string[] = fallback ? [fallback] : [];
  try {
    const dictionary = JSON.parse(Deno.env.get(name) || "{}");
    for (const key of Object.values(dictionary)) {
      if (typeof key === "string" && key) keys.push(key);
    }
  } catch {}
  return keys;
}

const reply = (status: number, data: unknown) =>
  new Response(JSON.stringify(data), { status, headers });
const unavailable = () => reply(503, { message:"Todavía no está disponible el acceso por usuario. Puedes entrar con tu correo." });
const invalid = () => reply(401, { message:"Revisa el usuario y la contraseña." });
const options = { auth:{ persistSession:false, autoRefreshToken:false, detectSessionInUrl:false } };

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response(null, { status:204, headers });
  if (request.method !== "POST") return reply(405, { message:"Método no permitido." });
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = configuredKeys("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY")[0];
  const publicKey = request.headers.get("apikey") || "";
  if (!url || !serviceKey) return unavailable();
  if (!configuredKeys("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY").includes(publicKey)) {
    return reply(401, { message:"No se pudo validar la conexión." });
  }

  let body;
  try { body = await request.json(); } catch { return invalid(); }
  const alias = typeof body?.username === "string" ? body.username.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(alias) || !password || password.length > 1024) return invalid();

  try {
    const admin = createClient(url, serviceKey, options);
    const { data:email, error:lookupError } = await admin.rpc("gym_login_email", { requested_login:alias });
    if (lookupError) return unavailable();

    // Supabase Auth verifies the password and issues the account's normal session.
    // Unknown aliases also go through Auth so they receive the same failure response.
    const client = createClient(url, publicKey, options);
    const { data, error } = await client.auth.signInWithPassword({
      email:email || "unknown-gym-account@invalid.example", password,
    });
    if (error?.status === 429) return reply(429, { message:"Hubo muchos intentos. Espera un momento y vuelve a intentar." });
    if (!email || error || !data.session) return invalid();
    return reply(200, { ...data.session, user:data.user });
  } catch {
    return unavailable();
  }
});
