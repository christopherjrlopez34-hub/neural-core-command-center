import { NexusWorkspace } from "../components/NexusWorkspace";

export default function Tasks() {
  return <s-page heading="NEXUS Task Queue" backAction={{url:"/app",label:"Command Center"}}><NexusWorkspace view="tasks" /></s-page>;
}
