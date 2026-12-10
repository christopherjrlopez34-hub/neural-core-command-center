export default function Finance() {
  return <s-page heading="Finance & Profit" backAction={{url:"/app",label:"Command Center"}}>
    <s-banner tone="warning" heading="Profit is not yet verified">The dashboard currently reads Shopify order counts and recent order totals only. It does not yet include payment settlement, processor fees, advertising costs, product costs, taxes or all expenses.</s-banner>
    <s-empty-state heading="Finance reconciliation not connected" description="No profit figure is shown until verified revenue, refunds, fees, expenses and cost-of-goods data can be reconciled." />
  </s-page>;
}
