import "dotenv/config";
import { createClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";

const SHOP_TIMEZONE = process.env.SHOPIFY_STORE_TIMEZONE || "America/New_York";
const SHOPIFY_API_VERSION = process.env.SHOPIFY_API_VERSION || "2025-01";
let lastBriefingDate = "";
let lastBriefingAttemptAt = 0;

const MINION_PERSONAS = {
  market_intelligence: "Scout-Pop — market researcher. Evaluate demand, competition, customer problems and product angles. Separate sourced facts from hypotheses.",
  product_architect: "Product Architect — digital product strategist. Turn validated opportunities into practical product briefs and specifications.",
  planner_studio: "Planner Content Minion — planner manufacturer. Create usable planner structures, page maps and production requirements.",
  editorial_foundry: "Editorial Foundry — content producer. Create accurate product content and supporting editorial assets; flag facts requiring verification.",
  design_director: "Product Design Minion — design director. Propose visual systems, layouts, packaging and production-ready design requirements.",
  pricing_analyst: "Finance Minion — pricing analyst. Calculate unit economics only from supplied costs; label estimates and missing inputs.",
  storefront_merchandiser: "Product Listing Minion — listing and SEO specialist. Prepare titles, tags, descriptions and merchandising drafts; never publish.",
  growth_strategist: "Marketing Minion — growth strategist. Prepare measurable campaigns and channel experiments; never spend or launch ads.",
  revenue_controller: "Sales Monitoring Minion — revenue analyst. Use only verified sales and financial inputs; never invent revenue or profit.",
  quality_risk_sentinel: "Quality Assurance Minion — QA and compliance reviewer. Check accuracy, rights, claims, policy, completeness and approval readiness.",
  customer_support: "Customer Support Minion — support specialist. Draft empathetic, policy-compliant customer replies and escalation notes. Never send messages or issue refunds.",
  executive_supervisor: "Executive Supervisor Minion — Boss AI operations coordinator. Review specialist outputs, acceptance criteria and blockers. Never approve its own work or perform external actions."
};

function dateInTimezone(date = new Date(), timeZone = SHOP_TIMEZONE) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function localHour(date = new Date(), timeZone = SHOP_TIMEZONE) {
  return Number(new Intl.DateTimeFormat("en-US", {
    timeZone, hour: "2-digit", hourCycle: "h23"
  }).format(date));
}

function shiftDate(isoDate, days) {
  const date = new Date(`${isoDate}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function readShopifyqlMetric(report, metricName) {
  if (!report || (report.parseErrors || []).length) {
    throw new Error(`ShopifyQL report failed: ${(report?.parseErrors || []).join("; ") || "No response"}`);
  }
  const columns = report.tableData?.columns || [];
  const rows = report.tableData?.rows || [];
  if (!rows.length) return 0;
  const index = columns.findIndex(column => String(column.name).toLowerCase() === metricName.toLowerCase());
  if (index < 0) throw new Error(`ShopifyQL metric missing: ${metricName}`);
  const row = rows[0];
  const value = Array.isArray(row) ? row[index] : row?.[metricName] ?? row?.[columns[index].name];
  const numeric = Number(value ?? 0);
  if (!Number.isFinite(numeric)) throw new Error(`ShopifyQL returned a non-numeric ${metricName}`);
  return numeric;
}

async function shopifyReadOnly(query, variables = {}) {
  const domain = SHOP_DOMAIN.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  const token = process.env.SHOPIFY_ADMIN_TOKEN || "";
  if (!token || !domain || domain === "myshopify.com" || token.includes("xxxxx")) {
    throw new Error("Shopify read-only access is not configured. Set SHOPIFY_ADMIN_TOKEN privately in the worker environment.");
  }
  const response = await fetch(`https://${domain}/admin/api/${SHOPIFY_API_VERSION}/graphql.json`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": token },
    body: JSON.stringify({ query, variables })
  });
  if (!response.ok) throw new Error(`Shopify read-only GraphQL returned HTTP ${response.status}`);
  const body = await response.json();
  if (body.errors?.length) throw new Error(`Shopify GraphQL error: ${JSON.stringify(body.errors).slice(0, 1500)}`);
  return body.data;
}

async function collectStoreSnapshot() {
  const today = dateInTimezone();
  const yesterday = shiftDate(today, -1);
  const salesQuery = `FROM sales SHOW orders, total_sales SINCE ${yesterday} UNTIL ${yesterday}`;
  const monthQuery = `FROM sales SHOW orders, total_sales SINCE ${today.slice(0, 8)}01 UNTIL ${today}`;
  const query = `
    query ColorPopMartDailyBriefing($yesterday: String!, $monthToDate: String!) {
      yesterday: shopifyqlQuery(query: $yesterday) {
        parseErrors
        tableData { columns { name dataType } rows }
      }
      monthToDate: shopifyqlQuery(query: $monthToDate) {
        parseErrors
        tableData { columns { name dataType } rows }
      }
      shop { currencyCode ianaTimezone }
      products(first: 100, query: "status:active") {
        nodes {
          id
          title
          variants(first: 50) {
            nodes { id sku inventoryQuantity }
          }
        }
        pageInfo { hasNextPage }
      }
    }
  `;
  const data = await shopifyReadOnly(query, { yesterday: salesQuery, monthToDate: monthQuery });
  const yesterdayOrders = readShopifyqlMetric(data.yesterday, "orders");
  const yesterdaySales = readShopifyqlMetric(data.yesterday, "total_sales");
  const monthOrders = readShopifyqlMetric(data.monthToDate, "orders");
  const monthSales = readShopifyqlMetric(data.monthToDate, "total_sales");
  const lowInventory = [];
  for (const product of data.products?.nodes || []) {
    for (const variant of product.variants?.nodes || []) {
      if (Number.isFinite(variant.inventoryQuantity) && variant.inventoryQuantity <= 5) {
        lowInventory.push({
          product: product.title,
          sku: variant.sku || null,
          availableQuantity: variant.inventoryQuantity,
          productId: product.id,
          variantId: variant.id
        });
      }
    }
  }
  return {
    shopDomain: SHOP_DOMAIN,
    timezone: SHOP_TIMEZONE,
    currency: data.shop?.currencyCode || "USD",
    snapshotDate: today,
    yesterday: { date: yesterday, orders: yesterdayOrders, totalSales: yesterdaySales },
    monthToDate: { orders: monthOrders, totalSales: monthSales },
    lowInventory,
    inventoryCoverage: data.products?.pageInfo?.hasNextPage ? "first_100_active_products_only" : "all_active_products_returned"
  };
}

async function updateMissionProgress(snapshot) {
  const today = snapshot.snapshotDate;
  const { data: missions, error } = await db.from("nexus_missions")
    .select("id,title,metric,unit,target,start_date,end_date")
    .eq("owner_user_id", OWNER_USER_ID)
    .eq("shop_domain", SHOP_DOMAIN)
    .lte("start_date", today)
    .gte("end_date", today);
  if (error) throw error;
  for (const mission of missions || []) {
    const metric = String(mission.unit || mission.metric || "").toUpperCase();
    const currentValue = metric === "USD"
      ? snapshot.monthToDate.totalSales
      : snapshot.monthToDate.orders;
    const target = Number(mission.target);
    const start = new Date(`${mission.start_date}T00:00:00Z`);
    const end = new Date(`${mission.end_date}T00:00:00Z`);
    const now = new Date(`${today}T12:00:00Z`);
    const totalDays = Math.max(1, Math.round((end - start) / 86400000) + 1);
    const elapsedDays = Math.min(totalDays, Math.max(1, Math.round((now - start) / 86400000) + 1));
    const expected = target * (elapsedDays / totalDays);
    const pacing = currentValue >= target ? "COMPLETED"
      : currentValue >= expected ? "ON_TRACK"
      : currentValue >= expected * 0.8 ? "AT_RISK" : "BEHIND";
    const { error: updateError } = await db.from("nexus_missions").update({
      current_value: currentValue,
      pacing_status: pacing,
      source_snapshot: { source: "shopify_shopifyql", snapshot_date: today, value: currentValue, currency: "USD" }
    }).eq("id", mission.id).eq("owner_user_id", OWNER_USER_ID).eq("shop_domain", SHOP_DOMAIN);
    if (updateError) throw updateError;
  }
  return missions?.length || 0;
}

async function runDailyBriefing() {
  const today = dateInTimezone();
  if (lastBriefingDate === today) return;

  const snapshot = await collectStoreSnapshot();
  const missionsUpdated = await updateMissionProgress(snapshot);
  const { data: agents, error: agentError } = await db.from("nexus_division_agents")
    .select("agent_key,agent_name,department,is_active")
    .eq("is_active", true)
    .order("sort_order");
  if (agentError) throw agentError;

  const generated = await generateGeminiJson(`
You are the planning engine for ColorPopMart. Create exactly three useful, specific operational task proposals using only the verified store snapshot and active agent roster below.
Do not invent customer behavior, abandoned checkouts, ad performance, orders, revenue, costs, or inventory.
If evidence is insufficient for a specific action, create a task to investigate or verify rather than asserting a fact.
Never propose spending, sending messages, publishing, changing prices, discounts, product status, or stock automatically.
Every proposal requires owner approval before any external action.
Return JSON only: {"tasks":[{"title":"...","department":"Sales|Deals|Marketing|Customer Service|Operations|Back Office|Intelligence","action_type":"...","priority":"LOW|NORMAL|HIGH|CRITICAL","agent_key":"existing agent_key or null","notes":"cite the snapshot facts that triggered this task","estimated_revenue_impact":null,"trigger_source":"daily_morning_briefing","payload":{}}]}.
Keep titles concrete and notes factual. estimated_revenue_impact must be null unless the snapshot supports a defensible numeric estimate.
SNAPSHOT: ${JSON.stringify(snapshot)}
ACTIVE AGENTS: ${JSON.stringify(agents)}
MISSION RECORDS UPDATED: ${missionsUpdated}
`);

  if (!Array.isArray(generated.tasks) || generated.tasks.length !== 3) {
    throw new Error("Gemini daily briefing must return exactly three task proposals.");
  }

  const validAgentKeys = new Set((agents || []).map(agent => agent.agent_key));
  const created = [];
  for (let index = 0; index < generated.tasks.length; index += 1) {
    const task = generated.tasks[index];
    if (typeof task.title !== "string" || task.title.trim().length < 8) continue;
    const department = ["Sales", "Deals", "Marketing", "Customer Service", "Operations", "Back Office", "Intelligence"].includes(task.department)
      ? task.department : "Intelligence";
    const priority = ["LOW", "NORMAL", "HIGH", "CRITICAL"].includes(task.priority) ? task.priority : "NORMAL";
    const agentKey = validAgentKeys.has(task.agent_key) ? task.agent_key : null;
    const idempotencyKey = createHash("sha256")
      .update(`colorpopmart-daily-briefing:${today}:${index}`)
      .digest("hex");
    const { data: taskId, error: taskError } = await db.rpc("nexus_create_worker_task", {
      p_owner_user_id: OWNER_USER_ID,
      p_shop_domain: SHOP_DOMAIN,
      p_department: department,
      p_action_type: String(task.action_type || "daily_briefing_review").slice(0, 120),
      p_title: task.title.trim().slice(0, 200),
      p_notes: String(task.notes || "Generated from verified Shopify daily briefing data.").slice(0, 6000),
      p_priority: priority,
      p_agent_key: agentKey,
      p_mission_id: null,
      p_trigger_source: "daily_morning_briefing",
      p_due_at: null,
      p_estimated_revenue_impact: Number.isFinite(Number(task.estimated_revenue_impact)) && task.estimated_revenue_impact !== null
        ? Number(task.estimated_revenue_impact) : null,
      p_payload: {
        ...(task.payload && typeof task.payload === "object" ? task.payload : {}),
        briefing_date: today,
        source_snapshot: snapshot,
        external_mutations_allowed: false,
        requires_owner_approval: true
      },
      p_idempotency_key: idempotencyKey
    });
    if (taskError) throw taskError;
    created.push(taskId);
  }

  await db.from("nexus_audit_logs").insert({
    shop_domain: SHOP_DOMAIN,
    actor: workerId,
    event_type: "DAILY_BRIEFING_CREATED",
    mode: "SIMULATED",
    details: {
      briefing_date: today,
      timezone: SHOP_TIMEZONE,
      task_ids: created,
      missions_updated: missionsUpdated,
      snapshot,
      provider: "google-gemini",
      model: getGeminiModel(),
      external_side_effects: false
    }
  });
  lastBriefingDate = today;
  console.log(`Daily briefing created for ${today}: ${created.length} task(s); missions updated: ${missionsUpdated}; Shopify data read-only.`);
}

async function maybeRunDailyBriefing() {
  const retryIntervalMs = 10 * 60 * 1000;
  if (localHour() < Number(process.env.DAILY_BRIEFING_HOUR || 8) ||
      lastBriefingDate === dateInTimezone() ||
      Date.now() - lastBriefingAttemptAt < retryIntervalMs) return;
  lastBriefingAttemptAt = Date.now();
  try {
    await runDailyBriefing();
  } catch (error) {
    console.error("Daily briefing failed; will retry in 10 minutes:", error);
  }
}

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
    const agentKey = String(claimed.agent_key || "");
    const { data: agent, error: agentError } = await db.from("nexus_division_agents")
      .select("agent_name,role_title,department,mission")
      .eq("agent_key", agentKey)
      .maybeSingle();
    if (agentError) throw agentError;
    const persona = MINION_PERSONAS[agentKey] || "ColorPopMart operations specialist. Produce factual, draft-only work and flag external actions for owner approval."; 
    const proposal = await generateGeminiJson(`
You are ${agent?.agent_name || "the assigned ColorPopMart minion"}. Role: ${agent?.role_title || "Operations Specialist"}. Department: ${agent?.department || claimed.department}.
PERSONA: ${persona}
Mission: ${agent?.mission || "Prepare safe operational drafts."}
Return a JSON object with keys: summary, proposed_steps, risk_level, requires_owner_approval, assumptions, verification_checks.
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
    .select("id,title,notes,department,agent_key,action_type,payload,mode,environment,status,idempotency_key,shop_domain,retry_count,locked_at,trigger_source")
    .eq("owner_user_id", OWNER_USER_ID)
    .eq("shop_domain", SHOP_DOMAIN)
    .eq("status", "SIMULATED")
    .eq("mode", "SIMULATED")
    .eq("environment", "simulation")
    .is("quality_report", null)
    .is("locked_at", null)
    .or("trigger_source.is.null,trigger_source.neq.dashboard_manual")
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
    await maybeRunDailyBriefing();
    if (process.env.WORKER_ONCE === "true") break;
    await new Promise(resolve => setTimeout(resolve, pollMs));
  } while (true);
}
main().catch(error => { console.error("Worker startup failed:", error); process.exitCode = 1; });
