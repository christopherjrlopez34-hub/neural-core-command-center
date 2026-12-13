const DEPARTMENTS = [
  ["Sales","↗","Product discovery, sales planning, and conversion improvement."],
  ["Deals","◇","Offer planning, partnerships, and deal tracking."],
  ["Marketing","✳","Campaign planning, content, and audience growth."],
  ["Customer Service","♡","Support workflows, response drafts, and issue tracking."],
  ["Operations","⌘","Store operations, fulfillment planning, and process control."],
  ["Back Office","▤","Administration, finance organization, and record keeping."],
  ["Intelligence","◎","Research, reporting, and business insights."],
  ["Minion Manufacturing","⚙","Digital product factory, game apps, software tools, and production workflows."]
];
const STORAGE_KEY = "neural-core-colorpopmart-v1"; // Local-only storage; not a cloud database.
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
["Executive Supervisor Minion","Executive","Coordinate work and prepare owner reports."]
];
const FACTORY_PRODUCTS = [
{id:"MM-001",name:"AI Business Command Planner — 2027 Edition",sku:"MM-PLN-2027",description:"A 30-page business planning workbook for goals, operations, product development, marketing, sales, and monthly reviews.",price:19.99,discountPrice:null,status:"Draft",cost:null,kind:"Flagship planner",salesChannels:["Neural Core","Shopify","Payhip","Etsy"]},
{id:"MM-002",name:"Business Money Tracker",sku:"MM-MNY-001",description:"A future revenue, expense, payout, and cash review tracker.",price:9.99,discountPrice:null,status:"Planned",cost:null,kind:"Finance tracker",salesChannels:["Neural Core","Shopify","Payhip","Etsy"]},
{id:"MM-003",name:"Entrepreneur Operations Kit",sku:"MM-OPS-001",description:"A future operations and process-control template collection.",price:14.99,discountPrice:null,status:"Planned",cost:null,kind:"Operations toolkit",salesChannels:["Neural Core","Shopify","Payhip","Etsy"]},
{id:"MM-004",name:"Complete Planner Bundle",sku:"MM-BND-001",description:"A future bundle combining the planner, money tracker, and operations kit.",price:34.99,discountPrice:null,status:"Planned",cost:null,kind:"Bundle",salesChannels:["Neural Core","Shopify","Payhip","Etsy"]}
];
const ASSEMBLY_STAGES = ["Research","Content","Design","Quality assurance","Listing preparation","Owner approval","Publish (locked)"];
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
  document.getElementById("task-department").innerHTML=DEPARTMENTS.map(d=>`<option>${d[0]}</option>`).join("");
}
function renderTasks(){
  const filter=document.getElementById("task-filter").value;
  const tasks=state.tasks.filter(t=>filter==="All"||t.status===filter).slice().reverse();
  document.getElementById("task-list").innerHTML=tasks.length ? tasks.map(t=>`
    <article class="task-item">
      <div class="task-main">
        <strong>${escapeHTML(t.title)}</strong>
        <div class="task-meta">${escapeHTML(t.department)} · ${escapeHTML(t.priority)} priority · ${new Date(t.createdAt).toLocaleString()}</div>
        ${t.notes?`<div class="task-meta">${escapeHTML(t.notes)}</div>`:""}
        <div class="task-meta">Status: ${escapeHTML(t.status)}</div>
      </div>
      <div class="task-actions">
        ${t.status!=="Completed"?`<button class="small-btn" data-task-action="progress" data-id="${t.id}">${t.status==="Open"?"Start":"Reopen"}</button><button class="small-btn" data-task-action="approval" data-id="${t.id}">Request approval</button><button class="small-btn" data-task-action="complete" data-id="${t.id}">Complete</button>`:""}
        <button class="small-btn" data-task-action="delete" data-id="${t.id}">Delete</button>
      </div>
    </article>`).join("") : `<div class="empty-state">No tasks in this view. Add a task above to begin.</div>`;
  const open=state.tasks.filter(t=>t.status==="Open"||t.status==="In progress").length;
  const waiting=state.approvals.filter(a=>a.status==="Pending").length;
  document.getElementById("stat-open").textContent=open;
  document.getElementById("stat-approval").textContent=waiting;
  document.getElementById("stat-complete").textContent=state.tasks.filter(t=>t.status==="Completed").length;
  document.getElementById("task-count").textContent=open;
  document.getElementById("approval-count").textContent=waiting;
  const recent=state.tasks.slice(-4).reverse();
  document.getElementById("recent-tasks").innerHTML=recent.length?recent.map(t=>`<div class="recent-item"><strong>${escapeHTML(t.title)}</strong><div class="task-meta">${escapeHTML(t.department)} · ${escapeHTML(t.status)}</div></div>`).join(""):`<div class="empty-state">No tasks yet. Create your first task to get started.</div>`;
}
function renderApprovals(){
  const items=state.approvals.slice().reverse();
  document.getElementById("approval-list").innerHTML=items.length?items.map(a=>`
    <article class="approval-item">
      <div class="task-main"><strong>${escapeHTML(a.title)}</strong><div class="task-meta">${escapeHTML(a.department)} · Requested ${new Date(a.createdAt).toLocaleString()}</div><div class="task-meta">${escapeHTML(a.status)}${a.decisionAt?" · "+new Date(a.decisionAt).toLocaleString():""}</div></div>
      <div class="task-actions">${a.status==="Pending"?`<button class="small-btn" data-approval-action="approve" data-id="${a.id}">Record approval</button><button class="small-btn" data-approval-action="reject" data-id="${a.id}">Reject</button>`:"<span class='status-pill'>"+escapeHTML(a.status)+"</span>"}</div>
    </article>`).join(""):`<div class="empty-state">No approval requests. When a task needs owner review, it will appear here.</div>`;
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
  document.getElementById("production-note").textContent=running?"Local production tasks may be queued. No autonomous AI execution is connected.":"The factory is configured for planning. Starting production queues local work only; it does not run autonomous AI jobs.";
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
document.getElementById("task-form").addEventListener("submit",e=>{
  e.preventDefault();
  const title=document.getElementById("task-title").value.trim();
  if(!title) return;
  const department=document.getElementById("task-department").value;
  const duplicate=state.tasks.some(t=>t.title.trim().toLowerCase()===title.toLowerCase() && t.department===department && t.status!=="Completed");
  if(duplicate){ alert("An active task with this title already exists in that department."); return; }
  state.tasks.push({
    id:makeId(), title,
    department,
    priority:document.getElementById("task-priority").value,
    notes:document.getElementById("task-notes").value.trim(),
    status:"Open", createdAt:new Date().toISOString()
  });
  saveState();
  e.target.reset();
  render();
  document.getElementById("task-title").focus();
});
document.getElementById("task-filter").addEventListener("change",renderTasks);
document.getElementById("task-list").addEventListener("click",e=>{
  const btn=e.target.closest("[data-task-action]");
  if(!btn) return;
  const task=state.tasks.find(t=>t.id===btn.dataset.id);
  if(!task) return;
  if(btn.dataset.taskAction==="progress") task.status=task.status==="Open"?"In progress":"Open";
  if(btn.dataset.taskAction==="complete") task.status="Completed";
  if(btn.dataset.taskAction==="delete"){
    if(!confirm("Delete this task from this device?")) return;
    state.tasks=state.tasks.filter(t=>t.id!==task.id);
  }
  if(btn.dataset.taskAction==="approval"){
    const existing=state.approvals.some(a=>a.taskId===task.id&&a.status==="Pending");
    if(existing){alert("This task already has a pending approval request.");return;}
    state.approvals.push({id:makeId(),taskId:task.id,title:task.title,department:task.department,status:"Pending",createdAt:new Date().toISOString()});
    task.status="Needs approval";
  }
  saveState();render();
});
document.getElementById("approval-list").addEventListener("click",e=>{
  const btn=e.target.closest("[data-approval-action]");
  if(!btn) return;
  const approval=state.approvals.find(a=>a.id===btn.dataset.id);
  if(!approval||approval.status!=="Pending") return;
  approval.status=btn.dataset.approvalAction==="approve"?"Approved locally":"Rejected";
  approval.decisionAt=new Date().toISOString();
  // This records an owner decision only; it does not execute an external action.
  const task=state.tasks.find(t=>t.id===approval.taskId);
  if(task) task.status="Open";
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
if(!storageAvailable){
  const notice=document.getElementById("storage-warning");
  if(notice) notice.hidden=false;
}
if("serviceWorker" in navigator && location.protocol.startsWith("http")){
  window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
}
