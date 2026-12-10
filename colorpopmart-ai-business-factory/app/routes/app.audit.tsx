import { NexusWorkspace } from "../components/NexusWorkspace";

export default function AuditLog() {
  return <s-page heading="NEXUS Audit Log" backAction={{url:"/app",label:"Command Center"}}><NexusWorkspace view="audit" /></s-page>;
}
