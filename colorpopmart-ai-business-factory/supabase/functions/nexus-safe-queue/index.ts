import { createClient } from "@supabase/supabase-js";

const SHOP_DOMAIN = "colorpopmart2.myshopify.com";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Content-Type": "application/json",
};

function reply(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: cors });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "GET" && req.method !== "POST") return reply(405, { error: "GET or POST required." });

  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return reply(401, { error: "A signed-in Supabase owner session is required." });

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!url || !anonKey) return reply(503, { error: "Supabase function environment is not configured." });

  const supabase = createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: authError } = await supabase.auth.getUser(token);
  if (authError || !userData.user) return reply(401, { error: "Invalid or expired user session." });
  const ownerId = userData.user.id;

  if (req.method === "GET") {
    const { data, error } = await supabase
      .from("nexus_tasks")
      .select("id,shop_domain,owner_user_id,department,agent_key,action_type,title,notes,priority,due_at,mode,status,requires_approval,payload,quality_report,external_id,last_error,created_at,updated_at,completed_at,execution_proof,retry_count")
      .eq("shop_domain", SHOP_DOMAIN)
      .eq("owner_user_id", ownerId)
      .order("created_at", { ascending: false })
      .limit(75);
    if (error) return reply(400, { error: "Unable to load authorized NEXUS tasks." });

    const { data: agents, error: agentsError } = await supabase
      .from("nexus_division_agents")
      .select("agent_key,agent_name,role_title,department,mission,is_active,sort_order")
      .eq("is_active", true)
      .order("sort_order", { ascending: true });
    if (agentsError) return reply(400, { error: "Unable to load Division 001 agents." });

    return reply(200, {
      tasks: data ?? [],
      agents: agents ?? [],
      safe_mode: true,
      ai_provider: {
        name: "google_gemini",
        model: Deno.env.get("GEMINI_MODEL") || "gemini-3.5-flash-lite",
        configured: Boolean(Deno.env.get("GEMINI_API_KEY")),
        execution_mode: "draft_only",
      },
    });
  }

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return reply(400, { error: "Request body must be valid JSON." }); }

  const department = typeof body.department === "string" ? body.department : "";
  const actionType = typeof body.action_type === "string" ? body.action_type.trim() : "";
  const payload = body.payload ?? {};
  const payloadObject = typeof payload === "object" && payload !== null && !Array.isArray(payload) ? payload as Record<string, unknown> : {};
  const titleValue = body.title ?? payloadObject.title ?? payloadObject.task_title ?? payloadObject.name;
  const title = typeof titleValue === "string" ? titleValue.trim() : actionType;
  const notesValue = body.notes ?? payloadObject.description ?? payloadObject.notes;
  const notes = typeof notesValue === "string" ? notesValue : "";
  const priorityValue = body.priority ?? payloadObject.priority;
  const priority = typeof priorityValue === "string" ? priorityValue : "NORMAL";
  const agentValue = body.agent_key ?? payloadObject.agent_key;
  const agentKey = typeof agentValue === "string" ? agentValue : null;
  const missionId = typeof body.mission_id === "string" ? body.mission_id : null;
  const triggerSource = typeof body.trigger_source === "string" ? body.trigger_source : "nexus_safe_queue";
  const dueAt = typeof body.due_at === "string" ? body.due_at : null;
  const estimatedImpact = typeof body.estimated_revenue_impact === "number" ? body.estimated_revenue_impact : null;
  const idempotencyKey = typeof body.idempotency_key === "string" ? body.idempotency_key : null;

  const allowedDepartments = [
    "Sales", "Deals", "Marketing", "Customer Service", "Operations", "Back Office",
    "Intelligence", "Product Studio", "Content", "Creative", "Finance", "Storefront", "Quality",
  ];
  if (!allowedDepartments.includes(department)) return reply(400, { error: "Choose a valid NEXUS department." });
  if (!actionType || actionType.length > 120) return reply(400, { error: "action_type must contain 1 to 120 characters." });
  if (title.length < 3 || title.length > 200) return reply(400, { error: "title must contain 3 to 200 characters." });
  if (notes.length > 6000) return reply(400, { error: "notes must be no longer than 6000 characters." });
  if (!["LOW", "NORMAL", "HIGH", "CRITICAL"].includes(priority)) return reply(400, { error: "Invalid priority." });
  if (agentKey !== null && (agentKey.length > 120 || !/^[a-z0-9_-]+$/i.test(agentKey))) return reply(400, { error: "Invalid agent assignment." });
  if (missionId !== null && !/^[0-9a-f-]{36}$/i.test(missionId)) return reply(400, { error: "Invalid mission ID." });
  if (dueAt !== null && Number.isNaN(Date.parse(dueAt))) return reply(400, { error: "due_at must be a valid date." });
  if (idempotencyKey !== null && idempotencyKey.length > 200) return reply(400, { error: "idempotency_key is too long." });
  if (typeof payload !== "object" || payload === null || Array.isArray(payload) ||
      new TextEncoder().encode(JSON.stringify(payload)).length > 16000) {
    return reply(400, { error: "payload must be a JSON object no larger than 16 KB." });
  }

  const { data: taskId, error } = await supabase.rpc("nexus_create_operational_task", {
    p_department: department,
    p_action_type: actionType,
    p_title: title,
    p_notes: notes,
    p_priority: priority,
    p_agent_key: agentKey,
    p_mission_id: missionId,
    p_trigger_source: triggerSource,
    p_due_at: dueAt,
    p_estimated_revenue_impact: estimatedImpact,
    p_payload: payload,
    p_idempotency_key: idempotencyKey,
  });
  if (error || !taskId) return reply(400, { error: "NEXUS could not create the safe-mode task. Check owner authorization and agent/department assignment." });

  return reply(201, {
    task_id: taskId,
    mode: "SIMULATED",
    status: "SIMULATED",
    requires_approval: true,
    shop_domain: SHOP_DOMAIN,
    message: "Task saved in the existing NEXUS safe-mode queue. No Shopify mutation or external action was performed.",
  });
});
