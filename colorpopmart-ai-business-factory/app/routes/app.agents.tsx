const agents = [
  ["Boss AI CEO","Coordinates departments and delegates owner-approved work"],
  ["Product Scout","Finds product and niche opportunities"],
  ["Trend Hunter","Tracks market and competitor signals"],
  ["Product Architect","Defines product specifications"],
  ["Product Designer","Creates visual product concepts"],
  ["Content Creator","Prepares product content and instructions"],
  ["Quality Inspector","Checks deliverables before review"],
  ["Listing Specialist","Prepares Shopify listing drafts"],
  ["SEO Specialist","Prepares search metadata"],
  ["Marketing Director","Plans campaigns and launch calendars"],
  ["Sales Analyst","Analyzes Shopify order performance"],
  ["Finance Controller","Reconciles costs and verified profit"],
];

export default function AgentFleet() {
  return <s-page heading="Agent Fleet" backAction={{url:"/app",label:"Command Center"}}>
    <s-banner tone="info" heading="Agent definitions are staged">These are configured roles, not active autonomous workers yet. Worker execution, persisted assignments, and audit history must be connected before agents can run.</s-banner>
    <s-grid gridTemplateColumns="repeat(auto-fit, minmax(240px, 1fr))" gap="base">
      {agents.map(([name, mission], index) => <s-grid-item key={name}><s-box padding="base" borderRadius="large" border><s-text color="subdued">AGENT {String(index+1).padStart(2,"0")}</s-text><s-heading>{name}</s-heading><s-paragraph>{mission}</s-paragraph><s-badge tone="warning">Awaiting worker activation</s-badge></s-box></s-grid-item>)}
    </s-grid>
  </s-page>;
}
