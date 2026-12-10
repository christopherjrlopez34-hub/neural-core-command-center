import { NexusWorkspace } from "../components/NexusWorkspace";

export default function Approvals() {
  return <s-page heading="Approval Airlock" backAction={{url:"/app",label:"Command Center"}}><NexusWorkspace view="approvals" /></s-page>;
}
