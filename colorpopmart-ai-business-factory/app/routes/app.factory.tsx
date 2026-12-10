import { NexusWorkspace } from "../components/NexusWorkspace";

export default function Factory() {
  return <s-page heading="AI Factory" backAction={{url:"/app",label:"Command Center"}}><NexusWorkspace view="workflows" /></s-page>;
}
