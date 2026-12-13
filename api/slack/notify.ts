import { getToken } from "@vercel/connect";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

type VercelRequest = {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
};
type VercelResponse = {
  status(code: number): VercelResponse;
  json(value: unknown): void;
  setHeader(name: string, value: string): void;
};

const EventSchema = z.object({
  event_id: z.string().uuid(),
  event: z.enum(["test", "task_created", "task_completed", "approval_required", "qa_blocked", "critical_issue"]),
  title: z.string().trim().min(1).max(160),
  details: z.string().trim().max(500).optional(),
  agent: z.string().trim().max(80).optional(),
  priority: z.enum(["LOW", "NORMAL", "HIGH", "CRITICAL"]).optional(),
  task_id: z.string().trim().max(100).optional()
});

const labels: Record<z.infer<typeof EventSchema>["event"], string> = {
  test: "ColorPopMart Slack connection test",
  task_created: "New task created",
  task_completed: "Task completed",
  approval_required: "Owner approval required",
  qa_blocked: "Quality check blocked",
  critical_issue: "Critical system issue"
};

function getHeader(req: VercelRequest, name: string): string {
  const value = req.headers[name] ?? req.headers[name.toLowerCase()];
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed." });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;
  const ownerUserId = process.env.OWNER_USER_ID;
  const connector = process.env.SLACK_CONNECTOR_UID;
  const channel = process.env.SLACK_CHANNEL_ID;

  if (!supabaseUrl || !supabaseAnonKey || !ownerUserId) {
    return res.status(503).json({ error: "Owner authentication is not configured." });
  }
  if (!connector || !channel) {
    return res.status(503).json({ error: "Slack is not configured. Connect the Slack connector and set the destination channel in Vercel." });
  }

  const authorization = getHeader(req, "authorization");
  const bearer = authorization.toLowerCase().startsWith("bearer ") ? authorization.slice(7).trim() : "";
  if (!bearer) return res.status(401).json({ error: "Owner sign-in is required." });

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: `Bearer ${bearer}` } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data: userData, error: authError } = await supabase.auth.getUser(bearer);
  if (authError || !userData.user) return res.status(401).json({ error: "Invalid or expired owner session." });
  if (userData.user.id !== ownerUserId) return res.status(403).json({ error: "Owner authorization required." });

  const parsed = EventSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid notification payload.", details: parsed.error.flatten() });

  const event = parsed.data;
  const text = [
    `*ColorPopMart · ${labels[event.event]}*`,
    `*Title:* ${event.title}`,
    event.priority ? `*Priority:* ${event.priority}` : "",
    event.agent ? `*Agent:* ${event.agent}` : "",
    event.task_id ? `*Task:* ${event.task_id}` : "",
    event.details ? `*Details:* ${event.details}` : "",
    "_Sent by ColorPopMart NEXUS_"
  ].filter(Boolean).join("\n");

  try {
    const token = await getToken(connector, {
      subject: { type: "app" },
      scopes: ["chat:write"]
    });
    const slackResponse = await fetch("https://slack.com/api/chat.postMessage", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        channel,
        text,
        client_msg_id: event.event_id,
        unfurl_links: false,
        unfurl_media: false
      })
    });
    const slackResult = await slackResponse.json() as { ok?: boolean; error?: string; ts?: string; channel?: string };
    if (!slackResponse.ok || !slackResult.ok) {
      console.error("Slack notification rejected", { status: slackResponse.status, error: slackResult.error ?? "unknown_error" });
      return res.status(502).json({ error: "Slack did not accept the notification.", reason: slackResult.error ?? "provider_error" });
    }
    return res.status(200).json({ ok: true, event: event.event, channel: slackResult.channel, timestamp: slackResult.ts });
  } catch (error) {
    console.error("Slack notification failed", error instanceof Error ? error.message : "unknown_error");
    return res.status(502).json({ error: "Could not obtain a Slack token or send the notification. Check the Vercel Connect setup." });
  }
}
