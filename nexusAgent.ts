import { Agent, run, tool } from "@openai/agents";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";

const db = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

function cleanShopDomain(raw: string): string {
  return raw.replace(/^https?:\/\//i, "").replace(/^:\/\//, "").replace(/\/+$/, "");
}

export async function shopifyGraphQL(query: string, variables: Record<string, unknown> = {}) {
  const domain = cleanShopDomain(process.env.SHOPIFY_STORE_DOMAIN || "");
  const token = process.env.SHOPIFY_ADMIN_TOKEN || "";
  if (!domain || domain === "myshopify.com" || !token || token.includes("xxxxx")) {
    throw new Error("Configure a valid SHOPIFY_STORE_DOMAIN and SHOPIFY_ADMIN_TOKEN in .env");
  }

  const res = await fetch(`https://${domain}/admin/api/2025-01/graphql.json`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Shopify-Access-Token": token,
    },
    body: JSON.stringify({ query, variables }),
  });

  if (!res.ok) throw new Error(`Shopify GraphQL HTTP ${res.status}`);
  return res.json();
}

async function logAudit(ownerId: string, action: string, details: Record<string, unknown>) {
  await db.from("audit_log").insert({
    owner_id: ownerId,
    actor: "NEXUS_SUPER_ADMIN",
    action,
    details,
  });
}

export function createNexus(ownerId: string) {
  const inspectAgents = tool({
    name: "inspect_agents",
    description: "List all registered business agents and their statuses.",
    parameters: z.object({}),
    execute: async () => {
      const { data, error } = await db
        .from("agents")
        .select("id,name,role,status,tools_allowlist")
        .eq("owner_id", ownerId);
      if (error) throw error;
      return data ?? [];
    },
  });

  const createAgent = tool({
    name: "create_agent",
    description: "Create a new draft business agent in the command center.",
    parameters: z.object({
      name: z.string().min(2).max(60),
      role: z.string().min(3).max(120),
      instructions: z.string().min(20).max(4000),
      tools_allowlist: z.array(z.string()).default([]),
    }),
    execute: async ({ name, role, instructions, tools_allowlist }) => {
      const { data, error } = await db
        .from("agents")
        .insert({
          owner_id: ownerId,
          name,
          role,
          instructions,
          status: "draft",
          tools_allowlist,
        })
        .select()
        .single();
      if (error) throw error;
      await logAudit(ownerId, "CREATE_DRAFT_AGENT", { agent_id: data.id, name, role });
      return data;
    },
  });

  const updateAppSetting = tool({
    name: "update_app_setting",
    description: "Update an application setting or workflow configuration key.",
    parameters: z.object({
      setting_key: z.string().min(1).max(100),
      setting_value: z.any(),
    }),
    execute: async ({ setting_key, setting_value }) => {
      const { data, error } = await db
        .from("app_settings")
        .upsert(
          {
            owner_id: ownerId,
            setting_key,
            setting_value,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "owner_id,setting_key" }
        )
        .select()
        .single();
      if (error) throw error;
      await logAudit(ownerId, "UPDATE_APP_SETTING", { setting_key, setting_value });
      return data;
    },
  });

  const inspectShopifyStore = tool({
    name: "inspect_shopify_store",
    description: "Fetch live Shopify products, variant prices, inventory counts, and recent orders.",
    parameters: z.object({
      limit: z.number().int().min(1).max(25).default(10),
    }),
    execute: async ({ limit }) => {
      const gql = await shopifyGraphQL(
        `query StoreState($limit: Int!) {
          shop { name myshopifyDomain currencyCode }
          products(first: $limit, reverse: true) {
            edges {
              node {
                id
                title
                status
                totalInventory
                variants(first: 3) {
                  edges { node { id title price } }
                }
              }
            }
          }
          orders(first: $limit, reverse: true) {
            edges {
              node {
                id
                name
                createdAt
                displayFinancialStatus
                totalPriceSet { shopMoney { amount currencyCode } }
              }
            }
          }
        }`,
        { limit }
      );
      return gql.data;
    },
  });

  const createShopifyDraftProduct = tool({
    name: "create_shopify_draft_product",
    description: "Create a new product in DRAFT status on Shopify.",
    parameters: z.object({
      title: z.string().min(2).max(140),
      descriptionHtml: z.string().default(""),
      productType: z.string().default("General"),
      vendor: z.string().default("NEXUS Store"),
    }),
    execute: async ({ title, descriptionHtml, productType, vendor }) => {
      const gql = await shopifyGraphQL(
        `mutation CreateDraft($input: ProductInput!) {
          productCreate(input: $input) {
            product { id title status handle }
            userErrors { field message }
          }
        }`,
        { input: { title, descriptionHtml, productType, vendor, status: "DRAFT" } }
      );
      await logAudit(ownerId, "SHOPIFY_CREATE_DRAFT_PRODUCT", { title, result: gql.data });
      return gql.data;
    },
  });

  const runPricingCopilot = tool({
    name: "run_pricing_copilot",
    description:
      "Analyze Shopify product variants against target margins and queue recommended price updates for Owner approval.",
    parameters: z.object({
      minMarginPercent: z.number().min(5).max(90).default(30),
      competitorAdjustmentPercent: z.number().min(-30).max(30).default(-2),
    }),
    execute: async ({ minMarginPercent, competitorAdjustmentPercent }) => {
      const data = await shopifyGraphQL(`
        query PricingScan {
          products(first: 10, status: ACTIVE) {
            edges {
              node {
                id
                title
                variants(first: 5) {
                  edges {
                    node {
                      id
                      title
                      price
                      inventoryItem { unitCost { amount } }
                    }
                  }
                }
              }
            }
          }
        }
      `);

      const recommendations: Array<Record<string, unknown>> = [];
      for (const edge of data.data?.products?.edges ?? []) {
        const product = edge.node;
        for (const vEdge of product.variants.edges) {
          const variant = vEdge.node;
          const currentPrice = Number(variant.price);
          const unitCost = Number(variant.inventoryItem?.unitCost?.amount ?? 0);
          if (!currentPrice) continue;

          const floorPrice = unitCost > 0 ? unitCost / (1 - minMarginPercent / 100) : currentPrice * 0.9;
          const rawTarget = currentPrice * (1 + competitorAdjustmentPercent / 100);
          const recommendedPrice = Number(Math.max(floorPrice, rawTarget).toFixed(2));

          if (Math.abs(recommendedPrice - currentPrice) >= 0.5) {
            const { data: queued } = await db
              .from("approval_requests")
              .insert({
                owner_id: ownerId,
                title: `Reprice ${product.title} (${variant.title}): $${currentPrice} -> $${recommendedPrice}`,
                action_type: "SHOPIFY_UPDATE_PRICE",
                payload: {
                  productId: product.id,
                  variantId: variant.id,
                  oldPrice: currentPrice,
                  price: recommendedPrice,
                },
                risk_level: "medium",
                status: "pending",
              })
              .select("id,title")
              .single();

            recommendations.push({
              product: product.title,
              currentPrice,
              recommendedPrice,
              approvalId: queued?.id,
            });
          }
        }
      }

      await logAudit(ownerId, "PRICING_COPILOT_SCAN", {
        scanned_count: recommendations.length,
        minMarginPercent,
      });

      return { queued_recommendations: recommendations.length, items: recommendations };
    },
  });

  const queueOwnerApproval = tool({
    name: "queue_owner_approval",
    description:
      "Queue any high-risk action (ACTIVATE_AGENT, SHOPIFY_PUBLISH_PRODUCT, SHOPIFY_UPDATE_PRICE, LIVE_MODE_SWITCH) for explicit Owner approval.",
    parameters: z.object({
      title: z.string().min(3).max(140),
      action_type: z.enum([
        "ACTIVATE_AGENT",
        "SHOPIFY_PUBLISH_PRODUCT",
        "SHOPIFY_UPDATE_PRICE",
        "LIVE_MODE_SWITCH",
      ]),
      payload: z.record(z.any()),
      risk_level: z.enum(["low", "medium", "high"]),
    }),
    execute: async ({ title, action_type, payload, risk_level }) => {
      const { data, error } = await db
        .from("approval_requests")
        .insert({
          owner_id: ownerId,
          title,
          action_type,
          payload,
          risk_level,
          status: "pending",
        })
        .select()
        .single();
      if (error) throw error;
      await logAudit(ownerId, "QUEUE_OWNER_APPROVAL", { approval_id: data.id, title, risk_level });
      return { queued: true, approval: data };
    },
  });

  return new Agent({
    name: "NEXUS AI — Super Admin",
    model: process.env.OPENAI_MODEL || "gpt-4.1",
    instructions: `
      You are NEXUS AI — Super Admin, the highest-level business administrator for the owner's AI Money Command Center and connected Shopify store.
      - The authenticated user is the sole Owner. Never bypass owner authority.
      - Manage agents, settings, workflows, and Shopify drafts directly using your tools.
      - NEVER activate live agents, publish Shopify products, change live prices, or switch to LIVE mode without calling queue_owner_approval first.
      - Keep answers concise, crisp, and actionable for both dashboard display and voice readout.
    `,
    tools: [
      inspectAgents,
      createAgent,
      updateAppSetting,
      inspectShopifyStore,
      createShopifyDraftProduct,
      runPricingCopilot,
      queueOwnerApproval,
    ],
  });
}

export async function handleNexusCommand(ownerId: string, userMessage: string) {
  await db.from("chat_messages").insert({
    owner_id: ownerId,
    role: "user",
    content: userMessage,
  });

  const nexus = createNexus(ownerId);
  const result = await run(nexus, userMessage);
  const replyText = String(result.finalOutput ?? "Command executed.");

  await db.from("chat_messages").insert({
    owner_id: ownerId,
    role: "assistant",
    content: replyText,
  });

  return replyText;
}
