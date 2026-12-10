import prisma from "./db.server";

export const agentDefinitions = [
  ["boss-ai-ceo","Boss AI CEO","EXECUTIVE","Coordinates departments, assigns work and enforces owner approval gates."],
  ["product-scout","Product Scout","RESEARCH","Finds product and niche opportunities."],
  ["trend-hunter","Trend Hunter","RESEARCH","Tracks market trends, keywords and competitor signals."],
  ["product-architect","Product Architect","PRODUCT","Defines product requirements and specifications."],
  ["product-designer","Product Designer","CREATIVE","Creates visual product concepts and production briefs."],
  ["content-creator","Content Creator","CREATIVE","Prepares product copy, instructions and content assets."],
  ["quality-inspector","Quality Inspector","QUALITY","Checks deliverables for quality, completeness and usability."],
  ["listing-specialist","Listing Specialist","COMMERCE","Prepares Shopify product listing drafts."],
  ["seo-specialist","SEO Specialist","GROWTH","Prepares search metadata and keyword recommendations."],
  ["marketing-director","Marketing Director","GROWTH","Plans campaigns and launch calendars."],
  ["sales-analyst","Sales Analyst","INTELLIGENCE","Analyzes Shopify orders and sales performance."],
  ["finance-controller","Finance Controller","FINANCE","Reconciles verified revenue, costs, fees and profit."],
] as const;

export async function ensureShopAgents(shop: string) {
  await Promise.all(agentDefinitions.map(([slug, name, department, mission]) =>
    prisma.agent.upsert({
      where: { shop_slug: { shop, slug } },
      create: { shop, slug, name, department, mission, status: "STAGED" },
      update: { name, department, mission },
    })
  ));
}
