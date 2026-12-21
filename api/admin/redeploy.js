const DEFAULT_SUPABASE_URL = "https://lydpyjdvvxdortbbfgky.supabase.co";
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_YyeCKw1sxlqBwzofSTrG2A_m8dQAjp4";
const DEPLOY_HOOK_PREFIX = "https://api.vercel.com/v1/integrations/deploy/";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function json(status, body) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

async function getVerifiedUserId(request, supabaseUrl, supabaseKey) {
  const authorization = request.headers.get("authorization") || "";
  if (!authorization.toLowerCase().startsWith("bearer ")) return null;
  const token = authorization.slice(7).trim();
  if (!token) return null;

  const response = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { apikey: supabaseKey, Authorization: `Bearer ${token}` }
  });
  if (!response.ok) return null;
  const user = await response.json().catch(() => null);
  return typeof user?.id === "string" ? user.id : null;
}

export async function POST(request) {
  const ownerUserId = process.env.OWNER_USER_ID || "";
  const deployHookUrl = process.env.VERCEL_DEPLOY_HOOK_URL || "";
  const supabaseUrl = process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_ANON_KEY || DEFAULT_SUPABASE_PUBLISHABLE_KEY;

  if (!UUID_PATTERN.test(ownerUserId) || !deployHookUrl.startsWith(DEPLOY_HOOK_PREFIX)) {
    return json(503, { error: "Redeploy is not configured. Set OWNER_USER_ID and VERCEL_DEPLOY_HOOK_URL." });
  }

  let userId;
  try {
    userId = await getVerifiedUserId(request, supabaseUrl, supabaseKey);
  } catch (error) {
    console.error("Owner verification failed", error);
    return json(502, { error: "Could not verify the owner session." });
  }
  if (!userId) return json(401, { error: "A valid owner session is required." });
  if (userId !== ownerUserId) return json(403, { error: "Owner authorization required." });

  try {
    const hookResponse = await fetch(deployHookUrl, { method: "POST" });
    const data = await hookResponse.json().catch(() => ({}));
    if (!hookResponse.ok) {
      console.error("Deploy hook rejected the request", hookResponse.status);
      return json(502, { error: "Vercel did not accept the redeploy request." });
    }
    return json(202, { ok: true, jobId: data?.job?.id ?? null, state: data?.job?.state ?? "PENDING" });
  } catch (error) {
    console.error("Deploy hook request failed", error);
    return json(502, { error: "Could not reach the Vercel deploy hook." });
  }
}

export function GET() {
  return json(405, { error: "Use POST." });
}
