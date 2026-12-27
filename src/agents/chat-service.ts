import { and, asc, desc, eq } from "drizzle-orm";
import { generateText, stepCountIs, streamText } from "ai";
import type {
  AgentConversation,
  AgentMessage,
  AgentThreadSummary,
  SendAgentMessageInput,
} from "@/contracts/agents";
import type { AgentId } from "@/contracts/common";
import { getDb, schema } from "@/db";
import { buildAuthorizedPatientContext } from "@/server/context-hub";
import { NotFoundError, ProviderUnavailableError } from "@/server/http";
import { AGENT_METADATA, buildAgentSystemPrompt } from "./prompts";
import { getLanguageModel } from "./provider";
import { buildToolsForAgent } from "./tools";

const taskChanges = new Set([
  "changeRoutineTask", "changeVisitItem", "changeReviewTask", "rescheduleVisit",
  "addRoutineChecklist", "addVisitChecklist", "addReviewChecklist",
]);

function taskReceipt(result: { toolName: string; output: unknown }): string | undefined {
  if (!taskChanges.has(result.toolName)) return;
  const output = result.output;
  if (output && typeof output === "object" && "message" in output && typeof output.message === "string") {
    return output.message;
  }
}

function serializeConversation(
  row: typeof schema.agentConversations.$inferSelect
): AgentConversation {
  return {
    id: row.id,
    userId: row.userId,
    agentId: row.agentId,
    title: row.title,
    lastMessagePreview: row.lastMessagePreview,
    lastMessageAt: row.lastMessageAt ? row.lastMessageAt.toISOString() : null,
    unreadCount: row.unreadCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function serializeAgentMessage(
  row: typeof schema.agentMessages.$inferSelect
): AgentMessage {
  return {
    id: row.id,
    conversationId: row.conversationId,
    userId: row.userId,
    agentId: row.agentId,
    role: row.role as AgentMessage["role"],
    content: row.content,
    inputMode: row.inputMode as AgentMessage["inputMode"],
    audioRecordingId: row.audioRecordingId,
    structuredPayload: row.structuredPayload ?? null,
    toolCalls: row.toolCalls ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function getOrCreatePrimaryConversation(
  userId: string,
  agentId: AgentId,
  conversationId?: string
): Promise<AgentConversation> {
  const db = getDb();

  if (conversationId) {
    const [existing] = await db
      .select()
      .from(schema.agentConversations)
      .where(
        and(
          eq(schema.agentConversations.id, conversationId),
          eq(schema.agentConversations.userId, userId),
          eq(schema.agentConversations.agentId, agentId)
        )
      )
      .limit(1);

    if (!existing) {
      throw new NotFoundError("Conversation not found");
    }
    return serializeConversation(existing);
  }

  const [existing] = await db
    .select()
    .from(schema.agentConversations)
    .where(
      and(
        eq(schema.agentConversations.userId, userId),
        eq(schema.agentConversations.agentId, agentId)
      )
    )
    .orderBy(desc(schema.agentConversations.updatedAt))
    .limit(1);

  if (existing) {
    return serializeConversation(existing);
  }

  const meta = AGENT_METADATA[agentId];
  const [created] = await db
    .insert(schema.agentConversations)
    .values({
      userId,
      agentId,
      title: `${meta.displayName} — ${meta.roleBadge}`,
      lastMessagePreview: meta.defaultGreeting,
      lastMessageAt: new Date(),
      unreadCount: 0,
    })
    .returning();

  return serializeConversation(created);
}

export async function listAgentMessages(
  userId: string,
  agentId: AgentId,
  conversationId?: string
): Promise<{ conversation: AgentConversation; messages: AgentMessage[] }> {
  const conversation = await getOrCreatePrimaryConversation(
    userId,
    agentId,
    conversationId
  );
  const db = getDb();

  // Clear unread counter when patient views thread
  if (conversation.unreadCount > 0) {
    await db
      .update(schema.agentConversations)
      .set({ unreadCount: 0 })
      .where(eq(schema.agentConversations.id, conversation.id));
    conversation.unreadCount = 0;
  }

  const rows = await db
    .select()
    .from(schema.agentMessages)
    .where(
      and(
        eq(schema.agentMessages.conversationId, conversation.id),
        eq(schema.agentMessages.userId, userId)
      )
    )
    .orderBy(asc(schema.agentMessages.createdAt));

  return {
    conversation,
    messages: rows.map(serializeAgentMessage),
  };
}

export async function listAgentThreadSummaries(
  userId: string
): Promise<AgentThreadSummary[]> {
  const db = getDb();
  const [conversations, upcomingAppts, activeConsults, todayTasks] =
    await Promise.all([
      db
        .select()
        .from(schema.agentConversations)
        .where(eq(schema.agentConversations.userId, userId))
        .orderBy(desc(schema.agentConversations.updatedAt)),
      db
        .select()
        .from(schema.appointments)
        .where(
          and(
            eq(schema.appointments.userId, userId),
            eq(schema.appointments.status, "upcoming")
          )
        )
        .orderBy(asc(schema.appointments.scheduledAt))
        .limit(1),
      db
        .select()
        .from(schema.consultations)
        .where(eq(schema.consultations.userId, userId))
        .orderBy(desc(schema.consultations.recordedAt))
        .limit(1),
      db
        .select()
        .from(schema.routineTasks)
        .where(
          and(
            eq(schema.routineTasks.userId, userId),
            eq(schema.routineTasks.completed, false)
          )
        )
        .orderBy(asc(schema.routineTasks.scheduledTime))
        .limit(1),
    ]);

  const byAgent = new Map<AgentId, typeof schema.agentConversations.$inferSelect>();
  for (const conv of conversations) {
    if (!byAgent.has(conv.agentId)) {
      byAgent.set(conv.agentId, conv);
    }
  }

  const hints: Record<AgentId, string | null> = {
    milo: upcomingAppts[0]
      ? `Next visit: ${upcomingAppts[0].specialty} with ${upcomingAppts[0].doctorName}`
      : "No upcoming appointments",
    luna: activeConsults[0]
      ? `${activeConsults[0].title} (${activeConsults[0].status})`
      : "Ready to record your next visit",
    nori: todayTasks[0]
      ? `Next up: ${todayTasks[0].title} at ${todayTasks[0].scheduledLabel}`
      : "All daily tasks completed",
  };

  const agents: AgentId[] = ["milo", "luna", "nori"];
  return agents.map((agentId) => {
    const conv = byAgent.get(agentId);
    const meta = AGENT_METADATA[agentId];
    return {
      agentId,
      displayName: meta.displayName,
      roleBadge: meta.roleBadge,
      conversationId: conv?.id ?? null,
      lastMessagePreview: conv?.lastMessagePreview ?? meta.defaultGreeting,
      lastMessageAt: conv?.lastMessageAt ? conv.lastMessageAt.toISOString() : null,
      unreadCount: conv?.unreadCount ?? 0,
      statusHint: hints[agentId],
    };
  });
}

export async function runAgentTurn(
  userId: string,
  agentId: AgentId,
  input: SendAgentMessageInput
): Promise<
  | {
      mode: "stream";
      conversationId: string;
      response: Response;
    }
  | {
      mode: "json";
      conversationId: string;
      userMessage: AgentMessage;
      assistantMessage: AgentMessage;
      toolResults: unknown[];
    }
> {
  const db = getDb();
  const conversation = await getOrCreatePrimaryConversation(
    userId,
    agentId,
    input.conversationId
  );

  // Validate AI provider before storing turn so failed configs do not pollute history
  const model = getLanguageModel(agentId);
  const patientContext = await buildAuthorizedPatientContext(userId, agentId);
  const systemPrompt = buildAgentSystemPrompt(agentId, patientContext);
  const tools = buildToolsForAgent(agentId, userId, input.content);

  const historyRows = await db
    .select()
    .from(schema.agentMessages)
    .where(
      and(
        eq(schema.agentMessages.conversationId, conversation.id),
        eq(schema.agentMessages.userId, userId)
      )
    )
    .orderBy(desc(schema.agentMessages.createdAt))
    .limit(24);

  const [savedUserRow] = await db
    .insert(schema.agentMessages)
    .values({
      conversationId: conversation.id,
      userId,
      agentId,
      role: "user",
      content: input.content,
      inputMode: input.inputMode,
      audioRecordingId: input.audioRecordingId ?? null,
    })
    .returning();

  const messagesForModel = [
    ...historyRows
      .reverse()
      .filter((m) => m.role === "user" || m.role === "assistant")
      .map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      })),
    {
      role: "user" as const,
      content: input.content,
    },
  ];

  if (input.stream) {
    const result = streamText({
      model,
      abortSignal: AbortSignal.timeout(25_000),
      maxRetries: 0,
      system: systemPrompt,
      messages: messagesForModel,
      tools,
      stopWhen: stepCountIs(5),
      onFinish: async ({ text, steps }) => {
        const cleanText = text.trim();
        const recordedToolCalls = steps
          .flatMap((s) => s.toolCalls ?? [])
          .map((tc) => ({
            toolName: tc.toolName,
            toolCallId: tc.toolCallId,
          }));

        if (cleanText) {
          await db.insert(schema.agentMessages).values({
            conversationId: conversation.id,
            userId,
            agentId,
            role: "assistant",
            content: cleanText,
            inputMode: "text",
            toolCalls: recordedToolCalls.length ? recordedToolCalls : null,
          });
          await db
            .update(schema.agentConversations)
            .set({
              lastMessagePreview: cleanText.slice(0, 140),
              lastMessageAt: new Date(),
              updatedAt: new Date(),
            })
            .where(eq(schema.agentConversations.id, conversation.id));
        }
      },
    });

    const streamResponse = result.toTextStreamResponse({
      headers: {
        "X-Conversation-Id": conversation.id,
        "X-Agent-Id": agentId,
      },
    });

    return {
      mode: "stream",
      conversationId: conversation.id,
      response: streamResponse,
    };
  }

  const readOnlyTools = new Set([
    "listUpcomingAppointments",
    "readSharedObservations",
    "listReviewTasks",
    "listConsultations",
    "getConsultationDetails",
    "lookupOfficialDrugLabel",
    "getTodayRoutineTasks",
    "getHealthTrendCharts",
  ]);
  let mutated = false;
  const guardedTools = Object.fromEntries(
    Object.entries(tools).map(([name, def]) => {
      if (readOnlyTools.has(name) || !def.execute) return [name, def];
      const originalExecute = def.execute;
      return [
        name,
        {
          ...def,
          execute: (...args: Parameters<typeof originalExecute>) => {
            mutated = true;
            return originalExecute(...args);
          },
        },
      ];
    })
  ) as typeof tools;
  let generated: Awaited<ReturnType<typeof generateText>> | undefined;
  for (const waitMs of [12_000, 14_000]) {
    try {
      generated = await generateText({
        model,
        abortSignal: AbortSignal.timeout(waitMs),
        maxRetries: 0,
        system: systemPrompt,
        messages: messagesForModel,
        tools: guardedTools,
        // A write already returned a patient-facing result. Avoid an extra generation
        // which could lose or misreport a successful change if the provider times out.
        stopWhen: [
          stepCountIs(5),
          ({ steps }) => steps.at(-1)?.toolResults.some(result => !!taskReceipt(result)) ?? false,
        ],
      });
      break;
    } catch {
      if (mutated) break;
    }
  }
  if (!generated) {
    throw new ProviderUnavailableError("I couldn't verify a reply. Please check your list before trying again.");
  }

  const recordedToolCalls = generated.steps
    .flatMap((s) => s.toolCalls ?? [])
    .map((tc) => ({
      toolName: tc.toolName,
      toolCallId: tc.toolCallId,
    }));

  const recordedToolResults = generated.steps.flatMap(
    (s) => s.toolResults ?? []
  );
  const receipts = recordedToolResults.map(taskReceipt).filter(Boolean);
  const content = [...new Set(receipts)].join("\n") || generated.text.trim()
    || "I couldn't verify the result. Please check your dashboard before trying again.";

  const [savedAssistantRow] = await db
    .insert(schema.agentMessages)
    .values({
      conversationId: conversation.id,
      userId,
      agentId,
      role: "assistant",
      content,
      inputMode: "text",
      toolCalls: recordedToolCalls.length ? recordedToolCalls : null,
    })
    .returning();

  await db
    .update(schema.agentConversations)
    .set({
      lastMessagePreview: content.slice(0, 140),
      lastMessageAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(schema.agentConversations.id, conversation.id));

  return {
    mode: "json",
    conversationId: conversation.id,
    userMessage: serializeAgentMessage(savedUserRow),
    assistantMessage: serializeAgentMessage(savedAssistantRow),
    toolResults: recordedToolResults,
  };
}
