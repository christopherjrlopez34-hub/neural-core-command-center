const machines = [
  ["Product Discovery","Research trends, demand hypotheses, keywords and competition."],
  ["Product Manufacturing","Create digital product files, templates, artwork and physical product specifications."],
  ["Quality Control","Review spelling, file integrity, dimensions, completeness and customer usability."],
  ["Product Listing","Prepare titles, descriptions, images, SEO, variants and collections."],
  ["Marketing","Prepare campaigns, creative briefs, social posts and launch calendars."],
  ["Sales Growth","Review conversion signals, abandoned carts and product performance."],
  ["Finance","Reconcile Shopify order totals, refunds, fees, expenses and product costs."],
  ["Customer Experience","Classify support requests and prepare owner-reviewed replies."],
];

export default function Factory() {
  return <s-page heading="AI Factory" backAction={{url:"/app",label:"Command Center"}}>
    <s-banner tone="info" heading="Production line blueprint">Machines are laid out for the Product-to-Profit pipeline. No background production is claimed until the queue, worker, and asset storage are deployed.</s-banner>
    <s-grid gridTemplateColumns="repeat(auto-fit, minmax(250px, 1fr))" gap="base">
      {machines.map(([name, detail], index) => <s-grid-item key={name}><s-box padding="base" borderRadius="large" border><s-text color="subdued">MACHINE {String(index+1).padStart(2,"0")}</s-text><s-heading>{name}</s-heading><s-paragraph>{detail}</s-paragraph><s-badge tone="warning">Not activated</s-badge></s-box></s-grid-item>)}
    </s-grid>
  </s-page>;
}
