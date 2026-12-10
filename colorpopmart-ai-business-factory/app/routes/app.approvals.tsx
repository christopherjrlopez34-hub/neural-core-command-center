export default function Approvals() {
  return <s-page heading="Approval Airlock" backAction={{url:"/app",label:"Command Center"}}>
    <s-banner tone="warning" heading="Owner approval required">This screen is a safe placeholder. No approval decisions are stored or executed until the persistent approval queue and audit log are connected.</s-banner>
    <s-empty-state heading="Approval queue not connected" description="Product publishing, ad spend, refunds and outbound customer messages will appear here after the approval service is implemented." />
  </s-page>;
}
