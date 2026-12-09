import "dotenv/config";
import { createClient } from "@supabase/supabase-js";
import { generateGeminiJson, getGeminiModel } from "./dist/gemini.js";

for (const key of ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "OWNER_USER_ID", "GEMINI_API_KEY"]) {
  if (!process.env[key]) throw new Error(`Missing required environment variable: ${key}`);
}
if ((process.env.EXECUTION_ENVIRONMENT || "simulation").toLowerCase() !== "simulation") {
  throw new Error("Worker is locked to simulation. Live execution is not enabled in this build.");
}

const SHOP_DOMAIN = process.env.SHOPIFY_STORE_DOMAIN || "colorpopmart2.myshopify.com";
const OWNER_USER_ID = process.env.OWNER_USER_ID;
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});
const workerId = `colorpopmart-worker-${process.env.RENDER_INSTANCE_ID || process.pid}`;
const pollMs = Math.max(5000, Number(process.env.WORKER_POLL_INTERVAL_MS || 15000));

function normalizeRiskLevel(value) {
  const normalized = String(value || "MEDIUM").toUpperCase();
  return ["LOW", "MEDIUM", "HIGH", "CRITICAL"].includes(normalized) ? normalized : "MEDIUM";
}

async function processOneTask(task) {
  const { data: claimed, error: claimError } = await db.from("nexus_tasks")
    .update({ status: "PLANNING", locked_by: workerId, locked_at: new Date().toISOString() })
    .eq("id", task.id)
    .eq("owner_user_id", OWNER_USER_ID)
    .eq("shop_domain", SHOP_DOMAIN)
    .eq("status", "SIMULATED")
    .eq("mode", "SIMULATED")
    .eq("environment", "simulation")
    .is("quality_report", null)
    .is("locked_at", null)
    .select("*")
    .maybeSingle();
  if (claimError) throw claimError;
  if (!claimed) return false;

  try {
    const proposal = await generateGeminiJson(`
Return a JSON object with keys: summary, proposed_steps, risk_level,
requires_owner_approval, assumptions, verification_checks.
This is a planning-only simulation. Do not claim to have read Shopify data.
Do not invent orders, inventory, revenue, customers, or product facts.
Do not execute external actions. Require owner review for any external action.
Task: ${JSON.stringify({
  title: claimed.title,
  notes: claimed.notes,
  department: claimed.department,
  action_type: claimed.action_type,
  payload: claimed.payload
})}
`);
    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const riskLevel = normalizeRiskLevel(proposal.risk_level);
    const proof = {
      kind: "simulation",
      provider: "google-gemini",
      model: getGeminiModel(),
      generated_at: now,
      worker_id: workerId,
      external_side_effects: false,
      shopify_data_accessed: false,
      note: "AI planning output only. No Shopify or financial mutation was performed."
    };
    const proposedDiff = {
      schema_version: 1,
      task_id: claimed.id,
      department: claimed.department,
      action_type: claimed.action_type,
      proposal,
      source_payload: claimed.payload,
      execution_environment: "simulation",
      external_mutations_allowed: false,
      requires_owner_approval: true
    };

    const { error: approvalError } = await db.from("nexus_approvals").upsert({
      task_id: claimed.id,
      shop_domain: claimed.shop_domain,
      decision: "PENDING",
      proposed_diff: proposedDiff,
      risk_level: riskLevel,
      expires_at: expiresAt,
      action_schema_version: 1,
      execution_status: "WAITING_APPROVAL",
      environment: "simulation"
    }, { onConflict: "task_id", ignoreDuplicates: true });
    if (approvalError) throw approvalError;

    const { error: ledgerError } = await db.from("nexus_execution_ledger").upsert({
      idempotency_key: claimed.idempotency_key,
      task_id: claimed.id,
      shop_domain: claimed.shop_domain,
      mode: "SIMULATED",
      outcome_status: "SIMULATED",
      external_id: null,
      result_summary: proposal,
      executed_at: now,
      environment: "simulation",
      execution_proof: proof
    }, { onConflict: "idempotency_key" });
    if (ledgerError) throw ledgerError;

    const { error: taskError } = await db.from("nexus_tasks").update({
      status: "AWAITING_APPROVAL",
      quality_report: proposal,
      execution_proof: proof,
      completed_at: null,
      locked_by: null,
      locked_at: null,
      last_error: null
    }).eq("id", claimed.id).eq("locked_by", workerId);
    if (taskError) throw taskError;

    const { error: auditError } = await db.from("nexus_audit_logs").insert({
      task_id: claimed.id,
      shop_domain: claimed.shop_domain,
      actor: workerId,
      event_type: "GEMINI_PROPOSAL_SUBMITTED_FOR_APPROVAL",
      mode: "SIMULATED",
      details: {
        risk_level: riskLevel,
        approval_expires_at: expiresAt,
        proposal,
        execution_proof: proof
      }
    });
    if (auditError) console.error("Audit log insert failed after proposal:", auditError.message);
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await db.from("nexus_tasks").update({
      status: "FAILED",
      last_error: message.slice(0, 2000),
      retry_count: Number(claimed.retry_count || 0) + 1,
      locked_by: null,
      locked_at: null
    }).eq("id", claimed.id).eq("locked_by", workerId);
    await db.from("nexus_audit_logs").insert({
      task_id: claimed.id,
      shop_domain: claimed.shop_domain,
      actor: workerId,
      event_type: "GEMINI_PROPOSAL_FAILED",
      mode: "SIMULATED",
      details: { error: message.slice(0, 2000) }
    });
    return false;
  }
}

async function poll() {
  const { data: tasks, error } = await db.from("nexus_tasks")
    .select("id,title,notes,department,action_type,payload,mode,environment,status,idempotency_key,shop_domain,retry_count,locked_at")
    .eq("owner_user_id", OWNER_USER_ID)
    .eq("shop_domain", SHOP_DOMAIN)
    .eq("status", "SIMULATED")
    .eq("mode", "SIMULATED")
    .eq("environment", "simulation")
    .is("quality_report", null)
    .is("locked_at", null)
    .order("created_at", { ascending: true })
    .limit(5);
  if (error) throw error;
  for (const task of tasks || []) await processOneTask(task);

  const { count, error: approvalError } = await db.from("nexus_approvals")
    .select("id", { count: "exact", head: true })
    .eq("shop_domain", SHOP_DOMAIN)
    .eq("environment", "simulation")
    .eq("execution_status", "FAILED_RETRYABLE")
    .eq("decision", "APPROVED");
  if (approvalError) throw approvalError;
  if (count) console.warn(`Found ${count} retryable approved simulation approval(s); external dispatcher remains disabled.`);
}

async function main() {
  console.log(`ColorPopMart Gemini worker online: ${workerId}; store=${SHOP_DOMAIN}; owner-scoped; environment=simulation; model=${getGeminiModel()}`);
  do {
    try { await poll(); } catch (error) { console.error("Worker poll failed:", error); }
    if (process.env.WORKER_ONCE === "true") break;
    await new Promise(resolve => setTimeout(resolve, pollMs));
  } while (true);
}
main().catch(error => { console.error("Worker startup failed:", error); process.exitCode = 1; });
