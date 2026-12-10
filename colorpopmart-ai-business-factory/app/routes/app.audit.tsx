import { useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";

export async function loader({ request }: LoaderFunctionArgs) {
  const { session } = await authenticate.admin(request);
  const events = await prisma.auditEvent.findMany({ where: { shop: session.shop }, orderBy: { createdAt: "desc" }, take: 100 });
  return { events };
}

export default function AuditLog() {
  const { events } = useLoaderData<typeof loader>();
  return <s-page heading="Business Audit Log" backAction={{url:"/app",label:"Command Center"}}>
    <s-banner tone="info" heading="Traceable owner actions">This log records task creation and approval decisions. It is not yet a complete audit of Shopify or external provider actions.</s-banner>
    {events.length === 0 ? <s-empty-state heading="No audit events yet" description="Task and approval activity will be recorded here." /> :
      <s-stack gap="small">
        {events.map((event) => <s-box key={event.id} padding="base" borderRadius="large" border>
          <s-stack direction="inline" justifyContent="space-between" alignItems="center"><s-heading>{event.action.replaceAll("_"," ")}</s-heading><s-text color="subdued">{new Date(event.createdAt).toLocaleString()}</s-text></s-stack>
          <s-text>{event.entityType} · {event.entityId}</s-text>
          <s-text color="subdued">Actor: {event.actor}</s-text>
          <s-text color="subdued">{event.details}</s-text>
        </s-box>)}
      </s-stack>
    }
  </s-page>;
}
