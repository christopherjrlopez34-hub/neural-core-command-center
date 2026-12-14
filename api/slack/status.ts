type VercelRequest = { method?: string };
type VercelResponse = {
  status(code: number): VercelResponse;
  json(value: unknown): void;
};

export default function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed." });
  const configured = Boolean(
    process.env.SLACK_CONNECTOR_UID &&
    process.env.SLACK_CHANNEL_ID &&
    process.env.SUPABASE_URL &&
    process.env.SUPABASE_ANON_KEY &&
    process.env.OWNER_USER_ID
  );
  return res.status(200).json({
    service: "colorpopmart-slack-notifications",
    configured,
    provider: "vercel-connect",
    auth: "owner-session-required",
    delivery: configured ? "ready-for-authenticated-test" : "setup-required"
  });
}
