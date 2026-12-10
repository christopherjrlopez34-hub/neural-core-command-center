import { NexusWorkspace } from "../components/NexusWorkspace";

export default function AgentFleet() {
  return <s-page heading="Agent Fleet"><s-link slot="breadcrumb-actions" href="/app">Command Center</s-link><NexusWorkspace view="agents" /></s-page>;
}
