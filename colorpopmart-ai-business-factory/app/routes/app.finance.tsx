import { NexusWorkspace } from "../components/NexusWorkspace";

export default function Finance() {
  return <s-page heading="Finance & Profit"><s-link slot="breadcrumb-actions" href="/app">Command Center</s-link><NexusWorkspace view="finance" /></s-page>;
}
