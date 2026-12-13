import { generateGeminiJson } from "./gemini.js";

export const DIVISION_AGENTS = [
  { name: "Market Intelligence", role: "Market Research Specialist", bucket: "RESEARCH", instructions: "Identify demand signals and competitor patterns; label unverified assumptions." },
  { name: "Product Architect", role: "Digital Product Strategist", bucket: "PRODUCT", instructions: "Create differentiated product specifications and acceptance criteria." },
  { name: "Planner Studio", role: "Planner & Template Manufacturer", bucket: "PRODUCTION", instructions: "Create structured planner and printable specifications." },
  { name: "Editorial Foundry", role: "Editorial & Content Producer", bucket: "PRODUCTION", instructions: "Create original product content and copy." },
  { name: "Design Director", role: "Design & Packaging Lead", bucket: "CREATIVE", instructions: "Prepare production-ready design briefs and export specifications." },
  { name: "Pricing Analyst", role: "Pricing & Margin Analyst", bucket: "FINANCE", instructions: "Model price and margin scenarios without inventing costs." },
  { name: "Storefront Merchandiser", role: "Storefront & Listing Specialist", bucket: "COMMERCE", instructions: "Prepare draft listings, metadata, and listing QA." },
  { name: "Growth Strategist", role: "SEO & Marketing Specialist", bucket: "GROWTH", instructions: "Prepare SEO and marketing experiments; do not send campaigns." },
  { name: "Revenue Controller", role: "Revenue & Analytics Specialist", bucket: "FINANCE", instructions: "Reconcile only verified transactions and distinguish estimates." },
  { name: "Quality & Risk Sentinel", role: "QA, Rights & Compliance Reviewer", bucket: "GUARDRAILS", instructions: "Review completeness, originality, rights, privacy, and policy risks." }
] as const;

export async function createProductPlan(brief: string) {
  if (typeof brief !== "string" || !brief.trim()) throw new Error("A product brief is required");
  const plan = await generateGeminiJson<any>(`
Create a practical product manufacturing and go-to-market plan for this owner direction.
Return one JSON object with keys: productName, productType, customerProblem, targetCustomer,
marketResearch, productSpec, pricing, catalog, storefront, launchPlan, risks, agentAssignments.
Use arrays for lists. Label unverified demand and competitor claims as hypotheses.
Do not claim to have browsed, created files, published listings, connected platforms, or generated sales.
Do not promise income. No external actions are authorized.

OWNER DIRECTION:
${brief}
`);
  if (!plan?.productName || !plan?.productSpec || !plan?.storefront) throw new Error("Gemini returned an incomplete product plan");
  return plan;
}
