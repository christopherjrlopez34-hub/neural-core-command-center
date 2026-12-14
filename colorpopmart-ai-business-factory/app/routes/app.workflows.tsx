import { NexusWorkspace } from "../components/NexusWorkspace";

export default function Workflows() {
  return <s-page heading="Workflow Machines"><s-link slot="breadcrumb-actions" href="/app">Command Center</s-link><NexusWorkspace view="workflows" /></s-page>;
}
