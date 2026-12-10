import { Form, redirect, useLoaderData } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";

const machines = [
  ["product-discovery","Product Discovery","Research demand, niches and competitors."],
  ["product-manufacturing","Product Manufacturing","Prepare digital product and physical product briefs."],
  ["quality-control","Quality Control","Inspect files, content and product completeness."],
  ["product-listing","Product Listing","Prepare Shopify listing drafts."],
  ["marketing","Marketing","Prepare campaign concepts and launch plans."],
  ["sales-growth","Sales Growth","Review conversion and product performance."],
  ["finance","Finance","Reconcile available revenue and expense evidence."],
  ["customer-experience","Customer Experience","Classify customer issues and draft replies."],
] as const;

export async function loader({ request }: LoaderFunctionArgs) {
  const { session } = await authenticate.admin(request);
  const runs = await prisma.workflowRun.findMany({ where: { shop: session.shop }, orderBy: { createdAt: "desc" }, take: 50 });
  return { runs };
}

export async function action({ request }: ActionFunctionArgs) {
  const { session } = await authenticate.admin(request);
  const form = await request.formData();
  const machineSlug = String(form.get("machineSlug") ?? "");
  const objective = String(form.get("objective") ?? "").trim().slice(0, 1000);
  const machine = machines.find(([slug]) => slug === machineSlug);
  if (!machine || !objective) return new Response("Choose a machine and enter an objective.", { status: 400 });
  const run = await prisma.workflowRun.create({
    data: { shop: session.shop, machineSlug, status: "QUEUED", input: JSON.stringify({ objective, requestedBy: "shop-owner" }) },
  });
  await prisma.auditEvent.create({
    data: { shop: session.shop, actor: "shop-owner", action: "WORKFLOW_QUEUED", entityType: "WorkflowRun", entityId: run.id, details: JSON.stringify({ machineSlug, objective }) },
  });
  return redirect("/app/workflows");
}

export default function Workflows() {
  const { runs } = useLoaderData<typeof loader>();
  return <s-page heading="Workflow Machines" backAction={{url:"/app",label:"Command Center"}}>
    <s-banner tone="info" heading="Workflow request queue">Requests are persisted with QUEUED status. No worker is connected yet, so submitting a workflow does not start AI execution or change Shopify data.</s-banner>
    <s-section heading="Queue a machine">
      <Form method="post">
        <s-stack gap="base">
          <s-select label="Choose machine" name="machineSlug">
            {machines.map(([slug,name]) => <s-option key={slug} value={slug}>{name}</s-option>)}
          </s-select>
          <s-text-area label="Business objective / input" name="objective" rows={4} required />
          <s-button variant="primary" type="submit">Add to workflow queue</s-button>
        </s-stack>
      </Form>
    </s-section>
    <s-section heading="Workflow history">
      {runs.length === 0 ? <s-empty-state heading="No workflow requests" description="Queued machine requests will be listed here." /> :
        <s-stack gap="base">
          {runs.map((run) => <s-box key={run.id} padding="base" borderRadius="large" border>
            <s-stack direction="inline" justifyContent="space-between" alignItems="center"><s-heading>{machines.find(([slug]) => slug === run.machineSlug)?.[1] ?? run.machineSlug}</s-heading><s-badge tone={run.status === "COMPLETED" ? "success" : run.status === "FAILED" ? "critical" : "info"}>{run.status}</s-badge></s-stack>
            <s-text color="subdued">Requested {new Date(run.createdAt).toLocaleString()} · Run ID {run.id}</s-text>
            <s-paragraph>{JSON.parse(run.input).objective ?? "No objective provided."}</s-paragraph>
          </s-box>)}
        </s-stack>
      }
    </s-section>
  </s-page>;
}
