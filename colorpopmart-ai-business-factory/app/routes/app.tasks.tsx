import { Form, redirect, useLoaderData } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { randomUUID } from "node:crypto";
import { authenticate } from "../shopify.server";
import { ensureShopAgents } from "../agents.server";
import prisma from "../db.server";

export async function loader({ request }: LoaderFunctionArgs) {
  const { session } = await authenticate.admin(request);
  await ensureShopAgents(session.shop);
  const [tasks, agents] = await Promise.all([
    prisma.task.findMany({ where: { shop: session.shop }, include: { approvals: { orderBy: { createdAt: "desc" }, take: 1 } }, orderBy: { createdAt: "desc" }, take: 60 }),
    prisma.agent.findMany({ where: { shop: session.shop }, orderBy: { name: "asc" } }),
  ]);
  return { tasks, agents };
}

export async function action({ request }: ActionFunctionArgs) {
  const { session } = await authenticate.admin(request);
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");

  if (intent === "create_task") {
    const title = String(form.get("title") ?? "").trim().slice(0, 180);
    const description = String(form.get("description") ?? "").trim().slice(0, 4000);
    const agentSlug = String(form.get("agentSlug") ?? "boss-ai-ceo");
    const priority = String(form.get("priority") ?? "NORMAL");
    if (!title) return new Response("A task title is required.", { status: 400 });
    const allowedAgents = await prisma.agent.findMany({ where: { shop: session.shop }, select: { slug: true } });
    if (!allowedAgents.some((agent) => agent.slug === agentSlug)) return new Response("Unknown agent assignment.", { status: 400 });
    const duplicate = await prisma.task.findFirst({ where: { shop: session.shop, title, agentSlug, status: { in: ["OPEN", "IN_PROGRESS", "NEEDS_APPROVAL"] } } });
    if (!duplicate) {
      const task = await prisma.task.create({ data: { shop: session.shop, title, description, agentSlug, priority: ["LOW","NORMAL","HIGH","URGENT"].includes(priority) ? priority : "NORMAL", idempotencyKey: randomUUID(), createdBy: "shop-owner" } });
      await prisma.auditEvent.create({ data: { shop: session.shop, actor: "shop-owner", action: "TASK_CREATED", entityType: "Task", entityId: task.id, details: JSON.stringify({ title, agentSlug, priority }) } });
    }
    return redirect("/app/tasks");
  }

  if (intent === "request_approval") {
    const taskId = String(form.get("taskId") ?? "");
    const actionType = String(form.get("actionType") ?? "GENERAL_REVIEW");
    const summary = String(form.get("summary") ?? "").trim().slice(0, 500);
    const task = await prisma.task.findFirst({ where: { id: taskId, shop: session.shop } });
    if (!task || !summary) return new Response("A valid task and approval summary are required.", { status: 400 });
    const existingApproval = await prisma.approval.findFirst({ where: { shop: session.shop, taskId: task.id, actionType, status: "PENDING" } });
    if (!existingApproval) {
      const approval = await prisma.approval.create({ data: { shop: session.shop, taskId: task.id, actionType, summary, requestedBy: "shop-owner" } });
      await prisma.task.update({ where: { id: task.id }, data: { status: "NEEDS_APPROVAL" } });
      await prisma.auditEvent.create({ data: { shop: session.shop, actor: "shop-owner", action: "APPROVAL_REQUESTED", entityType: "Approval", entityId: approval.id, details: JSON.stringify({ taskId: task.id, actionType }) } });
    }
    return redirect("/app/approvals");
  }
  return new Response("Unsupported task action.", { status: 400 });
}

export default function Tasks() {
  const { tasks, agents } = useLoaderData<typeof loader>();
  return <s-page heading="Task Queue" backAction={{url:"/app",label:"Command Center"}}>
    <s-banner tone="info" heading="Persistent task tracking">Tasks are saved to the app database. Creating a task records an assignment only; it does not start an AI worker or perform external actions.</s-banner>
    <s-section heading="Create a task">
      <Form method="post">
        <input type="hidden" name="intent" value="create_task" />
        <s-stack gap="base">
          <s-text-field label="Task title" name="title" required maxLength={180} />
          <s-text-area label="Description / expected outcome" name="description" rows={3} />
          <s-select label="Assign to agent" name="agentSlug">
            {agents.map((agent) => <s-option key={agent.slug} value={agent.slug}>{agent.name}</s-option>)}
          </s-select>
          <s-select label="Priority" name="priority">
            <s-option value="LOW">Low</s-option><s-option value="NORMAL" selected>Normal</s-option><s-option value="HIGH">High</s-option><s-option value="URGENT">Urgent</s-option>
          </s-select>
          <s-button variant="primary" type="submit">Add task to queue</s-button>
        </s-stack>
      </Form>
    </s-section>
    <s-section heading="Saved tasks">
      {tasks.length === 0 ? <s-empty-state heading="Your queue is empty" description="Create a task above to start tracking work for your agent fleet." /> :
        <s-stack gap="base">
          {tasks.map((task) => <s-box key={task.id} padding="base" borderRadius="large" border>
            <s-stack gap="small">
              <s-stack direction="inline" justifyContent="space-between" alignItems="center"><s-heading>{task.title}</s-heading><s-badge tone={task.status === "NEEDS_APPROVAL" ? "warning" : task.status === "COMPLETED" ? "success" : "info"}>{task.status.replaceAll("_"," ")}</s-badge></s-stack>
              <s-text color="subdued">{agents.find((agent) => agent.slug === task.agentSlug)?.name ?? task.agentSlug} · {task.priority} priority · {new Date(task.createdAt).toLocaleString()}</s-text>
              {task.description ? <s-paragraph>{task.description}</s-paragraph> : null}
              <s-text color="subdued">Progress: {task.progress}% · ID: {task.id}</s-text>
              <Form method="post">
                <input type="hidden" name="intent" value="request_approval" />
                <input type="hidden" name="taskId" value={task.id} />
                <s-stack gap="small">
                  <s-text-field label="Approval summary" name="summary" placeholder="Describe what needs owner review" required />
                  <s-select label="Approval type" name="actionType">
                    <s-option value="PRODUCT_PUBLISH">Publish product</s-option><s-option value="AD_SPEND">Advertising spend</s-option><s-option value="CUSTOMER_MESSAGE">Send customer message</s-option><s-option value="REFUND">Issue refund</s-option><s-option value="GENERAL_REVIEW">General review</s-option>
                  </s-select>
                  <s-button type="submit">Request owner approval</s-button>
                </s-stack>
              </Form>
            </s-stack>
          </s-box>)}
        </s-stack>
      }
    </s-section>
  </s-page>;
}
