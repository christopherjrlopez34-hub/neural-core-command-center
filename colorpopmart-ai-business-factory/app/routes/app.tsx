import { Link, Outlet, useLoaderData, useRouteError } from "react-router";
import { NavMenu } from "@shopify/app-bridge-react";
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
    <AppProvider embedded apiKey={apiKey}>
      <NavMenu>
        <Link to="/app" rel="home">Command Center</Link>
        <Link to="/app/agents">Agent Fleet</Link>
        <Link to="/app/factory">AI Factory</Link>
        <Link to="/app/approvals">Approval Airlock</Link>
        <Link to="/app/tasks">Task Queue</Link>
        <Link to="/app/finance">Finance &amp; Profit</Link>
        <Link to="/app/audit">Audit Log</Link>
        <Link to="/app/workflows">Workflow Machines</Link>
        <Link to="/app/memory">Business Goals &amp; Memory</Link>
      </NavMenu>
      <Outlet />
    </AppProvider>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (args) => boundary.headers(args);
