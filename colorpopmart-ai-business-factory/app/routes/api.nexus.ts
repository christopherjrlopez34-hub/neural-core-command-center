import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { createHash } from "node:crypto";
import { authenticate } from "../shopify.server";

const SHOP_DOMAIN = "colorpopmart2.myshopify.com";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}

function config() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
  if (!url || !key) throw new Response("Supabase server configuration is missing.", { status: 503 });
  return { url: url.replace(/\/$/, ""), key };
}

function tokenFrom(request: Request) {
  const token = request.headers.get("X-Supabase-Access-Token") ?? "";
  if (!token || token.length > 5000) throw new Response("Sign in with your existing NEXUS owner account.", { status: 401 });
  return token;
}

async function callSupabase(url: string, key: string, token: string, path: string, method = "GET", body?: unknown) {
  const response = await fetch(`${url}/${path}`, {
    method,
    headers: {
      apikey: key,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  let data: unknown;
  try { data = text ? JSON.parse(text) : null; } catch { data = { error: "Supabase returned a non-JSON response." }; }
  return { ok: response.ok, status: response.status, data };
}

export async function loader({ request }: LoaderFunctionArgs) {
  const { session } = await authenticate.admin(request);
  if (session.shop !== SHOP_DOMAIN) return json(403, { error: "This app is configured for the ColorPopMart store only." });
  const token = tokenFrom(request);
  const { url, key } = config();

  const [queue, dashboard, runnerHealth] = await Promise.all([
    callSupabase(url, key, token, "functions/v1/nexus-safe-queue"),
    callSupabase(url, key, token, "functions/v1/nexus-owner-dashboard"),
    callSupabase(url, key, token, "functions/v1/nexus-run-simulated-task"),
  ]);

  if (!queue.ok) return json(queue.status, { error: "Could not load the existing NEXUS queue.", details: queue.data });
  if (!dashboard.ok) return json(dashboard.status, { error: "Could not load the protected NEXUS dashboard.", details: dashboard.data });
  const healthData = runnerHealth.ok
    ? runnerHealth.data
    : { ok: false, configured: false, owner_verified: false, provider: "google_gemini", model: "unknown", model_access_verified: false, mode: "draft_only", message: "Gemini health check is unavailable. Task and dashboard records are still available; draft execution remains disabled until health checks pass.", details: runnerHealth.data };

  return json(200, { queue: queue.data, dashboard: dashboard.data, runnerHealth: healthData });
}

export async function action({ request }: ActionFunctionArgs) {
  const { session } = await authenticate.admin(request);
  if (session.shop !== SHOP_DOMAIN) return json(403, { error: "This app is configured for the ColorPopMart store only." });
  const token = tokenFrom(request);
  const { url, key } = config();

  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return json(400, { error: "A valid JSON request is required." }); }
  const intent = body.intent;

  if (intent === "create_task") {
    const title = typeof body.title === "string" ? body.title.trim().slice(0, 200) : "";
    const notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 6000) : "";
    const department = typeof body.department === "string" ? body.department : "";
    const actionType = typeof body.action_type === "string" ? body.action_type.trim().slice(0, 120) : "BUSINESS_TASK";
    const agentKey = typeof body.agent_key === "string" ? body.agent_key : null;
    const priority = typeof body.priority === "string" ? body.priority : "NORMAL";
    const idempotencyKey = typeof body.idempotency_key === "string" ? body.idempotency_key : `shopify-ui:${createHash("sha256").update([session.shop, agentKey ?? "", title.toLowerCase(), notes.toLowerCase(), priority, new Date().toISOString().slice(0, 10)].join("|")).digest("hex").slice(0, 64)}`;
    const payload = {
      title,
      description: notes,
      priority,
      agent_key: agentKey,
      context: {
        operating_strategy: {
          productFocus: "BOTH_DIGITAL_AND_PHYSICAL",
          autonomy: "LIMITED",
          objective: "FULL_AI_OPERATED_ECOMMERCE_BUSINESS",
        },
      },
    };
    if (title.length < 3 || !department || !actionType) return json(400, { error: "Task title, department and action type are required." });
    const result = await callSupabase(url, key, token, "rest/v1/rpc/nexus_create_operational_task", "POST", {
      p_department: department,
      p_action_type: actionType,
      p_title: title,
      p_notes: notes,
      p_priority: ["LOW", "NORMAL", "HIGH", "CRITICAL"].includes(priority) ? priority : "NORMAL",
      p_agent_key: agentKey,
      p_mission_id: null,
      p_trigger_source: "shopify_embedded_app",
      p_due_at: null,
      p_estimated_revenue_impact: null,
      p_payload: payload,
      p_idempotency_key: idempotencyKey,
    });
    return json(result.status, result.ok ? { ok: true, task_id: result.data, message: "Task saved in the existing NEXUS safe-mode queue. No external action was performed." } : { error: "NEXUS could not create this task.", details: result.data });
  }

  if (intent === "run_task") {
    const taskId = typeof body.task_id === "string" ? body.task_id : "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(taskId)) return json(400, { error: "A valid task ID is required." });
    const result = await callSupabase(url, key, token, "functions/v1/nexus-run-simulated-task", "POST", { task_id: taskId });
    return json(result.status, result.data);
  }

  if (intent === "decide_approval") {
    const approvalId = typeof body.approval_id === "string" ? body.approval_id : "";
    const decision = body.decision;
    const reviewerNote = typeof body.reviewer_note === "string" ? body.reviewer_note.trim().slice(0, 2000) : null;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(approvalId) || !["APPROVED", "REJECTED"].includes(String(decision))) return json(400, { error: "A valid approval ID and decision are required." });
    const result = await callSupabase(url, key, token, "rest/v1/rpc/nexus_decide_approval", "POST", {
      p_approval_id: approvalId,
      p_decision: decision,
      p_reviewer_note: reviewerNote,
    });
    return json(result.status, result.ok ? { ok: true, approval: result.data, message: "Owner decision saved in the existing NEXUS approval and audit system. No Shopify action was executed." } : { error: "The approval decision could not be saved.", details: result.data });
  }

  return json(400, { error: "Unsupported NEXUS operation." });
}
