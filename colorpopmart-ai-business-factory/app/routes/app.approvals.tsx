import { Form, redirect, useLoaderData } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";

export async function loader({ request }: LoaderFunctionArgs) {
  const { session } = await authenticate.admin(request);
  const approvals = await prisma.approval.findMany({
    where: { shop: session.shop },
    include: { task: true },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    take: 80,
  });
  return { approvals };
}

export async function action({ request }: ActionFunctionArgs) {
  const { session } = await authenticate.admin(request);
  const form = await request.formData();
  const id = String(form.get("approvalId") ?? "");
  const decision = String(form.get("decision") ?? "");
  const decisionNote = String(form.get("decisionNote") ?? "").trim().slice(0, 1000);
  if (!id || !["APPROVED", "REJECTED"].includes(decision)) return new Response("Invalid approval decision.", { status: 400 });

  const approval = await prisma.approval.findFirst({ where: { id, shop: session.shop } });
  if (!approval) return new Response("Approval not found.", { status: 404 });
  if (approval.status !== "PENDING") return new Response("This approval has already been decided.", { status: 409 });

  await prisma.$transaction([
    prisma.approval.update({ where: { id }, data: { status: decision, decidedBy: "shop-owner", decisionNote, decidedAt: new Date() } }),
    ...(approval.taskId ? [prisma.task.update({ where: { id: approval.taskId }, data: { status: decision === "APPROVED" ? "OPEN" : "BLOCKED" } })] : []),
    prisma.auditEvent.create({ data: { shop: session.shop, actor: "shop-owner", action: decision === "APPROVED" ? "APPROVAL_ACCEPTED" : "APPROVAL_REJECTED", entityType: "Approval", entityId: id, details: JSON.stringify({ taskId: approval.taskId, actionType: approval.actionType, decisionNote, execution: "NOT_PERFORMED" }) } }),
  ]);
  return redirect("/app/approvals");
}

export default function Approvals() {
  const { approvals } = useLoaderData<typeof loader>();
  const pending = approvals.filter((item) => item.status === "PENDING");
  return <s-page heading="Approval Airlock" backAction={{url:"/app",label:"Command Center"}}>
    <s-banner tone="warning" heading="Decisions are recorded; actions are not executed">Approving an item records your decision and audit event only. It does not publish a product, spend advertising money, issue a refund or send a customer message. Execution adapters will be added separately with action-specific safeguards.</s-banner>
    <s-section heading={`Pending owner review · ${pending.length}`}>
      {pending.length === 0 ? <s-empty-state heading="No pending approvals" description="When a task needs your decision, its request will appear here." /> :
        <s-stack gap="base">
          {pending.map((item) => <s-box key={item.id} padding="base" borderRadius="large" border>
            <s-stack gap="base">
              <s-stack direction="inline" justifyContent="space-between" alignItems="center"><s-heading>{item.summary}</s-heading><s-badge tone="warning">PENDING</s-badge></s-stack>
              <s-text color="subdued">{item.actionType.replaceAll("_"," ")} · Requested {new Date(item.createdAt).toLocaleString()}</s-text>
              {item.task ? <s-text>Related task: {item.task.title}</s-text> : null}
              <Form method="post">
                <input type="hidden" name="approvalId" value={item.id} />
                <s-stack gap="small">
                  <s-text-field label="Decision note (optional)" name="decisionNote" />
                  <s-stack direction="inline" gap="base">
                    <s-button variant="primary" tone="success" type="submit" name="decision" value="APPROVED">Approve request</s-button>
                    <s-button tone="critical" type="submit" name="decision" value="REJECTED">Reject request</s-button>
                  </s-stack>
                </s-stack>
              </Form>
            </s-stack>
          </s-box>)}
        </s-stack>
      }
    </s-section>
    <s-section heading="Decision history">
      {approvals.filter((item) => item.status !== "PENDING").length === 0 ? <s-text color="subdued">No decisions recorded yet.</s-text> :
        <s-stack gap="small">
          {approvals.filter((item) => item.status !== "PENDING").map((item) => <s-box key={item.id} padding="base" borderRadius="large" border><s-stack direction="inline" justifyContent="space-between"><s-text>{item.summary}</s-text><s-badge tone={item.status === "APPROVED" ? "success" : "critical"}>{item.status}</s-badge></s-stack><s-text color="subdued">{item.actionType} · {item.decidedAt ? new Date(item.decidedAt).toLocaleString() : ""}</s-text>{item.decisionNote ? <s-paragraph>{item.decisionNote}</s-paragraph> : null}</s-box>)}
        </s-stack>
      }
    </s-section>
  </s-page>;
}
