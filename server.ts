import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import path from "path";
import { createClient } from "@supabase/supabase-js";
import { handleNexusCommand, shopifyGraphQL } from "./nexusAgent.js";
import { runFleetCommander } from "./chiefOrchestrator.js";
import { createProductPlan, DIVISION_AGENTS } from "./businessDivision.js";

const app = express();
const PORT = Number(process.env.PORT || 8787);

const db = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

function extractUserErrors(graphqlResponse: any): Array<{ field?: string[]; message: string }> {
  if (!graphqlResponse?.data) return [];
  const errors: Array<{ field?: string[]; message: string }> = [];
  for (const val of Object.values(graphqlResponse.data)) {
    if (val && typeof val === "object" && Array.isArray((val as any).userErrors)) {
      errors.push(...(val as any).userErrors);
    }
  }
  return errors;
}

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        ...helmet.contentSecurityPolicy.getDefaultDirectives(),
        "frame-ancestors": ["'self'", "https://*.myshopify.com", "https://admin.shopify.com"],
        "script-src": ["'self'", "'unsafe-inline'", "https://cdn.jsdelivr.net", "https://cdn.shopify.com"],
      },
    },
  })
);
app.use(cors());
app.use(express.json());
app.use("/api/", rateLimit({ windowMs: 60_000, max: 60 }));
app.use(express.static(path.join(process.cwd(), "public")));

app.get("/health", (_req, res) => res.json({ ok: true, service: "nexus-api" }));

export async function verifyOwner(req: any, res: any, next: any) {
  try {
    const token = req.headers.authorization?.replace("Bearer ", "");
    if (!token) return res.status(401).json({ error: "Authentication required" });

    const supabase = createClient(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_ANON_KEY!
    );
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data.user) return res.status(401).json({ error: "Invalid session" });

    if (data.user.id !== process.env.OWNER_USER_ID) {
      return res.status(403).json({ error: "Owner authorization required" });
    }
    req.ownerId = data.user.id;
    next();
  } catch {
    return res.status(401).json({ error: "Authentication failed" });
  }
}

app.get("/api/nexus/health", verifyOwner, async (_req, res) => {
  try {
    const shop = await shopifyGraphQL(`{ shop { name myshopifyDomain currencyCode } }`);
    res.json({ ok: true, shop: shop.data?.shop });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.get("/api/nexus/state", verifyOwner, async (req: any, res) => {
  const [agents, settings, approvals, audit, chat] = await Promise.all([
    db.from("agents").select("*").eq("owner_id", req.ownerId).order("created_at", { ascending: false }),
    db.from("app_settings").select("*").eq("owner_id", req.ownerId),
    db.from("approval_requests").select("*").eq("owner_id", req.ownerId).eq("status", "pending").order("created_at", { ascending: false }),
    db.from("audit_log").select("*").eq("owner_id", req.ownerId).order("created_at", { ascending: false }).limit(20),
    db.from("chat_messages").select("*").eq("owner_id", req.ownerId).order("created_at", { ascending: false }).limit(20),
  ]);

  res.json({
    agents: agents.data ?? [],
    settings: settings.data ?? [],
    approvals: approvals.data ?? [],
    audit: audit.data ?? [],
    chat: (chat.data ?? []).reverse(),
  });
});

// Business Division 001 — agent-operated product manufacturing and commerce workflow.
app.get("/api/division/state", verifyOwner, async (req: any, res) => {
  const [plans, products, work, storefronts, revenue, agents] = await Promise.all([
    db.from("product_plans").select("*").eq("owner_id", req.ownerId).order("created_at", { ascending: false }).limit(30),
    db.from("product_catalog").select("*").eq("owner_id", req.ownerId).order("created_at", { ascending: false }).limit(50),
    db.from("division_work_items").select("*").eq("owner_id", req.ownerId).order("created_at", { ascending: false }).limit(100),
    db.from("storefront_drafts").select("*").eq("owner_id", req.ownerId).order("created_at", { ascending: false }).limit(50),
    db.from("revenue_transactions").select("*").eq("owner_id", req.ownerId).order("order_date", { ascending: false }).limit(500),
    db.from("agents").select("*").eq("owner_id", req.ownerId),
  ]);
  const errors = [plans.error, products.error, work.error, storefronts.error, revenue.error, agents.error].filter(Boolean);
  if (errors.length) return res.status(500).json({ error: "Could not load division data", details: errors.map((e: any) => e.message) });
  const rows = revenue.data ?? [];
  const totals = rows.reduce((a: any, r: any) => {
    a.gross += Number(r.gross_amount || 0); a.refunds += Number(r.refunds || 0);
    a.fees += Number(r.fees || 0); a.costs += Number(r.costs || 0); return a;
  }, { gross: 0, refunds: 0, fees: 0, costs: 0 });
  res.json({ plans: plans.data ?? [], products: products.data ?? [], work: work.data ?? [], storefronts: storefronts.data ?? [], revenue: rows, revenueTotals: { ...totals, net: totals.gross - totals.refunds - totals.fees - totals.costs, currency: rows[0]?.currency || "USD", transactionCount: rows.length }, agents: agents.data ?? [] });
});

app.post("/api/division/bootstrap", verifyOwner, async (req: any, res) => {
  const { data: existing, error: readError } = await db.from("agents").select("name").eq("owner_id", req.ownerId);
  if (readError) return res.status(500).json({ error: readError.message });
  const existingNames = new Set((existing ?? []).map((a: any) => a.name));
  const missing = DIVISION_AGENTS.filter(a => !existingNames.has(a.name));
  if (missing.length) {
    const { error } = await db.from("agents").insert(missing.map(a => ({ owner_id: req.ownerId, name: a.name, role: a.role, instructions: a.instructions, status: "active", tools_allowlist: [a.bucket, "PRODUCT_PLANNING", "RESEARCH_DRAFTS", "OWNER_GATE"] })));
    if (error) return res.status(500).json({ error: error.message });
  }
  await db.from("audit_log").insert({ owner_id: req.ownerId, actor: "NEXUS_DIVISION", action: "DIVISION_AGENT_FLEET_BOOTSTRAPPED", details: { created: missing.length, total: DIVISION_AGENTS.length } });
  res.json({ ok: true, created: missing.length, total: DIVISION_AGENTS.length });
});

app.post("/api/division/plans", verifyOwner, async (req: any, res) => {
  try {
    const brief = typeof req.body?.brief === "string" ? req.body.brief.trim() : "";
    if (!brief) return res.status(400).json({ error: "A short direction is required to start autonomous product planning." });
    if (brief.length > 2000) return res.status(400).json({ error: "Direction must be 2,000 characters or fewer." });
    const plan = await createProductPlan(brief);
    const { data: savedPlan, error: planError } = await db.from("product_plans").insert({ owner_id: req.ownerId, title: plan.productName, brief, plan, status: "owner_review" }).select().single();
    if (planError) throw planError;
    const { data: product, error: productError } = await db.from("product_catalog").insert({ owner_id: req.ownerId, plan_id: savedPlan.id, title: plan.catalog?.title || plan.productName, product_type: plan.productType || "digital", description: plan.catalog?.description || plan.catalog?.subtitle || "", price: Number(plan.pricing?.suggestedPrice || 0) || null, currency: plan.pricing?.currency || "USD", status: "owner_review", metadata: { planSnapshot: plan } }).select().single();
    if (productError) throw productError;
    const assignments = Array.isArray(plan.agentAssignments) ? plan.agentAssignments : [];
    const taskRows = DIVISION_AGENTS.map(agent => {
      const assignment = assignments.find((a: any) => String(a.agent || "").toLowerCase() === agent.name.toLowerCase()) || {};
      const task = String(assignment.task || `Complete the ${agent.role} workstream for ${plan.productName}.`);
      return { owner_id: req.ownerId, plan_id: savedPlan.id, agent_name: agent.name, status: "blocked", task_title: task, instructions: `Product: ${plan.productName}\nSpecialist role: ${agent.role}\nAssignment: ${task}\nRole guidance: ${agent.instructions}`, acceptance_criteria: String(assignment.acceptanceCriteria || "Return a concrete deliverable, evidence needs, assumptions, risks, and owner-review checklist.") };
    });
    const { error: taskError } = await db.from("division_work_items").insert(taskRows);
    if (taskError) throw taskError;
    const channels = Array.isArray(plan.storefront?.channels) ? plan.storefront.channels : ["Shopify", "Payhip", "Etsy"];
    const { error: listingError } = await db.from("storefront_drafts").insert(channels.map((channel: string) => ({ owner_id: req.ownerId, product_id: product.id, channel, listing_title: plan.storefront?.listingTitle || plan.catalog?.title || plan.productName, description: plan.storefront?.longDescription || plan.storefront?.shortDescription || "", tags: plan.storefront?.tags || [], status: "draft", integration_status: "not_connected", metadata: { imageBriefs: plan.storefront?.imageBriefs || [], fulfillment: plan.storefront?.fulfillment || "" } })));
    if (listingError) throw listingError;
    await db.from("audit_log").insert({ owner_id: req.ownerId, actor: "NEXUS_PRODUCT_ORCHESTRATOR", action: "PRODUCT_PLAN_GENERATED", details: { plan_id: savedPlan.id, product_id: product.id, tasks_created: taskRows.length, storefront_drafts: channels } });
    res.json({ ok: true, plan: savedPlan, product, tasksCreated: taskRows.length, storefrontDrafts: channels.length });
  } catch (err: any) {
    res.status(502).json({ error: err.message || "Product planning failed" });
  }
});

app.post("/api/division/plans/:id/decision", verifyOwner, async (req: any, res) => {
  const decision = req.body?.decision;
  if (decision !== "approved" && decision !== "rejected") return res.status(400).json({ error: "Decision must be approved or rejected." });
  const { data: plan, error } = await db.from("product_plans").update({ status: decision === "approved" ? "approved_for_production" : "archived", updated_at: new Date().toISOString() }).eq("id", req.params.id).eq("owner_id", req.ownerId).eq("status", "owner_review").select().single();
  if (error || !plan) return res.status(409).json({ error: "Plan not found or already reviewed." });
  await db.from("product_catalog").update({ status: decision === "approved" ? "approved" : "archived", updated_at: new Date().toISOString() }).eq("plan_id", plan.id).eq("owner_id", req.ownerId);
  await db.from("division_work_items").update({ status: decision === "approved" ? "queued" : "blocked", updated_at: new Date().toISOString() }).eq("plan_id", plan.id).eq("owner_id", req.ownerId);
  await db.from("audit_log").insert({ owner_id: req.ownerId, actor: "OWNER", action: `PRODUCT_PLAN_${decision.toUpperCase()}`, details: { plan_id: plan.id, title: plan.title } });
  res.json({ ok: true, decision, plan });
});

app.post("/api/division/work/:id/decision", verifyOwner, async (req: any, res) => {
  const decision = req.body?.decision;
  if (decision !== "verified" && decision !== "rework") return res.status(400).json({ error: "Decision must be verified or rework." });
  const { data, error } = await db.from("division_work_items").update({ status: decision === "verified" ? "verified" : "queued", evidence: { ownerDecision: decision, ownerVerifiedAt: new Date().toISOString(), ownerId: req.ownerId }, updated_at: new Date().toISOString() }).eq("id", req.params.id).eq("owner_id", req.ownerId).eq("status", "awaiting_owner_review").select().single();
  if (error || !data) return res.status(409).json({ error: "Work item not found or not awaiting owner review." });
  await db.from("audit_log").insert({ owner_id: req.ownerId, actor: "OWNER", action: `SPECIALIST_WORK_${decision.toUpperCase()}`, details: { work_item_id: data.id, agent_name: data.agent_name } });
  res.json({ ok: true, decision, workItem: data });
});

app.post("/api/division/storefront/:id/request-approval", verifyOwner, async (req: any, res) => {
  const { data: draft, error } = await db.from("storefront_drafts").select("*").eq("id", req.params.id).eq("owner_id", req.ownerId).single();
  if (error || !draft) return res.status(404).json({ error: "Storefront draft not found." });
  const { data, error: approvalError } = await db.from("approval_requests").insert({ owner_id: req.ownerId, title: `Approve ${draft.channel} listing draft: ${draft.listing_title}`, action_type: "STOREFRONT_LISTING_REVIEW", payload: { storefront_draft_id: draft.id, channel: draft.channel }, risk_level: "medium", status: "pending" }).select().single();
  if (approvalError) return res.status(500).json({ error: approvalError.message });
  await db.from("storefront_drafts").update({ status: "owner_review" }).eq("id", draft.id).eq("owner_id", req.ownerId);
  res.json({ ok: true, approval: data, note: "This approval authorizes the listing draft for handoff only. It does not publish to an external marketplace." });
});

app.post("/api/division/revenue/sync-shopify", verifyOwner, async (req: any, res) => {
  try {
    const gql = await shopifyGraphQL(`query RevenueSync { orders(first: 100, reverse: true) { edges { node { id name createdAt displayFinancialStatus totalPriceSet { shopMoney { amount currencyCode } } refunds { totalRefundedSet { shopMoney { amount currencyCode } } } } } } }`);
    const orders = gql.data?.orders?.edges ?? [];
    const rows = orders.map((edge: any) => ({ owner_id: req.ownerId, source: "shopify", external_id: edge.node.id, order_date: edge.node.createdAt, gross_amount: Number(edge.node.totalPriceSet?.shopMoney?.amount || 0), refunds: Number(edge.node.refunds?.reduce((sum: number, r: any) => sum + Number(r.totalRefundedSet?.shopMoney?.amount || 0), 0) || 0), fees: 0, costs: 0, currency: edge.node.totalPriceSet?.shopMoney?.currencyCode || "USD", status: edge.node.displayFinancialStatus || "unknown", metadata: { orderName: edge.node.name, importedFromShopify: true, feesAndCostsNotProvided: true } }));
    if (rows.length) {
      const { error } = await db.from("revenue_transactions").upsert(rows, { onConflict: "owner_id,source,external_id" });
      if (error) throw error;
    }
    await db.from("audit_log").insert({ owner_id: req.ownerId, actor: "REVENUE_CONTROLLER", action: "SHOPIFY_REVENUE_SYNC", details: { imported_orders: rows.length, note: "Fees and product costs are not inferred; net revenue is incomplete until supplied." } });
    res.json({ ok: true, imported: rows.length, note: "Imported actual Shopify order totals and refunds. Fees, ad spend, COGS and payout reconciliation still need their own verified data sources." });
  } catch (err: any) { res.status(502).json({ error: err.message || "Shopify revenue sync failed" }); }
});

app.post("/api/division/revenue/manual", verifyOwner, async (req: any, res) => {
  const b = req.body || {};
  if (!b.source || !b.external_id || !b.order_date || !Number.isFinite(Number(b.gross_amount))) return res.status(400).json({ error: "source, external_id, order_date and numeric gross_amount are required." });
  const { data, error } = await db.from("revenue_transactions").upsert({ owner_id: req.ownerId, source: String(b.source), external_id: String(b.external_id), order_date: b.order_date, gross_amount: Number(b.gross_amount), refunds: Number(b.refunds || 0), fees: Number(b.fees || 0), costs: Number(b.costs || 0), currency: String(b.currency || "USD"), status: String(b.status || "recorded"), metadata: b.metadata || {} }, { onConflict: "owner_id,source,external_id" }).select().single();
  if (error) return res.status(500).json({ error: error.message });
  res.json({ ok: true, transaction: data });
});

app.post("/api/nexus/command", verifyOwner, async (req: any, res) => {
  try {
    const { message } = req.body;
    if (!message || typeof message !== "string") {
      return res.status(400).json({ error: "Command message is required" });
    }
    const reply = await handleNexusCommand(req.ownerId, message);
    res.json({ reply });
  } catch (err: any) {
    res.status(500).json({ error: err.message || "NEXUS execution failed" });
  }
});

app.post("/api/nexus/orchestrate", verifyOwner, async (req: any, res) => {
  try {
    const report = await runFleetCommander(req.ownerId, req.body.directive);
    res.json({ report });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/nexus/approvals/:id/decide", verifyOwner, async (req: any, res) => {
  const { id } = req.params;
  const { decision } = req.body;
  if (decision !== "approved" && decision !== "rejected") {
    return res.status(400).json({ error: "Decision must be 'approved' or 'rejected'" });
  }

  const { data: lockedItem, error: lockError } = await db
    .from("approval_requests")
    .update({
      status: decision === "approved" ? "executing" : "rejected",
      decided_at: new Date().toISOString(),
      decided_by: req.ownerId,
    })
    .eq("id", id)
    .eq("owner_id", req.ownerId)
    .eq("status", "pending")
    .select("*")
    .single();

  if (lockError || !lockedItem) {
    return res.status(409).json({ error: "Approval already processed or not found" });
  }

  if (decision === "rejected") {
    await db.from("audit_log").insert({
      owner_id: req.ownerId,
      actor: "OWNER",
      action: "APPROVAL_REJECTED",
      details: { approval_id: id, title: lockedItem.title },
    });
    return res.json({ ok: true, decision: "rejected" });
  }

  let executionResult: unknown = {};
  try {
    if (lockedItem.action_type === "ACTIVATE_AGENT" && lockedItem.payload.agent_id) {
      await db.from("agents").update({ status: "active" }).eq("id", lockedItem.payload.agent_id);
      executionResult = { activated_agent: lockedItem.payload.agent_id };
    } else if (lockedItem.action_type === "SHOPIFY_PUBLISH_PRODUCT" && lockedItem.payload.productId) {
      const gql = await shopifyGraphQL(
        `mutation PublishProduct($input: ProductInput!) {
          productUpdate(input: $input) {
            product { id title status }
            userErrors { field message }
          }
        }`,
        { input: { id: lockedItem.payload.productId, status: "ACTIVE" } }
      );
      const userErrors = extractUserErrors(gql);
      if (userErrors.length > 0) throw new Error(JSON.stringify(userErrors));
      executionResult = gql.data;
    } else if (lockedItem.action_type === "SHOPIFY_UPDATE_PRICE") {
      const gql = await shopifyGraphQL(
        `mutation UpdatePrice($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {
          productVariantsBulkUpdate(productId: $productId, variants: $variants) {
            productVariants { id price }
            userErrors { field message }
          }
        }`,
        {
          productId: lockedItem.payload.productId,
          variants: [{ id: lockedItem.payload.variantId, price: String(lockedItem.payload.price) }],
        }
      );
      const userErrors = extractUserErrors(gql);
      if (userErrors.length > 0) throw new Error(JSON.stringify(userErrors));
      executionResult = gql.data;
    } else if (lockedItem.action_type === "STOREFRONT_LISTING_REVIEW" && lockedItem.payload.storefront_draft_id) {
      const { data: draft, error: draftError } = await db.from("storefront_drafts").update({ status: "approved", updated_at: new Date().toISOString() }).eq("id", lockedItem.payload.storefront_draft_id).eq("owner_id", req.ownerId).select().single();
      if (draftError || !draft) throw draftError || new Error("Storefront draft not found");
      executionResult = { storefrontDraft: draft.id, status: "approved_for_handoff_only", externalPublishing: false, integrationStatus: draft.integration_status };
    } else if (lockedItem.action_type === "LIVE_MODE_SWITCH") {
      await db.from("app_settings").upsert(
        { owner_id: req.ownerId, setting_key: "operating_mode", setting_value: "LIVE" },
        { onConflict: "owner_id,setting_key" }
      );
      executionResult = { operating_mode: "LIVE" };
    }

    await db.from("approval_requests").update({ status: "approved" }).eq("id", id);
    await db.from("audit_log").insert({
      owner_id: req.ownerId,
      actor: "OWNER",
      action: "APPROVAL_APPROVED_VERIFIED",
      details: { approval_id: id, title: lockedItem.title, executionResult },
    });

    return res.json({ ok: true, decision: "approved", executionResult });
  } catch (err: any) {
    await db.from("approval_requests").update({ status: "failed" }).eq("id", id);
    await db.from("audit_log").insert({
      owner_id: req.ownerId,
      actor: "OWNER",
      action: "APPROVAL_EXECUTION_FAILED",
      details: { approval_id: id, title: lockedItem.title, error: err.message },
    });
    return res.status(502).json({ ok: false, error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`NEXUS AI — Super Admin running on http://localhost:${PORT}`);
});
