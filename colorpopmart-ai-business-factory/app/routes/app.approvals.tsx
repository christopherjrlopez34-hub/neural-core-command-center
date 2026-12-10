import { NexusWorkspace } from "../components/NexusWorkspace";

export default function Approvals() {
  return <s-page heading="Approval Airlock"><s-link slot="breadcrumb-actions" href="/app">Command Center</s-link><NexusWorkspace view="approvals" /></s-page>;
}
