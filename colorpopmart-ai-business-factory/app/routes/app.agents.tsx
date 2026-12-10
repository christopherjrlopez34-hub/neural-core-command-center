import { NexusWorkspace } from "../components/NexusWorkspace";

export default function AgentFleet() {
  return <s-page heading="Agent Fleet" backAction={{url:"/app",label:"Command Center"}}><NexusWorkspace view="agents" /></s-page>;
}
