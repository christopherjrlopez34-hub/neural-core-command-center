import { NexusWorkspace } from "../components/NexusWorkspace";

export default function Workflows() {
  return <s-page heading="Workflow Machines" backAction={{url:"/app",label:"Command Center"}}><NexusWorkspace view="workflows" /></s-page>;
}
