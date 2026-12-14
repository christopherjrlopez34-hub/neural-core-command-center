const DEPARTMENTS = [
  ["Sales","↗","Product discovery, sales planning, and conversion improvement."],
  ["Deals","◇","Offer planning, partnerships, and deal tracking."],
  ["Marketing","✳","Campaign planning, content, and audience growth."],
  ["Customer Service","♡","Support workflows, response drafts, and issue tracking."],
  ["Operations","⌘","Store operations, fulfillment planning, and process control."],
  ["Back Office","▤","Administration, finance organization, and record keeping."],
  ["Intelligence","◎","Research, reporting, and business insights."],
  ["Product Studio","▣","Digital product concepts, planner production and specifications."],
  ["Content","✎","Editorial assets, planner copy and customer response drafts."],
  ["Creative","✧","Visual design, packaging and brand systems."],
  ["Finance","$","Verified costs, pricing and margin analysis."],
  ["Storefront","▤","Product listings, merchandising and SEO drafts."],
  ["Quality","✓","Quality assurance, rights and compliance checks."],
  ["Minion Manufacturing","⚙","Digital product factory, game apps, software tools, and production workflows."]
];
const STORAGE_KEY = "neural-core-colorpopmart-v1"; // Product preferences remain local; tasks and approvals sync to Supabase.
const OPERATING_STRATEGY = Object.freeze({
  productFocus: "BOTH_DIGITAL_AND_PHYSICAL",
  productChannels: ["Shopify digital downloads", "Print-on-demand", "Physical products"],
  autonomy: "LIMITED",
  autonomyPolicy: "Agents may research, plan, create, inspect, analyze, and prepare drafts. Owner approval is required before publishing, customer communications, purchases, ad spend, refunds, price changes, inventory changes, or external commitments.",
  objective: "FULL_AI_OPERATED_ECOMMERCE_BUSINESS",
  mission: "Build a complete, sustainable ecommerce operating system spanning product discovery, product creation, quality control, merchandising, marketing, customer experience, operations, and verified financial intelligence.",
  successMetrics: ["approved products ready to sell", "verified Shopify orders", "conversion rate when analytics are connected", "verified gross sales", "refunds and fees", "actual contribution margin when costs are known", "customer support quality"]
});
const SUPABASE_URL = "https://lydpyjdvvxdortbbfgky.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_YyeCKw1sxlqBwzofSTrG2A_m8dQAjp4";
const SHOP_DOMAIN = "colorpopmart2.myshopify.com";
let supabaseClient = null;
let currentSession = null;
let cloudTasks = [];
let cloudApprovals = [];
let cloudAgents = [];
let aiHealth = { ok: false, message: "Not checked" };
const FACTORY_AGENTS = [
["Product Research Minion","Research","Find product opportunities and competitor patterns."],
["Planner Content Minion","Content","Draft planner worksheets and instructions."],
["Product Design Minion","Design","Prepare layouts and product artwork."],
["Quality Assurance Minion","Quality","Check completeness, print layout, and file integrity."],
["Product Listing Minion","Listings","Prepare product copy, SEO, and channel metadata."],
["Marketing Minion","Marketing","Prepare launch campaigns and content calendars."],
["Sales Monitoring Minion","Sales","Monitor verified sales when connected."],
["Customer Support Minion","Support","Prepare customer-service drafts."],
["Finance Minion","Finance","Reconcile verified fees, refunds, and proceeds."],
["Executive Supervisor Minion","Executive","Coordinate work, supervise handoffs, and prepare owner reports."],
["Boss AI CEO","Executive","Translate owner goals into department missions, priorities, and controlled execution plans."],
["Trend Hunter","Research","Monitor emerging demand, product trends, customer language, and competitive movement."],
["SEO Specialist","Listings","Research search intent and prepare metadata, collection strategy, and listing improvements."]
];
const MINION_LABELS = {
  market_intelligence: "Product Research Minion",
  product_architect: "Product Strategy Minion",
  planner_studio: "Planner Content Minion",
  editorial_foundry: "Editorial Content Minion",
  design_director: "Product Design Minion",
  pricing_analyst: "Finance Minion",
  storefront_merchandiser: "Product Listing Minion",
  growth_strategist: "Marketing Minion",
  revenue_controller: "Sales Monitoring Minion",
  quality_risk_sentinel: "Quality Assurance Minion",
  customer_support: "Customer Support Minion",
  executive_supervisor: "Executive Supervisor Minion"
};
const TASK_DEPARTMENTS = DEPARTMENTS.filter(([name]) => name !== "Minion Manufacturing");
const FACTORY_PRODUCTS = [
{id:"MM-001",name:"AI Business Command Planner — 2027 Edition",sku:"MM-PLN-2027",description:"A 30-page business planning workbook for goals, operations, product development, marketing, sales, and monthly reviews.",price:19.99,discountPrice:null,status:"Draft",cost:null,kind:"Flagship planner",salesChannels:["Neural Core","Shopify","Payhip","Etsy"]},
{id:"MM-002",name:"Business Money Tracker",sku:"MM-MNY-001",description:"A future revenue, expense, payout, and cash review tracker.",price:9.99,discountPrice:null,status:"Planned",cost:null,kind:"Finance tracker",salesChannels:["Neural Core","Shopify","Payhip","Etsy"]},
{id:"MM-003",name:"Entrepreneur Operations Kit",sku:"MM-OPS-001",description:"A future operations and process-control template collection.",price:14.99,discountPrice:null,status:"Planned",cost:null,kind:"Operations toolkit",salesChannels:["Neural Core","Shopify","Payhip","Etsy"]},
{id:"MM-004",name:"Complete Planner Bundle",sku:"MM-BND-001",description:"A future bundle combining the planner, money tracker, and operations kit.",price:34.99,discountPrice:null,status:"Planned",cost:null,kind:"Bundle",salesChannels:["Neural Core","Shopify","Payhip","Etsy"]}
];
const ASSEMBLY_STAGES = ["Opportunity research","Product brief","Digital / physical production","Quality & rights inspection","Cost and margin review","Shopify listing preparation","Owner approval","Approved launch handoff","Marketing preparation","Sales & customer monitoring","Continuous improvement"];
let storageAvailable = true;
let state = loadState();
function createInitialState(){
  return {
    tasks: [],
    approvals: [],
    manufacturing: {
      running: false,
      agents: {},
      products: FACTORY_PRODUCTS.map(p => ({...p})),
      stage: "Research"
    }
  };
}
function loadState(){
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if(saved && Array.isArray(saved.tasks) && Array.isArray(saved.approvals)) {
      const previous = saved.manufacturing && typeof saved.manufacturing === "object" ? saved.manufacturing : {};
      const previousProducts = Array.isArray(previous.products) ? previous.products : [];
      const products = FACTORY_PRODUCTS.map(p => ({...p, ...(previousProducts.find(x => x && x.id === p.id) || {})}));
      return {
        ...createInitialState(),
        ...saved,
        manufacturing: {
          ...createInitialState().manufacturing,
          ...previous,
          agents: previous.agents && typeof previous.agents === "object" ? previous.agents : {},
          products,
          stage: typeof previous.stage === "string" ? previous.stage : "Research"
        }
      };
    }
  } catch(e) {
    console.warn("Saved workspace data could not be read; starting with a clean workspace.", e);
  }
  return createInitialState();
}
function saveState(){
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    storageAvailable = true;
  } catch(e) {
    storageAvailable = false;
    const notice = document.getElementById("storage-warning");
    if (notice) notice.hidden = false;
  }
}
function escapeHTML(value){
  return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function makeId(){ return Date.now().toString(36) + Math.random().toString(36).slice(2,7); }
const pageNames = {
  overview:"Command Center", departments:"Departments", tasks:"Task Queue",
  approvals:"Approval Queue", manufacturing:"Minion Manufacturing", ledger:"Revenue Ledger", settings:"System Settings"
};
function navigate(page){
  if(!pageNames[page] || !document.getElementById("page-"+page)) return;
  document.querySelectorAll(".page").forEach(el=>el.classList.remove("active"));
  document.querySelectorAll(".nav-item").forEach(el=>{
    const active = el.dataset.page === page;
    el.classList.toggle("active", active);
    if(active) el.setAttribute("aria-current","page");
    else el.removeAttribute("aria-current");
  });
  document.getElementById("page-"+page).classList.add("active");
  document.getElementById("page-title").textContent=pageNames[page];
  const sidebar = document.querySelector(".sidebar");
  if(sidebar) sidebar.classList.remove("open");
  const menuToggle = document.getElementById("menu-toggle");
  if(menuToggle) menuToggle.setAttribute("aria-expanded","false");
  render();
  window.scrollTo({top:0,behavior:"smooth"});
}
document.getElementById("navigation").addEventListener("click",e=>{
  const button=e.target.closest("[data-page]");
  if(button) navigate(button.dataset.page);
});
document.addEventListener("click",e=>{
  const go=e.target.closest("[data-go]");
  if(go) navigate(go.dataset.go);
});
document.addEventListener("click",e=>{const btn=e.target.closest("[data-open-department]");if(!btn)return;const department=btn.dataset.openDepartment;const select=document.getElementById("task-department");if(select)select.value=department;navigate("tasks");const heading=document.querySelector("#page-tasks .page-intro p");if(heading)heading.textContent="Create and track "+department+" work. Tasks are stored in this browser on this device.";});
function renderDepartments(){
  const html=DEPARTMENTS.map(([name,icon,desc])=>`
    <article class="department-card">
      <div class="dept-icon">${icon}</div><h3>${name}</h3>
      <p>${desc}</p><div class="dept-status">● PLANNING WORKSPACE</div><button class="dept-open-btn" type="button" data-open-department="${name}">Open workspace →</button>
    </article>`).join("");
  document.getElementById("overview-departments").innerHTML=html;
  document.getElementById("all-departments").innerHTML=html;
  document.getElementById("task-department").innerHTML=TASK_DEPARTMENTS.map(d=>`<option>${d[0]}</option>`).join("");
}
function cloudTaskStatus(task){
  const approval=cloudApprovals.find(a=>a.task_id===task.id);
  if(task.status==="AWAITING_APPROVAL" && approval?.decision==="APPROVED") return "Owner approved draft";
  if(task.status==="AWAITING_APPROVAL" && approval?.decision==="REJECTED") return "Owner rejected draft";
  return ({SIMULATED:"Open",PLANNING:"In progress",AWAITING_APPROVAL:"Needs approval",SUCCEEDED:"Completed",BLOCKED_REVIEW:"Needs approval",FAILED:"Failed"})[task.status] || task.status;
}
function renderTasks(){
  const filter=document.getElementById("task-filter").value;
  const localRows=state.tasks.map(t=>({...t,isCloud:false,viewStatus:t.status,createdAt:t.createdAt}));
  const remoteRows=cloudTasks.map(t=>({...t,isCloud:true,viewStatus:cloudTaskStatus(t),createdAt:t.created_at}));
  const allTasks=[...localRows,...remoteRows].sort((a,b)=>new Date(b.createdAt||0)-new Date(a.createdAt||0));
  const tasks=allTasks.filter(t=>filter==="All"||t.viewStatus===filter||t.status===filter);
  document.getElementById("task-list").innerHTML=tasks.length?tasks.map(t=>{
    const date=new Date(t.createdAt||t.created_at||Date.now()).toLocaleString();
    const result=t.quality_report?.result || t.quality_report || null;
    const resultText=result?JSON.stringify(result,null,2):"";
    const resultMarkup=resultText?'<details class="task-result"><summary>Open saved AI result</summary><pre>'+escapeHTML(resultText)+'</pre></details>':"";
    const notes=t.notes||"";
    const actions=t.isCloud?
      (t.status==="SIMULATED"?'<button class="small-btn primary-btn" data-cloud-run="'+escapeHTML(t.id)+'">▶ Run minion</button>':
       t.status==="AWAITING_APPROVAL"?'<span class="status-pill">Owner approval pending</span>':
       t.status==="PLANNING"?'<span class="status-pill">Minion running</span>':
       '<span class="status-pill">'+escapeHTML(t.viewStatus)+'</span>'):
      (t.status!=="Completed"?'<button class="small-btn" data-task-action="progress" data-id="'+t.id+'">'+(t.status==="Open"?"Start":"Reopen")+'</button><button class="small-btn" data-task-action="approval" data-id="'+t.id+'">Request approval</button><button class="small-btn" data-task-action="complete" data-id="'+t.id+'">Complete</button>':"")+
      '<button class="small-btn" data-task-action="delete" data-id="'+t.id+'">Delete</button>';
    return '<article class="task-item"><div class="task-main"><strong>'+escapeHTML(t.title)+'</strong><div class="task-meta">'+escapeHTML(t.department)+' · '+escapeHTML(t.priority||"NORMAL")+' priority · '+escapeHTML(date)+'</div>'+(notes?'<div class="task-meta">'+escapeHTML(notes)+'</div>':"")+'<div class="task-meta">Status: '+escapeHTML(t.viewStatus||t.status)+''+(t.isCloud&&t.agent_key?' · '+escapeHTML(MINION_LABELS[t.agent_key]||t.agent_key):"")+'</div>'+resultMarkup+'</div><div class="task-actions">'+actions+'</div></article>';
  }).join(""):'<div class="empty-state">No tasks in this view. Create a cloud task and assign a minion to begin.</div>';
  const open=allTasks.filter(t=>["Open","In progress"].includes(t.viewStatus)).length;
  const waiting=allTasks.filter(t=>t.viewStatus==="Needs approval").length;
  const complete=allTasks.filter(t=>["Completed","Owner approved draft"].includes(t.viewStatus)).length;
  document.getElementById("stat-open").textContent=open;
  document.getElementById("stat-approval").textContent=waiting;
  document.getElementById("stat-complete").textContent=complete;
  document.getElementById("task-count").textContent=open;
  document.getElementById("approval-count").textContent=waiting;
  const recent=allTasks.slice(0,4);
  document.getElementById("recent-tasks").innerHTML=recent.length?recent.map(t=>'<div class="recent-item"><strong>'+escapeHTML(t.title)+'</strong><div class="task-meta">'+escapeHTML(t.department)+' · '+escapeHTML(t.viewStatus||t.status)+'</div></div>').join(""):'<div class="empty-state">No tasks yet. Create your first task to get started.</div>';
}
function renderApprovals(){
  const localItems=state.approvals.map(a=>({...a,isCloud:false}));
  const remoteItems=cloudApprovals.map(a=>{
    const diff=a.proposed_diff||{};
    const task=a.nexus_tasks||{};
    const result=diff.payload?.result||diff.proposal||{};
    return {id:a.id,isCloud:true,title:diff.title||task.title||"AI draft review",department:diff.department||task.department||"AI",status:a.decision==="PENDING"?"Pending":a.decision==="APPROVED"?"Approved":"Rejected",createdAt:a.created_at,risk:a.risk_level,result,approvalReason:result.approval_reason};
  });
  const items=[...localItems,...remoteItems].sort((a,b)=>new Date(b.createdAt||0)-new Date(a.createdAt||0));
  document.getElementById("approval-list").innerHTML=items.length?items.map(a=>{
    const summary=a.result?.summary?'<div class="task-meta">'+escapeHTML(a.result.summary)+'</div>':"";
    const deliverable=a.result?.deliverable?'<details class="task-result"><summary>Review full AI draft</summary><pre>'+escapeHTML(a.result.deliverable)+'</pre></details>':"";
    const nextSteps=Array.isArray(a.result?.next_steps)&&a.result.next_steps.length?'<div class="task-meta">Next steps: '+escapeHTML(a.result.next_steps.join(" · "))+'</div>':"";
    const reason=a.approvalReason?'<div class="task-meta">Approval reason: '+escapeHTML(a.approvalReason)+'</div>':"";
    const date=new Date(a.createdAt||Date.now()).toLocaleString();
    const actions=a.isCloud?(a.status==="Pending"?'<button class="small-btn" data-cloud-approval-action="approve" data-id="'+a.id+'">Approve draft</button><button class="small-btn" data-cloud-approval-action="reject" data-id="'+a.id+'">Reject draft</button>':'<span class="status-pill">'+escapeHTML(a.status)+' · review only</span>'):(a.status==="Pending"?'<button class="small-btn" data-approval-action="approve" data-id="'+a.id+'">Record approval</button><button class="small-btn" data-approval-action="reject" data-id="'+a.id+'">Reject</button>':'<span class="status-pill">'+escapeHTML(a.status)+'</span>');
    return '<article class="approval-item"><div class="task-main"><strong>'+escapeHTML(a.title)+'</strong><div class="task-meta">'+escapeHTML(a.department)+' · Requested '+escapeHTML(date)+'</div><div class="task-meta">'+escapeHTML(a.status)+''+(a.risk?' · Risk '+escapeHTML(a.risk):"")+'</div>'+summary+deliverable+nextSteps+reason+'</div><div class="task-actions">'+actions+'</div></article>';
  }).join(""):'<div class="empty-state">No approval requests. Gated AI drafts will appear here for owner review.</div>';
}
function renderManufacturing(){
  if(!state.manufacturing || typeof state.manufacturing !== "object") {
    state.manufacturing = createInitialState().manufacturing;
  }
  const m = state.manufacturing;
  if(!Array.isArray(m.products)) m.products = FACTORY_PRODUCTS.map(p => ({...p}));
  if(!m.agents || typeof m.agents !== "object") m.agents = {};
  const running=!!m.running;
  document.getElementById("production-state").textContent=running?"Production queue active":"Production paused";
  document.getElementById("production-note").textContent=running?"Production tasks are being queued. Assign minions in Task Queue and run their server-side AI drafts there.":"The factory can create production plans. Minion runs are launched from cloud tasks; gated work waits for owner review.";
  document.getElementById("production-start").disabled=running;
  document.getElementById("production-pause").disabled=!running;
  const products=m.products||FACTORY_PRODUCTS;
  document.getElementById("factory-product-count").textContent=products.length;
  document.getElementById("factory-task-count").textContent=state.tasks.filter(t=>t.department==="Minion Manufacturing"&&t.status!=="Completed").length;
  document.getElementById("assembly-line").innerHTML=ASSEMBLY_STAGES.map((stage,i)=>`<div class="assembly-stage ${stage===m.stage?"stage-current":""}"><span>${String(i+1).padStart(2,"0")}</span><strong>${escapeHTML(stage)}</strong><small>${i===6?"Owner release required":i===5?"Human review gate":"Work stage"}</small></div>`).join("");
  document.getElementById("minion-fleet").innerHTML=FACTORY_AGENTS.map(([name,team,desc],i)=>{
    const a=m.agents[name]||{status:"Standby",priority:"Normal",progress:0,task:"Unassigned"};
    return `<article class="agent-card"><div class="agent-top"><span class="agent-avatar">M${String(i+1).padStart(2,"0")}</span><span class="tag amber">${escapeHTML(a.status)}</span></div><h3>${escapeHTML(name)}</h3><p class="muted">${escapeHTML(desc)}</p><div class="agent-meta"><span>Priority: ${escapeHTML(a.priority)}</span><span>Supervisor: ${escapeHTML(a.supervisor||"Executive Supervisor Minion")}</span></div><div class="progress-track"><i style="width:${Math.max(0,Math.min(100,Number(a.progress)||0))}%"></i></div><label>Completion %</label><input data-agent-progress="${escapeHTML(name)}" type="number" min="0" max="100" value="${Number(a.progress)||0}" aria-label="Completion percentage for ${escapeHTML(name)}"><label>Assignment</label><input data-agent-task="${escapeHTML(name)}" value="${escapeHTML(a.task||"Unassigned")}" aria-label="Assignment for ${escapeHTML(name)}"><label>Deadline</label><input data-agent-deadline="${escapeHTML(name)}" type="date" value="${escapeHTML(a.deadline||"")}" aria-label="Deadline for ${escapeHTML(name)}"><div class="agent-meta"><span>Last work log: ${escapeHTML((a.history||[]).slice(-1)[0]||"No work history recorded")}</span></div><div class="agent-actions"><select data-agent-status="${escapeHTML(name)}" aria-label="Status for ${escapeHTML(name)}"><option ${a.status==="Standby"?"selected":""}>Standby</option><option ${a.status==="Queued"?"selected":""}>Queued</option><option ${a.status==="In progress"?"selected":""}>In progress</option><option ${a.status==="Blocked"?"selected":""}>Blocked</option><option ${a.status==="Complete"?"selected":""}>Complete</option></select><select data-agent-priority="${escapeHTML(name)}" aria-label="Priority for ${escapeHTML(name)}"><option ${a.priority==="Low"?"selected":""}>Low</option><option ${a.priority==="Normal"?"selected":""}>Normal</option><option ${a.priority==="High"?"selected":""}>High</option><option ${a.priority==="Urgent"?"selected":""}>Urgent</option></select></div></article>`;
  }).join("");
  document.getElementById("factory-products").innerHTML=products.map(p=>`<article class="product-card"><div class="product-card-top"><span class="tag">${escapeHTML(p.id)}</span><span class="tag amber">${escapeHTML(p.status)}</span></div><h3>${escapeHTML(p.name)}</h3><p class="muted">${escapeHTML(p.kind||"Digital product")} · SKU ${escapeHTML(p.sku)}</p><p class="product-description">${escapeHTML(p.description||"Description not entered.")}</p><div class="product-price">Retail $<input data-product-price="${escapeHTML(p.id)}" type="number" min="0" step="0.01" value="${Number(p.price).toFixed(2)}" aria-label="Retail price for ${escapeHTML(p.name)}"></div><div class="product-edit-row"><label>Unit cost $<input data-product-cost="${escapeHTML(p.id)}" type="number" min="0" step="0.01" value="${p.cost==null?"":Number(p.cost).toFixed(2)}" aria-label="Unit cost for ${escapeHTML(p.name)}"></label><label>Discount price $<input data-product-discount="${escapeHTML(p.id)}" type="number" min="0" step="0.01" value="${p.discountPrice==null?"":Number(p.discountPrice).toFixed(2)}" aria-label="Discount price for ${escapeHTML(p.name)}"></label></div><div class="product-cost">${p.cost==null?"Unit cost not entered; profit unavailable":"Estimated unit margin: $"+(Number(p.price)-Number(p.cost)).toFixed(2)+" before channel/payment fees"}</div><div class="product-cost">Channels (connection status shown separately): ${escapeHTML((p.salesChannels||[]).join(" · "))}</div><button class="small-btn" data-product-review="${escapeHTML(p.id)}">Request owner review</button></article>`).join("");
}
function render(){
  renderTasks();
  renderApprovals();
  renderManufacturing();
}
document.getElementById("task-form").addEventListener("submit",async e=>{
  e.preventDefault();
  if(!supabaseClient||!currentSession){showCloudMessage("Sign in with the owner account before creating cloud tasks.");return;}
  const title=document.getElementById("task-title").value.trim();
  const agentKey=document.getElementById("task-agent").value;
  const agent=cloudAgents.find(a=>a.agent_key===agentKey);
  if(!title||!agent){showCloudMessage("Choose a task title and an active minion.");return;}
  const duplicate=cloudTasks.some(t=>t.title.trim().toLowerCase()===title.toLowerCase()&&t.agent_key===agentKey&&!["SUCCEEDED","BLOCKED_REVIEW","FAILED"].includes(t.status));
  if(duplicate){showCloudMessage("An active task with this title is already assigned to that minion.");return;}
  const priorityMap={Low:"LOW",Normal:"NORMAL",High:"HIGH",Urgent:"CRITICAL"};
  const dueValue=document.getElementById("task-deadline").value;
  const idempotencyKey="dashboard-manual:"+currentSession.user.id+":"+(crypto.randomUUID?crypto.randomUUID():makeId());
  const notes=document.getElementById("task-notes").value.trim();
  const payload={title:title,source:"neural_core_command_center",minion_name:MINION_LABELS[agentKey]||agent.agent_name,context:{store:"ColorPopMart",platform:"Shopify",department:agent.department,notes,operating_strategy:OPERATING_STRATEGY}};
  const {data,error}=await supabaseClient.rpc("nexus_create_operational_task",{
    p_department:agent.department,p_action_type:"MINION_WORK_DRAFT",p_title:title,p_notes:notes,
    p_priority:priorityMap[document.getElementById("task-priority").value]||"NORMAL",
    p_agent_key:agentKey,p_mission_id:null,p_trigger_source:"dashboard_manual",
    p_due_at:dueValue?new Date(dueValue+"T23:59:59").toISOString():null,
    p_estimated_revenue_impact:null,p_payload:payload,p_idempotency_key:idempotencyKey
  });
  if(error){showCloudMessage("Could not save task: "+error.message);return;}
  e.target.reset();
  await refreshCloudState();
  showCloudMessage("Cloud task saved. Press Run minion to generate its structured AI deliverable. No external action will be taken.");
  document.getElementById("task-title").focus();
});
document.getElementById("task-filter").addEventListener("change",renderTasks);
document.getElementById("task-filter").addEventListener("change",renderTasks);
document.getElementById("task-list").addEventListener("click",e=>{
  const cloudRun=e.target.closest("[data-cloud-run]");
  if(cloudRun){runMinion(cloudRun.dataset.cloudRun);return;}
  const btn=e.target.closest("[data-task-action]");
  if(!btn)return;
  const task=state.tasks.find(t=>t.id===btn.dataset.id);
  if(!task)return;
  if(btn.dataset.taskAction==="progress")task.status=task.status==="Open"?"In progress":"Open";
  if(btn.dataset.taskAction==="complete")task.status="Completed";
  if(btn.dataset.taskAction==="delete"){if(!confirm("Delete this local task from this device?"))return;state.tasks=state.tasks.filter(t=>t.id!==task.id);}
  if(btn.dataset.taskAction==="approval"){
    const existing=state.approvals.some(a=>a.taskId===task.id&&a.status==="Pending");
    if(existing){alert("This task already has a pending local approval request.");return;}
    state.approvals.push({id:makeId(),taskId:task.id,title:task.title,department:task.department,status:"Pending",createdAt:new Date().toISOString()});
    task.status="Needs approval";
  }
  saveState();render();
});
document.getElementById("approval-list").addEventListener("click",async e=>{
  const cloudBtn=e.target.closest("[data-cloud-approval-action]");
  if(cloudBtn){
    if(!supabaseClient){showCloudMessage("Owner sign-in is required to review this draft.");return;}
    const decision=cloudBtn.dataset.cloudApprovalAction==="approve"?"APPROVED":"REJECTED";
    const {error}=await supabaseClient.rpc("nexus_decide_approval",{p_approval_id:cloudBtn.dataset.id,p_decision:decision,p_reviewer_note:"Reviewed in ColorPopMart Command Center. No external action authorized."});
    if(error){showCloudMessage("Approval decision failed: "+error.message);return;}
    await refreshCloudState();
    showCloudMessage(decision==="APPROVED"?"AI draft approved for review. This records your decision only; it does not publish or execute a Shopify change.":"AI draft rejected. No external action was performed.");
    return;
  }
  const btn=e.target.closest("[data-approval-action]");
  if(!btn)return;
  const approval=state.approvals.find(a=>a.id===btn.dataset.id);
  if(!approval||approval.status!=="Pending")return;
  approval.status=btn.dataset.approvalAction==="approve"?"Approved locally":"Rejected";
  approval.decisionAt=new Date().toISOString();
  const task=state.tasks.find(t=>t.id===approval.taskId);
  if(task)task.status="Open";
  if(approval.productId){const product=state.manufacturing.products.find(p=>p.id===approval.productId);if(product)product.status=approval.status==="Approved locally"?"Approved draft — not published":"Review rejected";}
  saveState();render();
});
document.getElementById("export-data").addEventListener("click",()=>{
  const blob=new Blob([JSON.stringify({schemaVersion:1,app:"Neural Core — ColorPopMart Command Center",exportedAt:new Date().toISOString(),storage:"local-device-only",...state},null,2)],{type:"application/json"});
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a");a.href=url;a.download="neural-core-backup.json";a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
});
document.getElementById("clear-data").addEventListener("click",()=>{
  if(!confirm("This permanently clears locally saved tasks and approval records from this browser. Continue?")) return;
  state = createInitialState();
  saveState();
  render();
  navigate("overview");
});
document.getElementById("page-manufacturing").addEventListener("click",e=>{
  const btn=e.target.closest("[data-workcell]");if(!btn)return;
  const cell=btn.dataset.workcell;
  navigate("tasks");
  document.getElementById("task-department").value="Minion Manufacturing";
  document.getElementById("task-title").value="Build product: "+cell;
  document.getElementById("task-notes").value="Factory workcell: "+cell+". Define buyer, requirements, deliverables, quality checks, and owner approval before release.";
  document.getElementById("task-title").focus();
});
document.getElementById("production-start").addEventListener("click",()=>{
  state.manufacturing.running=true;
  if(!state.tasks.some(t=>t.title==="Begin flagship planner production plan"&&t.status!=="Completed"))state.tasks.push({id:makeId(),title:"Begin flagship planner production plan",department:"Minion Manufacturing",priority:"High",notes:"Stage the planner workflow. Owner review required before publication.",status:"Open",createdAt:new Date().toISOString()});
  state.manufacturing.stage="Research";saveState();render();
});
document.getElementById("production-pause").addEventListener("click",()=>{state.manufacturing.running=false;saveState();render();});
document.getElementById("minion-fleet").addEventListener("change",e=>{
  const field=e.target.closest("[data-agent-task],[data-agent-status],[data-agent-priority],[data-agent-progress],[data-agent-deadline]");if(!field)return;
  const name=field.dataset.agentTask||field.dataset.agentStatus||field.dataset.agentPriority||field.dataset.agentProgress||field.dataset.agentDeadline;
  const a=state.manufacturing.agents[name]||(state.manufacturing.agents[name]={status:"Standby",priority:"Normal",progress:0,task:"Unassigned",deadline:"",supervisor:"Executive Supervisor Minion",history:[]});
  if(field.dataset.agentTask)a.task=field.value;
  if(field.dataset.agentStatus)a.status=field.value;
  if(field.dataset.agentPriority)a.priority=field.value;
  if(field.dataset.agentProgress)a.progress=Math.max(0,Math.min(100,Number(field.value)||0));
  if(field.dataset.agentDeadline)a.deadline=field.value;
  a.history=a.history||[];a.history.push(new Date().toLocaleString()+" — updated "+(field.dataset.agentTask?"assignment":field.dataset.agentStatus?"status":field.dataset.agentPriority?"priority":field.dataset.agentProgress?"progress":"deadline"));
  saveState();renderManufacturing();
});
document.getElementById("factory-products").addEventListener("change",e=>{
  const field=e.target.closest("[data-product-price],[data-product-cost],[data-product-discount]");if(!field)return;
  const id=field.dataset.productPrice||field.dataset.productCost||field.dataset.productDiscount;
  const p=state.manufacturing.products.find(x=>x.id===id);if(!p)return;
  const value=field.value===""?null:Number(field.value);
  if(value!==null&&(!Number.isFinite(value)||value<0)){alert("Enter a valid non-negative amount.");renderManufacturing();return;}
  if(field.dataset.productPrice)p.price=Math.round(value*100)/100;
  if(field.dataset.productCost)p.cost=value===null?null:Math.round(value*100)/100;
  if(field.dataset.productDiscount)p.discountPrice=value===null?null:Math.round(value*100)/100;
  saveState();renderManufacturing();
});
document.getElementById("factory-products").addEventListener("click",e=>{
  const btn=e.target.closest("[data-product-review]");if(!btn)return;
  const p=state.manufacturing.products.find(x=>x.id===btn.dataset.productReview);if(!p)return;
  if(state.approvals.some(a=>a.productId===p.id&&a.status==="Pending")){alert("This product already has a pending owner review.");return;}
  state.approvals.push({id:makeId(),productId:p.id,title:"Product review: "+p.name,department:"Minion Manufacturing",status:"Pending",createdAt:new Date().toISOString()});
  p.status="Awaiting owner review";saveState();render();alert("Review request added. No listing was published.");
});
document.getElementById("menu-toggle").addEventListener("click",()=>{
  const sidebar = document.querySelector(".sidebar");
  const isOpen = sidebar.classList.toggle("open");
  document.getElementById("menu-toggle").setAttribute("aria-expanded",String(isOpen));
});
document.addEventListener("click",e=>{
  if(window.matchMedia("(max-width: 720px)").matches && !e.target.closest(".sidebar") && !e.target.closest("#menu-toggle")){
    document.querySelector(".sidebar").classList.remove("open");
    document.getElementById("menu-toggle").setAttribute("aria-expanded","false");
  }
});
async function refreshSlackConnectionStatus(){
  const status = document.getElementById("slack-setting-status");
  const detail = document.getElementById("slack-setting-detail");
  if(!status || !detail) return;
  try {
    const response = await fetch("/api/slack/status", {headers:{"Accept":"application/json"}});
    if(!response.ok) throw new Error("status_unavailable");
    const result = await response.json();
    if(result.configured){
      status.textContent = "CONFIG PRESENT";
      status.className = "tag green";
      detail.textContent = "Server-side Vercel Connect settings are present. Owner sign-in and a live test are still required before alerts are considered verified.";
    } else {
      status.textContent = "SETUP REQUIRED";
      status.className = "tag amber";
      detail.textContent = "Create and authorize the Slack connector in Vercel Connect, attach it to this project, and configure the destination channel and owner authentication.";
    }
  } catch {
    status.textContent = "NOT VERIFIED";
    status.className = "tag amber";
    detail.textContent = "The Slack status endpoint is not reachable on this deployment yet. No Slack notifications are being sent.";
  }
}
renderDepartments();
render();
refreshSlackConnectionStatus();
function showCloudMessage(message){
  const node=document.getElementById("cloud-message");
  if(node)node.textContent=message||"";
}
function showAuthGate(message){
  const gate=document.getElementById("auth-gate");
  const shell=document.getElementById("app-shell");
  if(gate)gate.hidden=false;
  if(shell)shell.hidden=true;
  const status=document.getElementById("auth-status");
  if(status&&message)status.textContent=message;
}
function updateConnectionStatus(){
  const dbStatus=document.getElementById("cloud-db-status");
  const dbDetail=document.getElementById("cloud-db-detail");
  const aiStatus=document.getElementById("ai-provider-status");
  const aiDetail=document.getElementById("ai-provider-detail");
  if(dbStatus)dbStatus.textContent=currentSession?"CONNECTED":"NOT CONNECTED";
  if(dbDetail)dbDetail.textContent=currentSession?"Owner session active. Tasks, agent roster and approvals sync with Supabase.":"Waiting for owner sign-in.";
  if(aiStatus)aiStatus.textContent=aiHealth?.ok?(aiHealth.model_access_verified?"MODEL VERIFIED":"ENDPOINT READY"):"NEEDS SETUP";
  if(aiDetail)aiDetail.textContent=aiHealth?.message||(aiHealth?.error||"Gemini endpoint health check has not passed.");
}
function populateAgentSelect(){
  const select=document.getElementById("task-agent");
  if(!select)return;
  const previous=select.value;
  const activeMinionKeys=new Set(["market_intelligence","planner_studio","design_director","quality_risk_sentinel","storefront_merchandiser","growth_strategist","revenue_controller","customer_support","pricing_analyst","executive_supervisor"]);
  const visibleAgents=cloudAgents.filter(agent=>activeMinionKeys.has(agent.agent_key));
  select.innerHTML='<option value="">Choose an active minion…</option>'+visibleAgents.map(agent=>{
    const label=MINION_LABELS[agent.agent_key]||agent.agent_name;
    return '<option value="'+escapeHTML(agent.agent_key)+'">'+escapeHTML(label)+' — '+escapeHTML(agent.department)+'</option>';
  }).join("");
  if(previous&&cloudAgents.some(a=>a.agent_key===previous))select.value=previous;
}
async function checkAiHealth(){
  const {data:{session}}=await supabaseClient.auth.getSession();
  if(!session)throw new Error("Owner sign-in required.");
  const response=await fetch(SUPABASE_URL+"/functions/v1/nexus-run-simulated-task",{
    method:"GET",
    headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:"Bearer "+session.access_token}
  });
  const data=await response.json().catch(()=>({error:"AI health endpoint returned an unreadable response."}));
  aiHealth={...data,ok:response.ok,error:response.ok?null:data.error||("HTTP "+response.status)};
  updateConnectionStatus();
  return {response,data};
}
async function refreshCloudState(){
  if(!supabaseClient||!currentSession)return;
  const [tasksResult,approvalsResult,agentsResult]=await Promise.all([
    supabaseClient.from("nexus_tasks").select("*").eq("shop_domain",SHOP_DOMAIN).order("created_at",{ascending:false}).limit(100),
    supabaseClient.from("nexus_approvals").select("*, nexus_tasks!inner(title,department,action_type,owner_user_id)").eq("shop_domain",SHOP_DOMAIN).order("created_at",{ascending:false}).limit(100),
    supabaseClient.from("nexus_division_agents").select("agent_key,agent_name,role_title,department,mission,is_active,sort_order").eq("is_active",true).order("sort_order")
  ]);
  const error=tasksResult.error||approvalsResult.error||agentsResult.error;
  if(error)throw error;
  cloudTasks=tasksResult.data||[];
  cloudApprovals=approvalsResult.data||[];
  cloudAgents=agentsResult.data||[];
  populateAgentSelect();
  updateConnectionStatus();
  render();
}
async function runMinion(taskId){
  if(!supabaseClient||!currentSession){showCloudMessage("Sign in with the owner account before running minions.");return;}
  const buttons=[...document.querySelectorAll("[data-cloud-run]")].filter(button=>button.dataset.cloudRun===taskId);
  buttons.forEach(button=>{button.disabled=true;button.textContent="Running…";});
  showCloudMessage("Sending the task to its server-side minion persona…");
  try{
    const {data,error}=await supabaseClient.functions.invoke("nexus-run-simulated-task",{body:{task_id:taskId}});
    if(error){
      let detail=error.message||"Minion run failed.";
      if(error.context&&typeof error.context.json==="function"){const body=await error.context.json().catch(()=>null);if(body?.error)detail=body.error;}
      throw new Error(detail);
    }
    aiHealth={...aiHealth,ok:true,model_access_verified:true,message:"Gemini returned a structured result using "+(data?.model||"the configured model")+". The endpoint and model are verified."};
    updateConnectionStatus();
    await refreshCloudState();
    showCloudMessage(data?.status==="AWAITING_APPROVAL"?"Structured AI result saved and routed to the Owner Approval Airlock. No Shopify action was executed.":data?.message||"Structured AI result saved to the task.");
  }catch(error){
    showCloudMessage("Minion run failed: "+(error.message||String(error)));
    await refreshCloudState().catch(()=>{});
  }finally{
    buttons.forEach(button=>{button.disabled=false;button.textContent="▶ Run minion";});
  }
}
async function activateOwnerSession(session){
  currentSession=session;
  try{
    const health=await checkAiHealth();
    if(health.response.status===401||health.response.status===403){
      await supabaseClient.auth.signOut();
      currentSession=null;
      showAuthGate(health.data.error||"This account is not authorized for the ColorPopMart owner workspace.");
      return;
    }
    await refreshCloudState();
    document.getElementById("auth-gate").hidden=true;
    document.getElementById("app-shell").hidden=false;
    if(!aiHealth.ok)showCloudMessage("Supabase is connected, but the Gemini endpoint is not ready: "+(aiHealth.error||"Check server secrets."));
  }catch(error){
    showAuthGate("Could not load the owner workspace: "+(error.message||String(error)));
  }
}
async function initializeCloudBackend(){
  if(!window.supabase||!window.supabase.createClient){showAuthGate("Supabase client failed to load. Refresh the page and try again.");return;}
  supabaseClient=window.supabase.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:true,autoRefreshToken:true}});
  const form=document.getElementById("auth-form");
  form.addEventListener("submit",async event=>{
    event.preventDefault();
    const status=document.getElementById("auth-status");
    const submit=document.getElementById("auth-submit");
    submit.disabled=true;status.textContent="Signing in…";
    const {data,error}=await supabaseClient.auth.signInWithPassword({email:document.getElementById("auth-email").value.trim(),password:document.getElementById("auth-password").value});
    submit.disabled=false;
    if(error){status.textContent=error.message;return;}
    await activateOwnerSession(data.session);
  });
  document.getElementById("sign-out").addEventListener("click",async()=>{await supabaseClient.auth.signOut();currentSession=null;cloudTasks=[];cloudApprovals=[];cloudAgents=[];showAuthGate("You have signed out of the owner workspace.");});
  document.getElementById("task-agent").addEventListener("change",event=>{
    const agent=cloudAgents.find(item=>item.agent_key===event.target.value);
    if(agent)document.getElementById("task-department").value=agent.department;
  });
  const {data:{session}}=await supabaseClient.auth.getSession();
  if(session)await activateOwnerSession(session);else showAuthGate();
  supabaseClient.auth.onAuthStateChange((event,nextSession)=>{
    if(event==="SIGNED_OUT"){currentSession=null;cloudTasks=[];cloudApprovals=[];cloudAgents=[];showAuthGate();}
  });
}
document.getElementById("menu-toggle").addEventListener("click",()=>document.querySelector(".sidebar").classList.toggle("open"));
renderDepartments();
render();
initializeCloudBackend();
if(!storageAvailable){
  const notice=document.getElementById("storage-warning");
  if(notice) notice.hidden=false;
}
if("serviceWorker" in navigator && location.protocol.startsWith("http")){
  window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
}
