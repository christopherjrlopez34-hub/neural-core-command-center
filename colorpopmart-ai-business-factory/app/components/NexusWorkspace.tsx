import { useCallback, useEffect, useMemo, useState } from "react";
import type { CSSProperties, FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { getSupabaseClient } from "../supabase.client";

type View = "overview" | "agents" | "tasks" | "approvals" | "audit" | "finance" | "workflows" | "memory";
type Agent = { agent_key: string; agent_name: string; role_title: string; department: string; mission: string; is_active: boolean; sort_order: number };
type Task = { id: string; title: string; notes: string; department: string; agent_key: string | null; action_type: string; mode: string; status: string; requires_approval: boolean; payload: Record<string, any>; quality_report: Record<string, any> | null; last_error: string | null; priority: string; created_at: string; updated_at: string };
type Approval = { id: string; task_id: string; decision: string; proposed_diff: Record<string, any>; reviewer_note: string | null; decided_by: string | null; decided_at: string | null; created_at: string; risk_level: string; execution_status: string; environment: string };
type WorkspaceData = {
  queue: { tasks: Task[]; agents: Agent[]; safe_mode: boolean; ai_provider?: { name: string; model: string; configured: boolean; execution_mode: string } };
  dashboard: { approvals: Approval[]; audit: any[]; executions: any[]; verified_revenue: any[]; agent_performance: any[]; missions: any[]; provider: { name: string; model: string; configured: boolean; mode: string } };
  runnerHealth: { ok: boolean; configured: boolean; owner_verified: boolean; provider: string; model: string; model_access_verified: boolean; mode: string; message: string };
};

const machineOptions = [
  { value: "product-discovery", label: "Product Discovery", agent: "market_intelligence" },
  { value: "product-manufacturing", label: "Product Manufacturing", agent: "planner_studio" },
  { value: "quality-control", label: "Quality Control", agent: "quality_risk_sentinel" },
  { value: "product-listing", label: "Product Listing", agent: "storefront_merchandiser" },
  { value: "marketing", label: "Marketing", agent: "growth_strategist" },
  { value: "sales-growth", label: "Sales Growth", agent: "market_intelligence" },
  { value: "finance", label: "Finance", agent: "revenue_controller" },
  { value: "customer-experience", label: "Customer Experience", agent: "customer_support" },
];

const inputStyle: CSSProperties = { width: "100%", boxSizing: "border-box" as const, padding: "11px 12px", borderRadius: 9, border: "1px solid #34445a", background: "#0b1727", color: "#e6f4ff", fontSize: 14 };
const buttonStyle: CSSProperties = { padding: "10px 14px", borderRadius: 9, border: "1px solid #247da5", background: "#10344d", color: "#d9f5ff", fontWeight: 700, cursor: "pointer" };
const panelStyle: CSSProperties = { border: "1px solid #23364c", borderRadius: 13, padding: 15, background: "linear-gradient(145deg,#0b1727,#0a1220)", color: "#e6f4ff" };
const muted: CSSProperties = { color: "#91a9bf", fontSize: 12 };
const labelStyle: CSSProperties = { display: "block", color: "#9fb8ce", fontSize: 12, marginBottom: 6 };

async function readJson(response: Response) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || body.message || `Request failed (${response.status})`);
  return body;
}

export function NexusWorkspace({ view }: { view: View }) {
  const [clientReady, setClientReady] = useState(false);
  const [configMissing, setConfigMissing] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [data, setData] = useState<WorkspaceData | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const refresh = useCallback(async (token: string) => {
    const response = await fetch("/api/nexus", { headers: { "X-Supabase-Access-Token": token }, cache: "no-store" });
    const result = await readJson(response);
    setData(result as WorkspaceData);
  }, []);

  useEffect(() => {
    const client = getSupabaseClient();
    setClientReady(true);
    if (!client) {
      setConfigMissing(true);
      return;
    }
    let alive = true;
    client.auth.getSession().then(({ data: authData, error: authError }) => {
      if (!alive) return;
      if (authError) setError(authError.message);
      setSession(authData.session);
    });
    const { data: listener } = client.auth.onAuthStateChange((_event, nextSession) => {
      if (!alive) return;
      setSession(nextSession);
      if (!nextSession) setData(null);
    });
    return () => {
      alive = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!session?.access_token) return;
    let alive = true;
    setBusy(true);
    refresh(session.access_token)
      .catch((reason) => { if (alive) setError(reason instanceof Error ? reason.message : "Could not load NEXUS data."); })
      .finally(() => { if (alive) setBusy(false); });
    return () => { alive = false; };
  }, [session?.access_token, refresh]);

  const pendingApprovals = useMemo(() => data?.dashboard.approvals.filter((item) => item.decision === "PENDING") ?? [], [data]);
  const openTasks = useMemo(() => data?.queue.tasks.filter((task) => ["SIMULATED", "QUEUED", "PLANNING", "INSPECTING", "AWAITING_APPROVAL", "BLOCKED_REVIEW"].includes(task.status)) ?? [], [data]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(""); setMessage(""); setBusy(true);
    const client = getSupabaseClient();
    if (!client) { setError("Supabase browser configuration is missing."); setBusy(false); return; }
    const { data: authData, error: authError } = await client.auth.signInWithPassword({ email: email.trim(), password });
    if (authError) setError(authError.message);
    else {
      setPassword("");
      setSession(authData.session);
      setMessage("Signed in with your existing NEXUS owner account.");
    }
    setBusy(false);
  }

  async function signOut() {
    const client = getSupabaseClient();
    if (client) await client.auth.signOut();
    setSession(null); setData(null); setMessage("Signed out.");
  }

  async function perform(body: Record<string, unknown>) {
    if (!session?.access_token) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/nexus", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Supabase-Access-Token": session.access_token },
        body: JSON.stringify(body),
      });
      const result = await readJson(response);
      setMessage(result.message || "Saved.");
      await refresh(session.access_token);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The request failed.");
    } finally {
      setBusy(false);
    }
  }

  async function createTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const agentKey = String(form.get("agent_key") || "");
    const agent = data?.queue.agents.find((item) => item.agent_key === agentKey);
    if (!agent) { setError("Choose an active agent from the existing Division 001 roster."); return; }
    const formElement = event.currentTarget;
    await perform({
      intent: "create_task",
      title: form.get("title"),
      notes: form.get("notes"),
      action_type: form.get("action_type") || "BUSINESS_TASK",
      priority: form.get("priority") || "NORMAL",
      agent_key: agent.agent_key,
      department: agent.department,
    });
    formElement.reset();
  }

  function createMachineTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const machine = machineOptions.find((item) => item.value === String(form.get("machine")));
    const agent = data?.queue.agents.find((item) => item.agent_key === machine?.agent);
    if (!machine || !agent) { setError("The selected machine's agent is not available in the active roster."); return; }
    const formElement = event.currentTarget;
    void perform({
      intent: "create_task",
      title: `${machine.label}: ${String(form.get("objective") || "").trim().slice(0, 150)}`,
      notes: form.get("objective"),
      action_type: machine.value.toUpperCase().replaceAll("-", "_"),
      priority: form.get("priority") || "NORMAL",
      agent_key: agent.agent_key,
      department: agent.department,
    });
    formElement.reset();
  }

  if (!clientReady || busy && !data && !session) {
    return <div style={panelStyle}>Loading owner workspace…</div>;
  }

  if (configMissing) {
    return <div style={panelStyle}><h3>Supabase connection settings required</h3><p style={muted}>Add the existing Supabase project URL and publishable key to the Shopify app environment. No replacement database will be created.</p></div>;
  }

  if (!session) {
    return <div style={{ ...panelStyle, maxWidth: 520 }}>
      <div style={{ color: "#59e7ff", letterSpacing: 2, fontSize: 11 }}>NEXUS OWNER AUTHENTICATION</div>
      <h2 style={{ margin: "8px 0" }}>Sign in to ColorPopMart</h2>
      <p style={muted}>Use your existing Supabase owner login. This reuses the current NEXUS account and permissions.</p>
      <form onSubmit={signIn} style={{ display: "grid", gap: 12 }}>
        <label><span style={labelStyle}>Owner email</span><input style={inputStyle} type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
        <label><span style={labelStyle}>Password</span><input style={inputStyle} type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
        <button style={buttonStyle} type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in with existing NEXUS account"}</button>
      </form>
      {error ? <p style={{ color: "#ff9a9a" }}>{error}</p> : null}
    </div>;
  }

  const provider = data?.dashboard.provider;
  const agents = data?.queue.agents ?? [];
  const tasks = data?.queue.tasks ?? [];
  const formatDate = (value?: string | null) => value ? new Date(value).toLocaleString() : "—";
  const money = (amount: unknown, currency = "USD") => new Intl.NumberFormat("en-US", { style: "currency", currency }).format(Number(amount || 0));

  return <div style={{ display: "grid", gap: 14, color: "#e6f4ff" }}>
    <div style={{ ...panelStyle, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
      <div><div style={{ color: "#62e7ff", letterSpacing: 2, fontSize: 11 }}>EXISTING NEXUS BACKEND</div><strong>{session.user.email || "Owner authenticated"}</strong><div style={muted}>Shop: colorpopmart2.myshopify.com · Safe mode: ON</div></div>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <span style={{ ...muted, color: provider?.configured ? "#6ee7b7" : "#ffd18b" }}>{provider?.configured ? "Gemini key configured" : "Gemini key not verified"}</span>
        <button style={buttonStyle} onClick={() => session.access_token && refresh(session.access_token)} disabled={busy}>Refresh</button>
        <button style={buttonStyle} onClick={signOut}>Sign out</button>
      </div>
    </div>
    {error ? <div style={{ ...panelStyle, borderColor: "#a54a4a", color: "#ffaaaa" }}>{error}</div> : null}
    {message ? <div style={{ ...panelStyle, borderColor: "#267c60", color: "#8df0c3" }}>{message}</div> : null}
    {busy ? <div style={muted}>Syncing NEXUS records…</div> : null}

    {view === "overview" ? <div style={{ display: "grid", gap: 12 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(145px,1fr))", gap: 10 }}>
        {[
          ["Division 001 agents", agents.length],
          ["Open / draft tasks", openTasks.length],
          ["Pending approvals", pendingApprovals.length],
          ["Audit records", data?.dashboard.audit.length ?? 0],
          ["Execution records", data?.dashboard.executions.length ?? 0],
        ].map(([label,value]) => <div key={String(label)} style={panelStyle}><div style={muted}>{label}</div><div style={{ fontSize: 27, fontWeight: 800, marginTop: 6 }}>{value}</div></div>)}
      </div>
      <div style={panelStyle}>
        <h3 style={{ marginTop: 0 }}>Boss AI CEO · Google Gemini</h3>
        <p style={muted}>Provider: {provider?.name || "google_gemini"} · Model: {provider?.model || data?.runnerHealth.model || "configured in Supabase"}</p>
        <p style={muted}>Draft-only execution · Owner verification: {data?.runnerHealth.owner_verified ? "verified" : "not verified"} · Model access: {data?.runnerHealth.model_access_verified ? "verified" : "not yet verified by a task run"}</p>
        <p style={muted}>Gemini key configured: {provider?.configured ? "Yes" : "Not confirmed"} · No external actions are executed by this app.</p>
      </div>
      <div style={panelStyle}><h3 style={{ marginTop: 0 }}>Product-to-Profit pipeline</h3><p style={muted}>Research → Plan → Manufacture → Quality inspection → Listing draft → Owner approval → Launch handoff → Verified measurement.</p><p style={muted}>The existing queue, execution ledger, approvals and audit records remain the source of truth.</p></div>
    </div> : null}

    {view === "agents" ? <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(230px,1fr))", gap: 10 }}>
      {agents.map((agent) => {
        const stats = data?.dashboard.agent_performance.filter((row: any) => row.agent_key === agent.agent_key) ?? [];
        const proposed = stats.reduce((sum: number,row: any) => sum + Number(row.tasks_proposed || 0),0);
        const completed = stats.reduce((sum: number,row: any) => sum + Number(row.tasks_completed || 0),0);
        return <div key={agent.agent_key} style={panelStyle}><div style={{ display:"flex",justifyContent:"space-between",gap:8 }}><strong>{agent.agent_name}</strong><span style={{ color: agent.is_active ? "#6ee7b7" : "#f6bb78", fontSize: 11 }}>{agent.is_active ? "ACTIVE ROLE" : "INACTIVE"}</span></div><div style={muted}>{agent.role_title} · {agent.department}</div><p style={{ fontSize: 13 }}>{agent.mission}</p><div style={muted}>Tasks proposed: {proposed} · Completed: {completed}</div></div>;
      })}
    </div> : null}

    {view === "tasks" ? <div style={{ display: "grid", gap: 12 }}>
      <div style={panelStyle}>
        <h3 style={{ marginTop: 0 }}>Create NEXUS task</h3>
        <form onSubmit={createTask} style={{ display: "grid", gap: 10 }}>
          <label><span style={labelStyle}>Task title</span><input name="title" style={inputStyle} minLength={3} maxLength={200} required placeholder="Example: Research printable planner opportunities" /></label>
          <label><span style={labelStyle}>Assign specialist</span><select name="agent_key" style={inputStyle} required>{agents.filter((a) => a.is_active).map((agent) => <option key={agent.agent_key} value={agent.agent_key}>{agent.agent_name} — {agent.department}</option>)}</select></label>
          <label><span style={labelStyle}>Task type</span><input name="action_type" style={inputStyle} defaultValue="BUSINESS_TASK" maxLength={120} /></label>
          <label><span style={labelStyle}>Priority</span><select name="priority" style={inputStyle} defaultValue="NORMAL"><option value="LOW">Low</option><option value="NORMAL">Normal</option><option value="HIGH">High</option><option value="CRITICAL">Critical</option></select></label>
          <label><span style={labelStyle}>Task notes / desired outcome</span><textarea name="notes" style={{ ...inputStyle, minHeight: 90 }} maxLength={6000} /></label>
          <button style={buttonStyle} disabled={busy} type="submit">Create safe-mode task</button>
        </form>
      </div>
      {tasks.map((task) => <div key={task.id} style={panelStyle}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}><strong>{task.title || task.action_type}</strong><span style={{ color: task.status === "AWAITING_APPROVAL" ? "#ffd18b" : task.status === "SUCCEEDED" ? "#6ee7b7" : "#7edcff", fontSize: 11 }}>{task.status}</span></div>
        <div style={muted}>{task.department} · {agents.find((agent) => agent.agent_key === task.agent_key)?.agent_name || task.agent_key || "Unassigned"} · {task.priority} · {formatDate(task.created_at)}</div>
        {task.notes ? <p>{task.notes}</p> : null}
        {task.last_error ? <p style={{ color: "#ffaaaa" }}>{task.last_error}</p> : null}
        {task.quality_report?.result?.summary ? <p><strong>Gemini summary:</strong> {task.quality_report.result.summary}</p> : null}
        {task.quality_report?.result?.deliverable ? <details><summary>View draft deliverable</summary><pre style={{ whiteSpace: "pre-wrap", fontSize: 12 }}>{task.quality_report.result.deliverable}</pre></details> : null}
        {task.status === "SIMULATED" && !task.quality_report ? <button style={buttonStyle} disabled={busy} onClick={() => void perform({ intent: "run_task", task_id: task.id })}>Run Gemini draft</button> : null}
      </div>)}
    </div> : null}

    {view === "workflows" ? <div style={{ display: "grid", gap: 12 }}>
      <div style={panelStyle}><h3 style={{ marginTop: 0 }}>Queue a business machine</h3><p style={muted}>Each machine creates a task in the existing NEXUS queue and assigns it to the corresponding Division 001 specialist.</p>
        <form onSubmit={createMachineTask} style={{ display: "grid", gap: 10 }}>
          <label><span style={labelStyle}>Machine</span><select name="machine" style={inputStyle}>{machineOptions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
          <label><span style={labelStyle}>Business objective</span><textarea name="objective" style={{ ...inputStyle, minHeight: 100 }} required maxLength={6000} placeholder="Describe the result Boss AI should coordinate." /></label>
          <label><span style={labelStyle}>Priority</span><select name="priority" style={inputStyle}><option value="LOW">Low</option><option value="NORMAL" selected>Normal</option><option value="HIGH">High</option><option value="CRITICAL">Critical</option></select></label>
          <button style={buttonStyle} disabled={busy} type="submit">Queue machine task</button>
        </form>
      </div>
      <div style={panelStyle}><h3 style={{ marginTop: 0 }}>Workflow stages</h3><p style={muted}>Research → Plan → Manufacture → Inspect → Prepare listing → Owner approval → Launch handoff → Measure verified results.</p></div>
    </div> : null}

    {view === "approvals" ? <div style={{ display: "grid", gap: 10 }}>
      {pendingApprovals.length === 0 ? <div style={panelStyle}>No pending owner approvals.</div> : pendingApprovals.map((approval) => <div key={approval.id} style={panelStyle}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><strong>{approval.proposed_diff?.title || "NEXUS owner review"}</strong><span style={{ color: "#ffd18b" }}>{approval.risk_level} RISK</span></div>
        <div style={muted}>Created {formatDate(approval.created_at)} · {approval.environment} · {approval.execution_status}</div>
        <p style={{ fontSize: 13 }}>{approval.proposed_diff?.payload?.result?.summary || approval.proposed_diff?.summary || "Review the proposed draft and evidence before deciding."}</p>
        {approval.proposed_diff?.payload?.result?.deliverable ? <details><summary>View proposed draft</summary><pre style={{ whiteSpace: "pre-wrap", fontSize: 12 }}>{approval.proposed_diff.payload.result.deliverable}</pre></details> : null}
        <label><span style={labelStyle}>Owner review note</span><input id={`note-${approval.id}`} style={inputStyle} maxLength={2000} placeholder="Optional decision note" /></label>
        <div style={{ display: "flex", gap: 8, marginTop: 10 }}><button style={buttonStyle} disabled={busy} onClick={() => void perform({ intent: "decide_approval", approval_id: approval.id, decision: "APPROVED", reviewer_note: (document.getElementById(`note-${approval.id}`) as HTMLInputElement)?.value || "" })}>Approve draft</button><button style={{ ...buttonStyle, borderColor: "#925050", background: "#3a2028" }} disabled={busy} onClick={() => void perform({ intent: "decide_approval", approval_id: approval.id, decision: "REJECTED", reviewer_note: (document.getElementById(`note-${approval.id}`) as HTMLInputElement)?.value || "" })}>Reject</button></div>
        <p style={muted}>Decision is recorded in the existing NEXUS approval/audit system. No Shopify publishing or external action is performed by this approval screen.</p>
      </div>)}
    </div> : null}

    {view === "audit" ? <div style={{ display: "grid", gap: 8 }}>
      {(data?.dashboard.audit ?? []).map((event: any) => <div key={event.id} style={panelStyle}><strong>{event.event_type}</strong><div style={muted}>{formatDate(event.created_at)} · {event.mode} · {event.actor}</div><pre style={{ whiteSpace: "pre-wrap", fontSize: 11, color: "#9db6ca" }}>{JSON.stringify(event.details, null, 2)}</pre></div>)}
      {!data?.dashboard.audit.length ? <div style={panelStyle}>No audit records were returned.</div> : null}
    </div> : null}

    {view === "finance" ? <div style={{ display: "grid", gap: 12 }}>
      <div style={panelStyle}><h3 style={{ marginTop: 0 }}>Verified revenue ledger</h3><p style={muted}>Only rows marked verified in the existing NEXUS revenue ledger are included. The current dashboard does not infer missing payment fees, ad spend or product costs.</p>
        {data?.dashboard.verified_revenue.length ? data.dashboard.verified_revenue.map((row: any) => <div key={row.id} style={{ borderTop: "1px solid #24364a", padding: "10px 0" }}><strong>{money(row.gross_amount,row.currency_code)} gross</strong><div style={muted}>{row.source_type} · {formatDate(row.recorded_at)} · fees {money(row.fees_amount,row.currency_code)} · net {money(row.net_amount,row.currency_code)}</div></div>) : <p style={muted}>No verified revenue entries are currently recorded in the NEXUS revenue ledger.</p>}
      </div>
      <div style={panelStyle}><h3 style={{ marginTop: 0 }}>Execution ledger</h3><div style={muted}>{data?.dashboard.executions.length ?? 0} execution records returned from the existing ledger.</div></div>
    </div> : null}

    {view === "memory" ? <div style={{ display: "grid", gap: 10 }}>
      <div style={panelStyle}><h3 style={{ marginTop: 0 }}>Business goals & mission memory</h3><p style={muted}>This view reuses the existing NEXUS missions table. No replacement memory table is created.</p></div>
      {(data?.dashboard.missions ?? []).map((mission: any) => <div key={mission.id} style={panelStyle}><strong>{mission.title}</strong><div style={muted}>{mission.metric} · {mission.pacing_status} · {mission.start_date} to {mission.end_date}</div><p>{mission.notes}</p><div style={muted}>Current: {mission.current_value} {mission.unit} · Target: {mission.target} {mission.unit}</div></div>)}
      {!data?.dashboard.missions.length ? <div style={panelStyle}>No saved NEXUS missions yet.</div> : null}
    </div> : null}
  </div>;
}
