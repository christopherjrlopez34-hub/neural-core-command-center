# ColorPopMart Slack notifications

This integration uses Vercel Connect to obtain a short-lived Slack app token at runtime. No Slack bot token is stored in source code or in a long-lived environment variable.

## 1. Create and authorize the Slack connector

In the Vercel dashboard, open the team's **Connect** area and create a Slack connector named `colorpopmart`. Authorize the Slack workspace that should receive ColorPopMart alerts. Grant only the `chat:write` bot scope.

The expected connector UID is `slack/colorpopmart`. If Vercel assigns a different UID, use the exact UID shown in Connect.

## 2. Attach it to the Vercel project

Attach the connector to the `nexus-colorpopmart` project for the environments where you want alerts (start with Preview; add Production after verifying the test). The bot must be invited to the destination Slack channel.

## 3. Configure server-side environment variables

Set these in Vercel Project Settings → Environment Variables. Do not put them in browser code.

- `SLACK_CONNECTOR_UID` = the exact connector UID, for example `slack/colorpopmart`
- `SLACK_CHANNEL_ID` = destination channel ID, for example `C0123456789`
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `OWNER_USER_ID`

The last three must match the existing owner-authenticated NEXUS backend. Never use the service-role key in this notification function.

## 4. Endpoints

- `GET /api/slack/status` reports whether the required configuration is present. It does not reveal credentials.
- `POST /api/slack/notify` sends an allowlisted event after validating the owner's Supabase bearer session.

Example body:

```json
{
  "event_id": "d9428888-122b-4d2e-8d2d-4e0b4f0b31e1",
  "event": "approval_required",
  "title": "Review product listing draft",
  "priority": "HIGH",
  "agent": "Product Listing Minion",
  "task_id": "task-123",
  "details": "A draft is ready for owner review."
}
```

Supported event names: `test`, `task_created`, `task_completed`, `approval_required`, `qa_blocked`, `critical_issue`.

## Current limitation

The current browser dashboard still uses local browser storage and does not establish a Supabase owner session. The endpoint therefore fails closed until the owner sign-in/session flow is connected. This prevents an unauthenticated public page from being used to spam the Slack channel. Automatic task/approval alerts also require the cloud task backend to call this endpoint after verified state changes.
