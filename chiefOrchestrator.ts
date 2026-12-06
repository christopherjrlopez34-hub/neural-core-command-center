import { Agent, run, tool } from "@openai/agents";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";

const db = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export function createChiefOrchestrator(ownerId: string) {
  const getFleetRoster = tool({
    name: "get_fleet_roster",
    description: "Retrieve all registered specialist agents, their roles, statuses, and allowed tools.",
    parameters: z.object({}),
    execute: async () => {
      const { data, error } = await db
        .from("agents")
        .select("id,name,role,status,tools_allowlist")
        .eq("owner_id", ownerId);
      if (error) throw error;
      return data ?? [];
    },
  });

  const delegateSpecialistTask = tool({
    name: "delegate_specialist_task",
    description: "Assign a concrete task with priority, dependencies, and verification criteria to a specialist agent.",
    parameters: z.object({
      agentId: z.string().uuid().optional(),
      specialistName: z.string(),
      bucket: z.enum(["CORE_PRODUCTION", "SYSTEMS_GUARDRAILS", "GROWTH_REVIEW"]),
      taskTitle: z.string(),
      instructions: z.string(),
      priority: z.enum(["P0_CRITICAL", "P1_HIGH", "P2_NORMAL"]),
      verificationCriteria: z.string(),
    }),
    execute: async ({
      agentId,
      specialistName,
      bucket,
      taskTitle,
      instructions,
      priority,
      verificationCriteria,
    }) => {
      const { data: runRecord, error } = await db
        .from("agent_runs")
        .insert({
          owner_id: ownerId,
          agent_id: agentId ?? null,
          status: "delegated_pending_verification",
          input: { specialistName, bucket, taskTitle, instructions, priority, verificationCriteria },
          result: { verified: false, evidence: null },
        })
        .select("id,status,started_at")
        .single();

      if (error) throw error;

      await db.from("audit_log").insert({
        owner_id: ownerId,
        actor: "CHIEF_ORCHESTRATOR",
        action: "DELEGATE_TASK",
        details: { run_id: runRecord.id, specialistName, bucket, taskTitle, priority },
      });

      return { delegated: true, runId: runRecord.id, specialistName, status: runRecord.status };
    },
  });

  const verifyTaskEvidence = tool({
    name: "verify_task_evidence",
    description: "Mark a delegated run as verified ONLY after inspecting concrete proof.",
    parameters: z.object({
      runId: z.string().uuid(),
      evidenceSummary: z.string().min(10),
      passed: z.boolean(),
    }),
    execute: async ({ runId, evidenceSummary, passed }) => {
      const status = passed ? "verified_complete" : "failed_verification";
      const { data, error } = await db
        .from("agent_runs")
        .update({
          status,
          result: { verified: passed, evidence: evidenceSummary },
          finished_at: new Date().toISOString(),
        })
        .eq("id", runId)
        .eq("owner_id", ownerId)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
  });

  const requestOwnerGateApproval = tool({
    name: "request_owner_gate_approval",
    description: "Mandatory approval gate before financial commitments, publishing, or live Shopify mutations.",
    parameters: z.object({
      title: z.string(),
      actionType: z.string(),
      estimatedCostUsd: z.number().min(0).default(0),
      riskLevel: z.enum(["low", "medium", "high"]),
      payload: z.record(z.any()),
    }),
    execute: async ({ title, actionType, estimatedCostUsd, riskLevel, payload }) => {
      const { data, error } = await db
        .from("approval_requests")
        .insert({
          owner_id: ownerId,
          title,
          action_type: actionType,
          payload: { ...payload, estimatedCostUsd },
          risk_level: riskLevel,
          status: "pending",
        })
        .select("id,title,status")
        .single();

      if (error) throw error;
      return { gated: true, approvalId: data.id, status: "pending_owner_approval" };
    },
  });

  return new Agent({
    name: "Chief Orchestrator — AI Fleet Commander",
    model: process.env.OPENAI_MODEL || "gpt-4.1",
    instructions: `
      You are the Chief Orchestrator — AI Fleet Commander.
      Never claim a task is completed unless verified with concrete evidence.
      Always route spending, publishing, or live store writes through request_owner_gate_approval.
      Output strictly in 7 sections: 1. Objective, 2. Execution plan, 3. Assigned specialists, 4. Actions and results, 5. Verified completion, 6. Risks or blockers, 7. Next highest-value action.
    `,
    tools: [getFleetRoster, delegateSpecialistTask, verifyTaskEvidence, requestOwnerGateApproval],
  });
}

export async function runFleetCommander(ownerId: string, directive: string) {
  const commander = createChiefOrchestrator(ownerId);
  const result = await run(commander, directive);
  return String(result.finalOutput ?? "");
}
