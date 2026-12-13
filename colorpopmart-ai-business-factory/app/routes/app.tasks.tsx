import { NexusWorkspace } from "../components/NexusWorkspace";

export default function Tasks() {
  return <s-page heading="NEXUS Task Queue"><s-link slot="breadcrumb-actions" href="/app">Command Center</s-link><NexusWorkspace view="tasks" /></s-page>;
}
