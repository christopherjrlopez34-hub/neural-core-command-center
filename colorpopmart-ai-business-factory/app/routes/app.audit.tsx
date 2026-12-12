import { NexusWorkspace } from "../components/NexusWorkspace";

export default function AuditLog() {
  return <s-page heading="NEXUS Audit Log"><s-link slot="breadcrumb-actions" href="/app">Command Center</s-link><NexusWorkspace view="audit" /></s-page>;
}
