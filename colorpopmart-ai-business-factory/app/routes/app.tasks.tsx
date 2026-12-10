export default function Tasks() {
  return <s-page heading="Task Queue" backAction={{url:"/app",label:"Command Center"}}>
    <s-banner tone="info" heading="Worker service not connected">Tasks are not being silently simulated. Connect the durable queue and specialist worker to enable Open, Needs Approval, Completed, Failed and Overdue states.</s-banner>
    <s-empty-state heading="No persisted tasks" description="When the queue backend is deployed, agent assignments, priorities, deadlines, progress and work history will be shown here." />
  </s-page>;
}
