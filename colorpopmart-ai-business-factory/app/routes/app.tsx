import { Outlet, useLoaderData, useRouteError } from "react-router";
import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { AppProvider } from "@shopify/shopify-app-react-router/react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import shopify from "../shopify.server";

export async function loader({ request }: LoaderFunctionArgs) {
  await shopify.authenticate.admin(request);
  return { apiKey: process.env.SHOPIFY_API_KEY ?? "" };
}

export default function AppLayout() {
  const { apiKey } = useLoaderData<typeof loader>();
  return (
    <AppProvider apiKey={apiKey}>
      <s-app-nav>
        <s-link href="/app">Command Center</s-link>
        <s-link href="/app/agents">Agent Fleet</s-link>
        <s-link href="/app/factory">AI Factory</s-link>
        <s-link href="/app/approvals">Approval Airlock</s-link>
        <s-link href="/app/tasks">Task Queue</s-link>
        <s-link href="/app/finance">Finance &amp; Profit</s-link>
        <s-link href="/app/audit">Audit Log</s-link>
        <s-link href="/app/workflows">Workflow Machines</s-link>
        <s-link href="/app/memory">Business Goals &amp; Memory</s-link>
      </s-app-nav>
      <Outlet />
    </AppProvider>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (args) => boundary.headers(args);
