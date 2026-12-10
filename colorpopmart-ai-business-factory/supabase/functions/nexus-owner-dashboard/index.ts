import { createClient } from "@supabase/supabase-js";

const SHOP_DOMAIN = "colorpopmart2.myshopify.com";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Content-Type": "application/json",
};

function reply(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: cors });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "GET") return reply(405, { error: "GET required." });

  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return reply(401, { error: "A signed-in Supabase owner session is required." });

  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? (() => {
    try { return JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}").default ?? ""; } catch { return ""; }
  })();
  if (!url || !anonKey || !serviceKey) return reply(503, { error: "Supabase server configuration is incomplete." });

  const authClient = createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  if (authError || !authData.user) return reply(401, { error: "Invalid or expired Supabase session." });

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: owner, error: ownerError } = await admin
    .from("nexus_owner_guard")
    .select("owner_user_id")
    .eq("singleton", true)
    .maybeSingle();
  if (ownerError || !owner) return reply(503, { error: "NEXUS owner guard is not configured." });
  if (owner.owner_user_id !== authData.user.id) return reply(403, { error: "Owner authorization required." });

  const [approvals, audit, executions, revenue, performance, missions] = await Promise.all([
    admin.from("nexus_approvals")
      .select("id,task_id,shop_domain,decision,proposed_diff,reviewer_note,decided_by,decided_at,created_at,risk_level,execution_status,environment")
      .eq("shop_domain", SHOP_DOMAIN).order("created_at", { ascending: false }).limit(100),
    admin.from("nexus_audit_logs")
      .select("id,task_id,shop_domain,actor,event_type,mode,details,created_at")
      .eq("shop_domain", SHOP_DOMAIN).order("created_at", { ascending: false }).limit(100),
    admin.from("nexus_execution_ledger")
      .select("idempotency_key,task_id,shop_domain,mode,outcome_status,result_summary,executed_at,environment,execution_proof")
      .eq("shop_domain", SHOP_DOMAIN).order("executed_at", { ascending: false }).limit(100),
    admin.from("nexus_revenue_ledger")
      .select("id,source_type,is_verified,external_ref,currency_code,gross_amount,fees_amount,net_amount,metadata,recorded_at")
      .eq("shop_domain", SHOP_DOMAIN).eq("is_verified", true).order("recorded_at", { ascending: false }).limit(100),
    admin.from("nexus_agent_performance")
      .select("agent_key,period_start,period_end,tasks_proposed,tasks_completed,tasks_failed,tasks_needs_review,approvals_approved,approvals_rejected,attributed_revenue,health_score,evidence")
      .eq("shop_domain", SHOP_DOMAIN).order("period_start", { ascending: false }).limit(100),
    admin.from("nexus_missions")
      .select("id,title,metric,unit,current_value,target,pacing_status,start_date,end_date,notes,source_snapshot")
      .eq("shop_domain", SHOP_DOMAIN).order("created_at", { ascending: false }).limit(50),
  ]);

  const errors = [approvals.error, audit.error, executions.error, revenue.error, performance.error, missions.error].filter(Boolean);
  if (errors.length) return reply(500, { error: "Unable to load the protected NEXUS owner dashboard." });

  return reply(200, {
    shop_domain: SHOP_DOMAIN,
    owner_verified: true,
    approvals: approvals.data ?? [],
    audit: audit.data ?? [],
    executions: executions.data ?? [],
    verified_revenue: revenue.data ?? [],
    agent_performance: performance.data ?? [],
    missions: missions.data ?? [],
    provider: {
      name: "google_gemini",
      model: Deno.env.get("GEMINI_MODEL") || "gemini-3.5-flash-lite",
      configured: Boolean(Deno.env.get("GEMINI_API_KEY")),
      mode: "draft_only",
    },
  });
});
