import { useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { ensureShopAgents } from "../agents.server";
import prisma from "../db.server";

export async function loader({ request }: LoaderFunctionArgs) {
  const { session } = await authenticate.admin(request);
  await ensureShopAgents(session.shop);
  const agents = await prisma.agent.findMany({ where: { shop: session.shop }, orderBy: [{ department: "asc" }, { name: "asc" }] });
  const taskCounts = await prisma.task.groupBy({ by: ["agentSlug"], where: { shop: session.shop, status: { in: ["OPEN", "IN_PROGRESS", "NEEDS_APPROVAL"] } }, _count: { _all: true } });
  const counts = Object.fromEntries(taskCounts.map((item) => [item.agentSlug, item._count._all]));
  return { agents, counts };
}

export default function AgentFleet() {
  const { agents, counts } = useLoaderData<typeof loader>();
  return <s-page heading="Agent Fleet" backAction={{url:"/app",label:"Command Center"}}>
    <s-banner tone="info" heading="Persistent agent registry">Twelve agent roles are stored per Shopify shop. They are staged definitions, not live AI workers; no agent is represented as running until a real provider and worker are configured.</s-banner>
    <s-grid gridTemplateColumns="repeat(auto-fit, minmax(240px, 1fr))" gap="base">
      {agents.map((agent) => <s-grid-item key={agent.id}><s-box padding="base" borderRadius="large" border><s-stack direction="inline" justifyContent="space-between" alignItems="center"><s-heading>{agent.name}</s-heading><s-badge tone={agent.status === "ACTIVE" ? "success" : "warning"}>{agent.status}</s-badge></s-stack><s-text color="subdued">{agent.department}</s-text><s-paragraph>{agent.mission}</s-paragraph><s-text>Open assignments: {counts[agent.slug] ?? 0}</s-text></s-box></s-grid-item>)}
    </s-grid>
  </s-page>;
}
