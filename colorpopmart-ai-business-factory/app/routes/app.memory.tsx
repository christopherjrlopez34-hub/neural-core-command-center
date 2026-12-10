import { NexusWorkspace } from "../components/NexusWorkspace";

export default function BusinessMemory() {
  return <s-page heading="Business Goals & Memory" backAction={{url:"/app",label:"Command Center"}}><NexusWorkspace view="memory" /></s-page>;
}
