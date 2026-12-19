import "dotenv/config";
import express, { type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { handleNexusCommand } from "./nexusAgent.js";
import { runFleetCommander } from "./chiefOrchestrator.js";

const ConfigSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(8787),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  SHOPIFY_STORE_DOMAIN: z.string().trim().min(1).default("colorpopmart2.myshopify.com"),
  ALLOWED_ORIGINS: z.string().default(""),
  SUPABASE_URL: z.string().url(),
  SUPABASE_ANON_KEY: z.string().trim().min(1),
  OWNER_USER_ID: z.string().uuid()
});

const configResult = ConfigSchema.safeParse(process.env);
if (!configResult.success) {
  const missing = configResult.error.issues
    .filter((issue) => issue.path.length > 0)
    .map((issue) => String(issue.path[0]));
  console.error(`Invalid server configuration: ${[...new Set(missing)].join(", ")}`);
  process.exit(1);
}

const config = configResult.data;
const app = express();

type OwnerRequest = Request & { ownerId?: string; db?: SupabaseClient };
type AsyncHandler = (req: OwnerRequest, res: Response, next: NextFunction) => Promise<unknown>;

function asyncHandler(handler: AsyncHandler) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(handler(req as OwnerRequest, res, next)).catch(next);
  };
}

function isAllowedOrigin(origin: string | undefined) {
  if (!origin) return true;
  if (config.NODE_ENV !== "production") return true;

  try {
    const parsed = new URL(origin);
    const configuredOrigins = new Set(
      config.ALLOWED_ORIGINS.split(",").map((value) => value.trim()).filter(Boolean)
    );
    return parsed.protocol === "https:" &&
      (configuredOrigins.has(parsed.origin) ||
        parsed.hostname === "admin.shopify.com" ||
        parsed.hostname === "myshopify.com" ||
        parsed.hostname.endsWith(".myshopify.com"));
  } catch {
    return false;
  }
}

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      ...helmet.contentSecurityPolicy.getDefaultDirectives(),
      "frame-ancestors": ["'self'", "https://*.myshopify.com", "https://admin.shopify.com"]
    }
  }
}));
app.use((req, res, next) => {
  if (!isAllowedOrigin(req.headers.origin)) {
    return res.status(403).json({ error: "Origin not allowed." });
  }
  return next();
});
app.use(cors({
  origin: true
}));
app.use(express.json({ limit: "256kb" }));
app.use("/api/", rateLimit({ windowMs: 60_000, max: 60 }));
app.use(express.static(path.join(process.cwd(), "public")));

export async function verifyOwner(req: OwnerRequest, res: Response, next: NextFunction) {
  try {
    const authorization = req.headers.authorization || "";
    const token = authorization.toLowerCase().startsWith("bearer ")
      ? authorization.slice(7).trim()
      : "";
    if (!token) return res.status(401).json({ error: "A valid Supabase bearer token is required." });
    const userClient = createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const { data, error } = await userClient.auth.getUser(token);
    if (error || !data.user) return res.status(401).json({ error: "Invalid or expired session." });
    if (data.user.id !== config.OWNER_USER_ID) {
      return res.status(403).json({ error: "Owner authorization required." });
    }
    req.ownerId = data.user.id;
    req.db = userClient;
    return next();
  } catch (error) {
    console.error("Owner authentication failed", error);
    return res.status(401).json({ error: "Authentication failed." });
  }
}

app.get("/health", (_req, res) => res.status(200).json({
  ok: true,
  service: "colorpopmart-command-center-api",
  timestamp: new Date().toISOString(),
  environment: config.NODE_ENV
}));

app.get("/api/nexus/health", verifyOwner, asyncHandler(async (req, res) => {
  const { count, error } = await req.db!.from("nexus_tasks")
    .select("id", { count: "exact", head: true })
    .eq("owner_user_id", req.ownerId)
    .eq("shop_domain", config.SHOPIFY_STORE_DOMAIN);
  if (error) {
    console.error("Nexus database health check failed", error);
    return res.status(503).json({ ok: false, database: "unavailable" });
  }
  return res.json({ ok: true, database: "connected", taskCount: count ?? 0, shopDomain: config.SHOPIFY_STORE_DOMAIN });
}));

/**
 * Read-only compatibility endpoints for the Live Assembly Pipeline.
 * Authentication uses the owner's Supabase access token (Bearer), never
 * the Supabase service-role key or a hard-coded shared owner secret.
 */
app.get("/api/assembly/health", verifyOwner, asyncHandler(async (req, res) => {
  const { count, error } = await req.db!.from("nexus_tasks")
    .select("id", { count: "exact", head: true })
    .eq("owner_user_id", req.ownerId)
    .eq("shop_domain", config.SHOPIFY_STORE_DOMAIN);
  if (error) {
    console.error("Assembly pipeline health check failed", error);
    return res.status(503).json({ ok: false, database: "unavailable" });
  }
  return res.json({
    ok: true,
    database: "connected",
    shopDomain: config.SHOPIFY_STORE_DOMAIN,
    taskCount: count ?? 0,
    executionMode: "SIMULATED",
    liveExecutionEnabled: false
  });
}));

app.get("/api/assembly/tasks", verifyOwner, asyncHandler(async (req, res) => {
  const requestedLimit = Number(req.query.limit);
  const limit = Number.isFinite(requestedLimit)
    ? Math.min(100, Math.max(1, Math.floor(requestedLimit)))
    : 50;

  const [taskResult, agentResult] = await Promise.all([
    req.db!.from("nexus_tasks")
      .select("id,title,notes,department,agent_key,action_type,priority,due_at,mode,status,requires_approval,quality_report,last_error,retry_count,created_at,updated_at,completed_at,execution_proof", { count: "exact" })
      .eq("owner_user_id", req.ownerId)
      .eq("shop_domain", config.SHOPIFY_STORE_DOMAIN)
      .order("created_at", { ascending: false })
      .limit(limit),
    req.db!.from("nexus_division_agents")
      .select("agent_key,agent_name,department,is_active")
      .eq("is_active", true)
      .order("sort_order")
  ]);

  if (taskResult.error) {
    console.error("Assembly tasks query failed", taskResult.error);
    return res.status(503).json({ error: "Could not load assembly tasks." });
  }
  if (agentResult.error) {
    console.error("Assembly agent roster query failed", agentResult.error);
    return res.status(503).json({ error: "Could not load the assembly agent roster." });
  }

  const agentNames = new Map((agentResult.data ?? []).map((agent) => [agent.agent_key, agent.agent_name]));
  const tasks = (taskResult.data ?? []).map((task) => ({
    ...task,
    agent_name: task.agent_key ? agentNames.get(task.agent_key) ?? task.agent_key : null
  }));
  const byStatus = tasks.reduce<Record<string, number>>((totals, task) => {
    const status = String(task.status || "UNKNOWN").toUpperCase();
    totals[status] = (totals[status] || 0) + 1;
    return totals;
  }, {});

  return res.json({
    ok: true,
    source: "supabase",
    shopDomain: config.SHOPIFY_STORE_DOMAIN,
    total: taskResult.count ?? tasks.length,
    returned: tasks.length,
    limit,
    tasks,
    summary: { byStatus },
    executionMode: "SIMULATED",
    liveExecutionEnabled: false
  });
}));

app.get("/api/nexus/state", verifyOwner, asyncHandler(async (req, res) => {
  const db = req.db!;
  const [tasks, approvals, agents, missions, performance, ledger, audit] = await Promise.all([
    db.from("nexus_tasks").select("*").eq("owner_user_id", req.ownerId).eq("shop_domain", config.SHOPIFY_STORE_DOMAIN).order("created_at", { ascending: false }).limit(100),
    db.from("nexus_approvals").select("*, nexus_tasks!inner(title,department,action_type,owner_user_id)").eq("nexus_tasks.owner_user_id", req.ownerId).eq("shop_domain", config.SHOPIFY_STORE_DOMAIN).order("created_at", { ascending: false }).limit(100),
    db.from("nexus_division_agents").select("*").eq("is_active", true).order("sort_order"),
    db.from("nexus_missions").select("*").eq("owner_user_id", req.ownerId).eq("shop_domain", config.SHOPIFY_STORE_DOMAIN).order("created_at", { ascending: false }),
    db.from("nexus_agent_performance").select("*").eq("owner_user_id", req.ownerId).eq("shop_domain", config.SHOPIFY_STORE_DOMAIN).order("period_start", { ascending: false }).limit(100),
    db.from("nexus_execution_ledger").select("*, nexus_tasks!inner(owner_user_id)").eq("nexus_tasks.owner_user_id", req.ownerId).eq("shop_domain", config.SHOPIFY_STORE_DOMAIN).order("executed_at", { ascending: false }).limit(100),
    db.from("nexus_audit_logs").select("*, nexus_tasks!inner(owner_user_id)").eq("nexus_tasks.owner_user_id", req.ownerId).eq("shop_domain", config.SHOPIFY_STORE_DOMAIN).order("created_at", { ascending: false }).limit(50)
  ]);
  const errors = [tasks.error, approvals.error, agents.error, missions.error, performance.error, ledger.error, audit.error].filter(Boolean);
  if (errors.length) {
    console.error("Could not load Nexus command center state", errors);
    return res.status(503).json({ error: "Could not load command center state." });
  }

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
}));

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

app.post("/api/tasks", verifyOwner, asyncHandler(async (req, res) => {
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
  if (error) {
    console.error("Nexus task creation failed", error);
    return res.status(503).json({ error: "Could not create the task." });
  }
  return res.status(201).json({ task_id: data, mode: "SIMULATED", environment: "simulation", note: "Task recorded in safe mode. No external action was executed." });
}));

const ApprovalDecisionSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  reviewer_note: z.string().max(2000).optional()
});

app.post("/api/nexus/approvals/:id/decide", verifyOwner, asyncHandler(async (req, res) => {
  const parsed = ApprovalDecisionSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Decision must be approved or rejected." });
  const approvalId = z.string().uuid().safeParse(req.params.id);
  if (!approvalId.success) return res.status(400).json({ error: "Approval ID must be a valid UUID." });

  const { data: updated, error: updateError } = await req.db!.rpc("nexus_decide_approval", {
    p_approval_id: approvalId.data,
    p_decision: parsed.data.decision.toUpperCase(),
    p_reviewer_note: parsed.data.reviewer_note ?? null
  });
  if (updateError) {
    console.error("Nexus approval decision failed", updateError);
    return res.status(409).json({ error: "Approval could not be decided." });
  }

  return res.json({
    approval: updated,
    note: parsed.data.decision === "approved"
      ? "Approval recorded. Execution remains separately gated; this endpoint does not perform Shopify mutations."
      : "Approval rejected. No external action was executed."
  });
}));

app.post("/api/nexus/command", verifyOwner, asyncHandler(async (req, res) => {
  const message = req.body?.message;
  if (typeof message !== "string" || !message.trim() || message.length > 8000) {
    return res.status(400).json({ error: "Command message must be 1 to 8,000 characters." });
  }
  try {
    const reply = await handleNexusCommand(req.ownerId!, message);
    return res.json({ reply, provider: "google-gemini", execution: "proposal_only" });
  } catch (error) {
    console.error("Gemini Nexus command failed", error);
    return res.status(502).json({ error: "Gemini request failed." });
  }
}));

app.post("/api/nexus/orchestrate", verifyOwner, asyncHandler(async (req, res) => {
  const directive = req.body?.directive;
  if (typeof directive !== "string" || !directive.trim() || directive.length > 8000) {
    return res.status(400).json({ error: "Directive must be 1 to 8,000 characters." });
  }
  try {
    const report = await runFleetCommander(req.ownerId!, directive);
    return res.json({ report, provider: "google-gemini", execution: "proposal_only" });
  } catch (error) {
    console.error("Gemini Nexus orchestration failed", error);
    return res.status(502).json({ error: "Gemini orchestration failed." });
  }
}));

app.use((_req, res) => {
  res.status(404).json({ error: "Not found." });
});

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error("Unhandled request error", error);
  if (res.headersSent) return;
  res.status(500).json({ error: "Internal server error." });
});

export { app };

const isMainModule = process.argv[1]
  ? import.meta.url === pathToFileURL(process.argv[1]).href
  : false;

if (isMainModule) {
  const server = app.listen(config.PORT, () => {
    console.log(`ColorPopMart NEXUS API listening on port ${config.PORT}`);
  });

  server.on("error", (error) => {
    console.error("Server failed to start", error);
    process.exit(1);
  });

  let shuttingDown = false;
  const shutdown = (signal: NodeJS.Signals) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`Received ${signal}; shutting down`);
    server.close((error) => {
      if (error) {
        console.error("Error while closing server", error);
        process.exit(1);
      }
      process.exit(0);
    });

    setTimeout(() => {
      console.error("Graceful shutdown timed out");
      process.exit(1);
    }, 10_000).unref();
  };

  process.once("SIGTERM", () => shutdown("SIGTERM"));
  process.once("SIGINT", () => shutdown("SIGINT"));
}
