import { useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { ensureShopAgents } from "../agents.server";
import prisma from "../db.server";

type Money = { amount: string; currencyCode: string };
type OrderNode = {
  id: string;
  name: string;
  createdAt: string;
  displayFinancialStatus: string | null;
  totalPriceSet: { shopMoney: Money };
};

export async function loader({ request }: LoaderFunctionArgs) {
  const { admin, session } = await authenticate.admin(request);
  await ensureShopAgents(session.shop);
  const response = await admin.graphql(
    "query ColorPopMartCommandCenter { shop { name myshopifyDomain currencyCode } productsCount { count } ordersCount { count } orders(first: 8, sortKey: CREATED_AT, reverse: true) { nodes { id name createdAt displayFinancialStatus totalPriceSet { shopMoney { amount currencyCode } } } } }"
  );
  const result = await response.json();
  if (!response.ok || result.errors) {
    throw new Response("Shopify could not load the command-center data.", { status: 502 });
  }
  const data = result.data;
  const recentOrders: OrderNode[] = data.orders.nodes;
  const recentGross = recentOrders.reduce((sum, order) => sum + Number(order.totalPriceSet.shopMoney.amount || 0), 0);
  const [agentCount, openTasks, pendingApprovals, auditCount, queuedWorkflows] = await Promise.all([
    prisma.agent.count({ where: { shop: session.shop } }),
    prisma.task.count({ where: { shop: session.shop, status: { in: ["OPEN", "IN_PROGRESS"] } } }),
    prisma.approval.count({ where: { shop: session.shop, status: "PENDING" } }),
    prisma.auditEvent.count({ where: { shop: session.shop } }),
    prisma.workflowRun.count({ where: { shop: session.shop, status: "QUEUED" } }),
  ]);
  return {
    shop: data.shop,
    productCount: data.productsCount.count,
    orderCount: data.ordersCount.count,
    recentOrders,
    recentGross: recentGross.toFixed(2),
    recentOrderCount: recentOrders.length,
    agentCount,
    openTasks,
    pendingApprovals,
    auditCount,
    queuedWorkflows,
  };
}

const agents = [
  ["Boss AI CEO", "Executive coordination", "DIRECTOR"],
  ["Product Scout", "Market opportunities", "RESEARCH"],
  ["Trend Hunter", "Trends and competitors", "RESEARCH"],
  ["Product Architect", "Product specifications", "DESIGN"],
  ["Product Designer", "Product assets", "CREATIVE"],
  ["Content Creator", "Product content", "CREATIVE"],
  ["Quality Inspector", "Quality and compliance checks", "QUALITY"],
  ["Listing Specialist", "Shopify listing drafts", "COMMERCE"],
  ["SEO Specialist", "Search optimization", "GROWTH"],
  ["Marketing Director", "Campaign planning", "GROWTH"],
  ["Sales Analyst", "Store performance", "INTELLIGENCE"],
  ["Finance Controller", "Verified costs and profit", "FINANCE"],
];

const machines = [
  ["01", "Product Discovery", "Research demand, niches and competition"],
  ["02", "Product Manufacturing", "Create digital and physical product assets"],
  ["03", "Quality Control", "Inspect content, files and product readiness"],
  ["04", "Product Listing", "Prepare Shopify titles, copy and SEO"],
  ["05", "Marketing", "Prepare campaigns and launch calendars"],
  ["06", "Sales Growth", "Analyze orders and conversion opportunities"],
  ["07", "Finance", "Reconcile sales, fees, refunds and costs"],
  ["08", "Customer Experience", "Prepare support and product feedback"],
];

export default function CommandCenter() {
  const data = useLoaderData<typeof loader>();
  const money = (value: string, currency: string) => new Intl.NumberFormat("en-US", { style: "currency", currency }).format(Number(value));
  return (
    <s-page heading="COLORPOPMART — AI BUSINESS FACTORY">
      <s-section>
        <s-banner tone="info" heading="Boss AI is in owner-controlled mode">
          Agents can research and prepare work. Publishing, advertising spend, refunds and customer messages remain behind your approval.
        </s-banner>
      </s-section>
      <s-section heading="Neural command network">
        <div style={{background:"radial-gradient(circle at 50% 42%, rgba(0,210,255,.22), transparent 34%), linear-gradient(135deg,#071426,#08101d 55%,#10102a)",border:"1px solid rgba(0,210,255,.35)",borderRadius:18,padding:20,color:"#e8f7ff",boxShadow:"0 0 34px rgba(0,190,255,.12)"}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,flexWrap:"wrap"}}>
            <div><div style={{fontSize:11,letterSpacing:3,color:"#59e7ff"}}>COLORPOPMART / NEURAL CORE</div><h2 style={{fontSize:24,fontWeight:800,margin:"8px 0 4px"}}>BOSS AI CEO</h2><div style={{color:"#9bb7c9",fontSize:13}}>Central command · owner-controlled operating mode</div></div>
            <span style={{border:"1px solid rgba(52,211,153,.45)",background:"rgba(16,185,129,.12)",color:"#6ee7b7",borderRadius:999,padding:"7px 12px",fontSize:11,fontWeight:700}}>● CONNECTED TO SHOPIFY</span>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(135px,1fr))",gap:10,marginTop:22}}>
            {["SALES","PRODUCT LAB","MARKETING","OPERATIONS","FINANCE","INTELLIGENCE"].map((label,i)=><div key={label} style={{border:"1px solid rgba(74,190,255,.25)",background:"rgba(9,31,53,.72)",borderRadius:12,padding:13,textAlign:"center"}}><div style={{fontSize:10,color:"#61dcff",letterSpacing:1.5}}>{label}</div><div style={{fontSize:12,color:"#d7eaf7",marginTop:6}}>{["Growth signals","Product pipeline","Campaign drafts","Workflow control","Verified ledger","Store insights"][i]}</div></div>)}
          </div>
          <div style={{textAlign:"center",marginTop:18,fontSize:11,color:"#7da3bd"}}>AGENTS PREPARE · QUALITY GATE INSPECTS · OWNER APPROVES · SHOPIFY EXECUTES</div>
        </div>
      </s-section>
      <s-section heading="Live store command center">
        <s-grid gridTemplateColumns="repeat(auto-fit, minmax(180px, 1fr))" gap="base">
          <s-grid-item><s-box padding="base" borderRadius="large" background="subdued"><s-text color="subdued">Shopify products</s-text><s-heading>{data.productCount}</s-heading><s-text color="subdued">Live catalog count</s-text></s-box></s-grid-item>
          <s-grid-item><s-box padding="base" borderRadius="large" background="subdued"><s-text color="subdued">All-time orders</s-text><s-heading>{data.orderCount}</s-heading><s-text color="subdued">Shopify order count</s-text></s-box></s-grid-item>
          <s-grid-item><s-box padding="base" borderRadius="large" background="subdued"><s-text color="subdued">Recent order gross</s-text><s-heading>{money(data.recentGross, data.shop.currencyCode)}</s-heading><s-text color="subdued">Latest {data.recentOrderCount} orders only; not profit</s-text></s-box></s-grid-item>
          <s-grid-item><s-box padding="base" borderRadius="large" background="subdued"><s-text color="subdued">Store connection</s-text><s-heading>Connected</s-heading><s-text color="subdued">{data.shop.myshopifyDomain}</s-text></s-box></s-grid-item>
        </s-grid>
      </s-section>
      <s-section heading="Workforce operations">
        <s-grid gridTemplateColumns="repeat(auto-fit, minmax(170px, 1fr))" gap="base">
          <s-grid-item><s-box padding="base" borderRadius="large" background="subdued"><s-text color="subdued">Registered agents</s-text><s-heading>{data.agentCount}</s-heading><s-text color="subdued">Role registry records</s-text></s-box></s-grid-item>
          <s-grid-item><s-box padding="base" borderRadius="large" background="subdued"><s-text color="subdued">Open tasks</s-text><s-heading>{data.openTasks}</s-heading><s-text color="subdued">Persisted assignments</s-text></s-box></s-grid-item>
          <s-grid-item><s-box padding="base" borderRadius="large" background="subdued"><s-text color="subdued">Pending approvals</s-text><s-heading>{data.pendingApprovals}</s-heading><s-text color="subdued">Awaiting owner decision</s-text></s-box></s-grid-item>
          <s-grid-item><s-box padding="base" borderRadius="large" background="subdued"><s-text color="subdued">Audit events</s-text><s-heading>{data.auditCount}</s-heading><s-text color="subdued">Recorded app actions</s-text></s-box></s-grid-item>
          <s-grid-item><s-box padding="base" borderRadius="large" background="subdued"><s-text color="subdued">Queued workflows</s-text><s-heading>{data.queuedWorkflows}</s-heading><s-text color="subdued">Waiting for worker service</s-text></s-box></s-grid-item>
        </s-grid>
        <s-stack direction="inline" gap="base">
          <s-button href="/app/tasks">Open task queue</s-button>
          <s-button href="/app/approvals">Review approvals</s-button>
          <s-button href="/app/audit">View audit log</s-button>
          <s-button href="/app/workflows">Workflow machines</s-button>
          <s-button href="/app/memory">Business memory</s-button>
        </s-stack>
      </s-section>
      <s-section heading="Boss AI CEO">
        <s-box padding="base" borderRadius="large" border>
          <s-stack direction="inline" gap="base" alignItems="center">
            <s-badge tone="success">OWNER CONTROL</s-badge>
            <s-heading>Executive command hub</s-heading>
          </s-stack>
          <s-paragraph>Mission: build a complete AI-operated ecommerce business for ColorPopMart, with digital and physical products and sustainable profitability as the objective.</s-paragraph>
          <s-paragraph>Current rule: prepare autonomously; ask the owner before high-impact actions.</s-paragraph>
        </s-box>
      </s-section>
      <s-section heading="Agent fleet">
        <s-grid gridTemplateColumns="repeat(auto-fit, minmax(220px, 1fr))" gap="base">
          {agents.map(([name, role, team]) => <s-grid-item key={name}><s-box padding="base" borderRadius="large" border><s-stack direction="inline" justifyContent="space-between" alignItems="center"><s-heading>{name}</s-heading><s-badge>{team}</s-badge></s-stack><s-text color="subdued">{role}</s-text><s-text color="subdued">Configured role · execution requires backend worker</s-text></s-box></s-grid-item>)}
        </s-grid>
      </s-section>
      <s-section heading="Automated business machines">
        <s-grid gridTemplateColumns="repeat(auto-fit, minmax(220px, 1fr))" gap="base">
          {machines.map(([number, name, description]) => <s-grid-item key={number}><s-box padding="base" borderRadius="large" border><s-text color="subdued">{number} / MACHINE</s-text><s-heading>{name}</s-heading><s-paragraph>{description}</s-paragraph><s-badge tone="info">Workflow design</s-badge></s-box></s-grid-item>)}
        </s-grid>
      </s-section>
      <s-section heading="Latest Shopify orders">
        {data.recentOrders.length === 0 ? <s-empty-state heading="No orders yet" description="New Shopify orders will appear here once the store receives them." /> :
          <s-table>
            <s-table-header-row><s-table-header listSlot="primary">Order</s-table-header><s-table-header>Created</s-table-header><s-table-header>Status</s-table-header><s-table-header listSlot="secondary">Total</s-table-header></s-table-header-row>
            <s-table-body>
              {data.recentOrders.map((order) => <s-table-row key={order.id}><s-table-cell>{order.name}</s-table-cell><s-table-cell>{new Date(order.createdAt).toLocaleDateString()}</s-table-cell><s-table-cell>{order.displayFinancialStatus ?? "Unknown"}</s-table-cell><s-table-cell>{money(order.totalPriceSet.shopMoney.amount, order.totalPriceSet.shopMoney.currencyCode)}</s-table-cell></s-table-row>)}
            </s-table-body>
          </s-table>
        }
      </s-section>
      <s-section heading="Navigation roadmap">
        <s-paragraph>Agent Fleet · AI Factory · Product Research · Product Studio · Product Library · Shopify Listings · Marketing Center · Sales Intelligence · Customer Service · Finance &amp; Profit · Workflow Machines · Task Queue · Approval Airlock · Business Intelligence · Settings &amp; Integrations.</s-paragraph>
      </s-section>
    </s-page>
  );
}
