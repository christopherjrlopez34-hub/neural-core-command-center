import "dotenv/config";
import express, { type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { handleNexusCommand } from "./nexusAgent.js";
import { runFleetCommander } from "./chiefOrchestrator.js";

const requiredEnv = ["SUPABASE_URL", "SUPABASE_ANON_KEY", "OWNER_USER_ID"] as const;
for (const key of requiredEnv) {
  if (!process.env[key]) console.warn(`Missing environment variable: ${key}`);
}

const app = express();
const PORT = Number(process.env.PORT || 8787);
const SHOP_DOMAIN = process.env.SHOPIFY_STORE_DOMAIN || "colorpopmart2.myshopify.com";
const supabaseUrl = process.env.SUPABASE_URL || "https://missing.invalid";
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || "missing";

type OwnerRequest = Request & { ownerId?: string; db?: SupabaseClient };

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      ...helmet.contentSecurityPolicy.getDefaultDirectives(),
      "frame-ancestors": ["'self'", "https://*.myshopify.com", "https://admin.shopify.com"]
    }
  }
}));
app.use(cors({
  origin: (origin, callback) => {
    if (!origin || /^https:\/\/([a-z0-9-]+\\.)?myshopify\\.com$/i.test(origin) ||
      origin === "https://admin.shopify.com" || process.env.NODE_ENV !== "production") {
      callback(null, true);
    } else callback(new Error("Origin not allowed"));
  }
}));
app.use(express.json({ limit: "256kb" }));
app.use("/api/", rateLimit({ windowMs: 60_000, max: 60 }));
app.use(express.static(path.join(process.cwd(), "public")));

export async function verifyOwner(req: OwnerRequest, res: Response, next: NextFunction) {
  try {
    const authorization = req.headers.authorization || "";
    const match = authorization.match(/^Bearer\\s+(.+)$/i);
    if (!match) return res.status(401).json({ error: "A valid Supabase bearer token is required." });

    const token = match[1];
    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const { data, error } = await userClient.auth.getUser(token);
    if (error || !data.user) return res.status(401).json({ error: "Invalid or expired session." });
    if (data.user.id !== process.env.OWNER_USER_ID) {
      return res.status(403).json({ error: "Owner authorization required." });
    }
    req.ownerId = data.user.id;
    req.db = userClient;
    return next();
  } catch {
    return res.status(401).json({ error: "Authentication failed." });
  }
}

app.get("/health", (_req, res) => res.status(200).json({
  ok: true,
  service: "colorpopmart-command-center-api",
  timestamp: new Date().toISOString(),
  environment: process.env.NODE_ENV || "development"
}));

app.get("/api/nexus/health", verifyOwner, async (req: OwnerRequest, res: Response) => {
  const { count, error } = await req.db!.from("nexus_tasks")
    .select("id", { count: "exact", head: true })
    .eq("owner_user_id", req.ownerId)
    .eq("shop_domain", SHOP_DOMAIN);
  if (error) return res.status(503).json({ ok: false, database: "unavailable", error: error.message });
  return res.json({ ok: true, database: "connected", taskCount: count ?? 0, shopDomain: SHOP_DOMAIN });
});

app.get("/api/nexus/state", verifyOwner, async (req: OwnerRequest, res: Response) => {
  const db = req.db!;
  const [tasks, approvals, agents, missions, performance, ledger, audit] = await Promise.all([
    db.from("nexus_tasks").select("*").eq("owner_user_id", req.ownerId).eq("shop_domain", SHOP_DOMAIN).order("created_at", { ascending: false }).limit(100),
    db.from("nexus_approvals").select("*, nexus_tasks!inner(title,department,action_type,owner_user_id)").eq("nexus_tasks.owner_user_id", req.ownerId).eq("shop_domain", SHOP_DOMAIN).order("created_at", { ascending: false }).limit(100),
    db.from("nexus_division_agents").select("*").eq("is_active", true).order("sort_order"),
    db.from("nexus_missions").select("*").eq("owner_user_id", req.ownerId).eq("shop_domain", SHOP_DOMAIN).order("created_at", { ascending: false }),
    db.from("nexus_agent_performance").select("*").eq("owner_user_id", req.ownerId).eq("shop_domain", SHOP_DOMAIN).order("period_start", { ascending: false }).limit(100),
    db.from("nexus_execution_ledger").select("*, nexus_tasks!inner(owner_user_id)").eq("nexus_tasks.owner_user_id", req.ownerId).eq("shop_domain", SHOP_DOMAIN).order("executed_at", { ascending: false }).limit(100),
    db.from("nexus_audit_logs").select("*, nexus_tasks!inner(owner_user_id)").eq("nexus_tasks.owner_user_id", req.ownerId).eq("shop_domain", SHOP_DOMAIN).order("created_at", { ascending: false }).limit(50)
  ]);
  const errors = [tasks.error, approvals.error, agents.error, missions.error, performance.error, ledger.error, audit.error].filter(Boolean);
  if (errors.length) return res.status(503).json({ error: "Could not load command center state.", details: errors.map(e => e!.message) });

  return res.json({
    tasks: tasks.data ?? [],
    approvals: approvals.data ?? [],
    agents: agents.data ?? [],
    missions: missions.data ?? [],
    agentPerformance: performance.data ?? [],
    executionLedger: ledger.data ?? [],
    audit: audit.data ?? [],
    environment: "simulation",
    liveExecutionEnabled: false
  });
});

const CreateTaskSchema = z.object({
  idempotency_key: z.string().min(8).max(200),
  department: z.enum(["Sales", "Deals", "Marketing", "Customer Service", "Operations", "Back Office", "Intelligence", "Product Studio", "Content", "Creative", "Finance", "Storefront", "Quality"]),
  action_type: z.string().min(1).max(120),
  title: z.string().min(3).max(200),
  notes: z.string().max(6000).optional().default(""),
  priority: z.enum(["LOW", "NORMAL", "HIGH", "CRITICAL"]).default("NORMAL"),
  agent_key: z.string().nullable().optional(),
  mission_id: z.string().uuid().nullable().optional(),
  trigger_source: z.string().max(120).optional(),
  due_at: z.string().datetime().nullable().optional(),
  estimated_revenue_impact: z.number().finite().nullable().optional(),
  payload: z.record(z.string(), z.unknown()).default({})
});

app.post("/api/tasks", verifyOwner, async (req: OwnerRequest, res: Response) => {
  const parsed = CreateTaskSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid task payload.", details: parsed.error.flatten() });
  const task = parsed.data;
  const { data, error } = await req.db!.rpc("nexus_create_operational_task", {
    p_department: task.department,
    p_action_type: task.action_type,
    p_title: task.title,
    p_notes: task.notes,
    p_priority: task.priority,
    p_agent_key: task.agent_key ?? null,
    p_mission_id: task.mission_id ?? null,
    p_trigger_source: task.trigger_source ?? "command_center_api",
    p_due_at: task.due_at ?? null,
    p_estimated_revenue_impact: task.estimated_revenue_impact ?? null,
    p_payload: task.payload,
    p_idempotency_key: task.idempotency_key
  });
  if (error) return res.status(400).json({ error: error.message });
  return res.status(201).json({ task_id: data, mode: "SIMULATED", environment: "simulation", note: "Task recorded in safe mode. No external action was executed." });
});

const ApprovalDecisionSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  reviewer_note: z.string().max(2000).optional()
});

app.post("/api/nexus/approvals/:id/decide", verifyOwner, async (req: OwnerRequest, res: Response) => {
  const parsed = ApprovalDecisionSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Decision must be approved or rejected." });

  const { data: approval, error: readError } = await req.db!.from("nexus_approvals")
    .select("id,task_id,shop_domain,decision,environment,execution_status")
    .eq("id", req.params.id)
    .eq("shop_domain", SHOP_DOMAIN)
    .eq("decision", "PENDING")
    .eq("environment", "simulation")
    .maybeSingle();
  if (readError) return res.status(500).json({ error: readError.message });
  if (!approval) return res.status(404).json({ error: "Pending approval not found." });

  const { data: updated, error: updateError } = await req.db!.from("nexus_approvals")
    .update({
      decision: parsed.data.decision.toUpperCase(),
      reviewer_note: parsed.data.reviewer_note ?? null
    })
    .eq("id", approval.id)
    .eq("decision", "PENDING")
    .select("*")
    .maybeSingle();

  if (updateError) return res.status(409).json({ error: updateError.message });
  if (!updated) return res.status(409).json({ error: "Approval was already decided by another request." });

  return res.json({
    approval: updated,
    note: parsed.data.decision === "approved"
      ? "Approval recorded. Execution remains separately gated; this endpoint does not perform Shopify mutations."
      : "Approval rejected. No external action was executed."
  });
});

app.post("/api/nexus/command", verifyOwner, async (req: OwnerRequest, res: Response) => {
  const message = req.body?.message;
  if (typeof message !== "string" || !message.trim() || message.length > 8000) {
    return res.status(400).json({ error: "Command message must be 1 to 8,000 characters." });
  }
  try {
    const reply = await handleNexusCommand(req.ownerId!, message);
    return res.json({ reply, provider: "google-gemini", execution: "proposal_only" });
  } catch (error) {
    return res.status(502).json({ error: error instanceof Error ? error.message : "Gemini request failed." });
  }
});

app.post("/api/nexus/orchestrate", verifyOwner, async (req: OwnerRequest, res: Response) => {
  const directive = req.body?.directive;
  if (typeof directive !== "string" || !directive.trim() || directive.length > 8000) {
    return res.status(400).json({ error: "Directive must be 1 to 8,000 characters." });
  }
  try {
    const report = await runFleetCommander(req.ownerId!, directive);
    return res.json({ report, provider: "google-gemini", execution: "proposal_only" });
  } catch (error) {
    return res.status(502).json({ error: error instanceof Error ? error.message : "Gemini orchestration failed." });
  }
});

app.listen(PORT, () => console.log(`ColorPopMart NEXUS API listening on port ${PORT}`));
