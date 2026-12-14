import { NexusWorkspace } from "../components/NexusWorkspace";

export default function Factory() {
  return <s-page heading="AI Factory"><s-link slot="breadcrumb-actions" href="/app">Command Center</s-link><NexusWorkspace view="workflows" /></s-page>;
}
