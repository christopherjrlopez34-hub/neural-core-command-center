import { NexusWorkspace } from "../components/NexusWorkspace";

export default function BusinessMemory() {
  return <s-page heading="Business Goals & Memory"><s-link slot="breadcrumb-actions" href="/app">Command Center</s-link><NexusWorkspace view="memory" /></s-page>;
}
