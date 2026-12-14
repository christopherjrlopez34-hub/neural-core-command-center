import { generateGeminiText } from "./gemini.js";

function cleanShopDomain(raw: string): string {
  return raw.replace(/^https?:\/\//i, "").replace(/^:\/\//, "").replace(/\/+$/, "");
}

export async function shopifyGraphQL(query: string, variables: Record<string, unknown> = {}) {
  const domain = cleanShopDomain(process.env.SHOPIFY_STORE_DOMAIN || "");
  const token = process.env.SHOPIFY_ADMIN_TOKEN || "";
  if (!domain || domain === "myshopify.com" || !token || token.includes("xxxxx")) {
    throw new Error("Configure SHOPIFY_STORE_DOMAIN and SHOPIFY_ADMIN_TOKEN in the backend environment");
  }
  const response = await fetch(`https://${domain}/admin/api/2025-01/graphql.json`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": token },
    body: JSON.stringify({ query, variables })
  });
  if (!response.ok) throw new Error(`Shopify GraphQL HTTP ${response.status}`);
  const result = await response.json() as any;
  if (result.errors?.length) throw new Error(JSON.stringify(result.errors));
  return result;
}

export async function handleNexusCommand(_ownerId: string, userMessage: string): Promise<string> {
  if (typeof userMessage !== "string" || !userMessage.trim()) throw new Error("A non-empty command is required");
  return generateGeminiText(`
You are NEXUS AI, the planning assistant for the ColorPopMart command center.
You may analyze, explain, and prepare proposals. You do not have permission to publish products,
change prices, spend money, send messages, issue refunds, or perform external mutations.
Never claim an action was executed. Consequential actions require explicit owner approval.
Distinguish verified facts from assumptions. Keep the answer concise and operational.

OWNER COMMAND:
${userMessage}
`);
}
