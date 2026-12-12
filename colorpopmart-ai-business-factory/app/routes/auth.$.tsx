import type { LoaderFunctionArgs } from "react-router";
import shopify from "../shopify.server";

export async function loader({ request }: LoaderFunctionArgs) {
  return shopify.authenticate.admin(request);
}
