import { Form, redirect, useLoaderData } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";

export async function loader({ request }: LoaderFunctionArgs) {
  const { session } = await authenticate.admin(request);
  const memories = await prisma.businessMemory.findMany({ where: { shop: session.shop }, orderBy: { updatedAt: "desc" }, take: 100 });
  return { memories };
}

export async function action({ request }: ActionFunctionArgs) {
  const { session } = await authenticate.admin(request);
  const form = await request.formData();
  const title = String(form.get("title") ?? "").trim().slice(0, 160);
  const category = String(form.get("category") ?? "DECISION").trim().slice(0, 40);
  const content = String(form.get("content") ?? "").trim().slice(0, 8000);
  if (!title || !content) return new Response("A memory title and content are required.", { status: 400 });
  const memory = await prisma.businessMemory.create({ data: { shop: session.shop, title, category, content } });
  await prisma.auditEvent.create({ data: { shop: session.shop, actor: "shop-owner", action: "BUSINESS_MEMORY_CREATED", entityType: "BusinessMemory", entityId: memory.id, details: JSON.stringify({ title, category }) } });
  return redirect("/app/memory");
}

export default function BusinessMemoryPage() {
  const { memories } = useLoaderData<typeof loader>();
  return <s-page heading="Business Memory" backAction={{url:"/app",label:"Command Center"}}>
    <s-banner tone="info" heading="Owner-managed business knowledge">Save product decisions, research findings, operating rules and lessons. These notes are stored for this Shopify shop; they are not automatically injected into an AI model until a provider and retrieval workflow are connected.</s-banner>
    <s-section heading="Save a business memory">
      <Form method="post">
        <s-stack gap="base">
          <s-text-field label="Memory title" name="title" required maxLength={160} />
          <s-select label="Category" name="category">
            <s-option value="DECISION">Decision</s-option><s-option value="PRODUCT">Product</s-option><s-option value="RESEARCH">Research</s-option><s-option value="CUSTOMER">Customer insight</s-option><s-option value="OPERATIONS">Operations</s-option><s-option value="LESSON">Lesson learned</s-option>
          </s-select>
          <s-text-area label="Memory content" name="content" rows={5} required />
          <s-button variant="primary" type="submit">Save memory</s-button>
        </s-stack>
      </Form>
    </s-section>
    <s-section heading="Saved knowledge">
      {memories.length === 0 ? <s-empty-state heading="No business memories saved" description="Your saved operating rules and decisions will appear here." /> :
        <s-stack gap="base">
          {memories.map((memory) => <s-box key={memory.id} padding="base" borderRadius="large" border>
            <s-stack direction="inline" justifyContent="space-between" alignItems="center"><s-heading>{memory.title}</s-heading><s-badge>{memory.category}</s-badge></s-stack>
            <s-paragraph>{memory.content}</s-paragraph>
            <s-text color="subdued">Updated {new Date(memory.updatedAt).toLocaleString()}</s-text>
          </s-box>)}
        </s-stack>
      }
    </s-section>
  </s-page>;
}
