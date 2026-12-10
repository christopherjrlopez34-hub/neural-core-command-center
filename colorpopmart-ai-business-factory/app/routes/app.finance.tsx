import { NexusWorkspace } from "../components/NexusWorkspace";

export default function Finance() {
  return <s-page heading="Finance & Profit" backAction={{url:"/app",label:"Command Center"}}><NexusWorkspace view="finance" /></s-page>;
}
