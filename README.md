# Neural Core Command Center

A standalone, client-side dashboard prototype for exploring an AI operations and revenue command-center interface. The application is implemented in `AI_Command_Center___Revenue_Ecosystem.html` and uses Tailwind CSS from its CDN.

## Run locally

Open `AI_Command_Center___Revenue_Ecosystem.html` in a modern browser. No build step or server is required. The dashboard stores its state in the browser's `localStorage` under `neural_command_center_v1`.

## What the prototype includes

- Home dashboard with revenue KPIs, an animated neural-network canvas, and a cyber-floorplan view.
- Department cards with simulated agent status and workflow-cycle controls.
- A directive console that queues proposed actions for human approval.
- An approval queue and a revenue/execution ledger.
- Demo and live-labelled workspace modes, with manual revenue entry and CSV/JSON export.
- Responsive desktop and mobile navigation.

## Important: prototype, not a live revenue or AI system

The interface is a front-end demonstration. The current HTML does not connect to an AI model, Stripe, a server-side webhook, or a persistent database. Agent cycles and projected amounts are simulated in the browser; changing to “LIVE” mode does not connect a payment processor or verify that revenue is real. State is local to the current browser profile and can be cleared with browser storage.

The Stripe endpoint shown in the interface is a placeholder (`api.neuralcore.local`) and is not an operational webhook URL. Do not enter payment credentials or treat demo values, projections, KPI labels, or generated ledger entries as verified business data.

## n8n integration status

The HTML currently has no n8n webhook URL field or webhook dispatch implementation. Any n8n integration must be added to the application code and configured against a real, access-controlled endpoint before it can work. A production integration should validate destinations, use server-side secrets and authentication, validate incoming/outgoing payloads, and avoid sending sensitive data directly from the browser.

## Before production use

- Replace browser-only state with an authenticated backend and durable storage.
- Implement and test server-side payment-provider webhook verification; never trust a browser-submitted revenue amount as a payment event.
- Connect directive handling to an explicitly configured AI/service backend and show its actual result and failure states.
- Enforce authorization and human approval on the server for consequential actions.
- Escape or safely render user-controlled text. Review dynamic HTML rendering and test malicious input before exposing the app to untrusted users.
- Remove or qualify simulated metrics and “live” status claims until they are backed by verified data.

## Repository contents

- `AI_Command_Center___Revenue_Ecosystem.html` — standalone dashboard prototype.
- `text.txt` — repository-provided source/reference text.
