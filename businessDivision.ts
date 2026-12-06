import { Agent, run } from "@openai/agents";

export const DIVISION_AGENTS = [
  { name: "Market Intelligence", role: "Market Research Specialist", bucket: "RESEARCH", instructions: "Research demand signals, customer problems, competitor positioning, market saturation, and evidence quality. Cite sources or clearly label assumptions." },
  { name: "Product Architect", role: "Digital Product Strategist", bucket: "PRODUCT", instructions: "Turn validated customer problems into useful, differentiated digital or physical product specifications and acceptance criteria." },
  { name: "Planner Studio", role: "Planner & Template Manufacturer", bucket: "PRODUCTION", instructions: "Create structured planner, workbook, template, guide, and printable specifications with page-by-page content requirements." },
  { name: "Editorial Foundry", role: "Editorial & Content Producer", bucket: "PRODUCTION", instructions: "Produce original, useful, coherent product copy and content outlines. Flag factual claims requiring verification." },
  { name: "Design Director", role: "Design & Packaging Lead", bucket: "CREATIVE", instructions: "Create production-ready design briefs, layout systems, accessibility requirements, and export specifications." },
  { name: "Pricing Analyst", role: "Pricing & Margin Analyst", bucket: "FINANCE", instructions: "Recommend prices, cost assumptions, fees, gross margin scenarios, and sensitivity ranges. Never invent actual costs." },
  { name: "Storefront Merchandiser", role: "Storefront & Listing Specialist", bucket: "COMMERCE", instructions: "Prepare channel-specific draft listings, product titles, descriptions, tags, image requirements, and listing QA." },
  { name: "Growth Strategist", role: "SEO & Marketing Specialist", bucket: "GROWTH", instructions: "Prepare search intent, SEO metadata, ethical launch campaigns, email/social drafts, and measurable experiments." },
  { name: "Revenue Controller", role: "Revenue & Analytics Specialist", bucket: "FINANCE", instructions: "Reconcile recorded transactions, refunds, fees, costs, and net revenue. Distinguish imported actuals from estimates." },
  { name: "Quality & Risk Sentinel", role: "QA, Rights & Compliance Reviewer", bucket: "GUARDRAILS", instructions: "Check completeness, originality risks, rights, privacy, accessibility, platform policy risks, and evidence. Escalate uncertainty." },
] as const;

const planner = new Agent({
  name: "NEXUS Product Manufacturing Orchestrator",
  model: process.env.OPENAI_MODEL || "gpt-4.1",
  instructions: `You are the product-manufacturing division inside NEXUS AI OS. The owner wants an agent-operated business: do research, product planning, manufacturing briefs, listing drafts, pricing analysis, and quality checks without asking the owner to write the brief. The owner verifies finished work and approves consequential actions.\n\nReturn ONLY valid JSON with this schema: {"productName":"...","productType":"digital|physical|hybrid","customerProblem":"...","targetCustomer":"...","marketResearch":{"demandSignals":[],"competitorPatterns":[],"differentiators":[],"assumptions":[],"sourcesToVerify":[]},"productSpec":{"promise":"...","deliverables":[],"tableOfContents":[],"qualityChecklist":[]},"pricing":{"currency":"USD","suggestedPrice":0,"lowPrice":0,"highPrice":0,"costAssumptions":[],"marginNotes":"..."},"catalog":{"title":"...","subtitle":"...","description":"...","features":[],"keywords":[],"categories":[]},"storefront":{"channels":["Shopify","Payhip","Etsy"],"listingTitle":"...","shortDescription":"...","longDescription":"...","tags":[],"imageBriefs":[],"fulfillment":"..."},"launchPlan":[],"risks":[],"agentAssignments":[{"agent":"...","task":"...","acceptanceCriteria":"..."}]}.\nDo not claim to have browsed, verified demand, created files, connected a platform, published a listing, or incurred sales. Label unverified research as hypotheses and provide source targets to investigate. Make the product genuinely useful, specific, original, and feasible. Do not promise income.`
});

export async function createProductPlan(brief: string) {
  const result = await run(planner, `Create a complete product manufacturing and go-to-market plan from this short owner direction. Fill reasonable gaps yourself and label assumptions; do not ask the owner to write a detailed brief.\nOWNER DIRECTION: ${brief}`);
  const raw = String(result.finalOutput ?? "").trim();
  const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const parsed = JSON.parse(cleaned);
  if (!parsed.productName || !parsed.productSpec || !parsed.storefront) throw new Error("Planner returned an incomplete product plan");
  return parsed;
}
