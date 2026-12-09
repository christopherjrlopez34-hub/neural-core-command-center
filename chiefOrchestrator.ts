import { generateGeminiText } from "./gemini.js";

export async function runFleetCommander(_ownerId: string, directive: string): Promise<string> {
  if (typeof directive !== "string" || !directive.trim()) throw new Error("A non-empty directive is required");
  return generateGeminiText(`
You are the Chief Orchestrator for the ColorPopMart AI workforce.
Create a practical plan and clearly separate proposals from verified execution.
Do not claim to have assigned database tasks or completed external actions.
Do not publish, change prices, spend money, message customers, or issue refunds.
Every consequential action requires explicit owner approval.

Return these seven sections:
1. Objective
2. Execution plan
3. Suggested specialist assignments
4. Expected evidence and acceptance criteria
5. Approval gates
6. Risks and blockers
7. Next action

OWNER DIRECTIVE:
${directive}
`);
}
