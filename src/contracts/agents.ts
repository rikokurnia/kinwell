import { z } from "zod";
import {
  AgentIdSchema,
  ConfirmationStatusSchema,
  DataSourceSchema,
  UUIDSchema,
} from "./common";

export const AgentMessageRoleSchema = z.enum([
  "user",
  "assistant",
  "system",
  "tool",
]);
export type AgentMessageRole = z.infer<typeof AgentMessageRoleSchema>;

export const AgentConversationSchema = z.object({
  id: UUIDSchema,
  userId: z.string(),
  agentId: AgentIdSchema,
  title: z.string(),
  lastMessagePreview: z.string().nullable(),
  lastMessageAt: z.string().nullable(),
  unreadCount: z.number().int().nonnegative(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type AgentConversation = z.infer<typeof AgentConversationSchema>;

export const AgentMessageSchema = z.object({
  id: UUIDSchema,
  conversationId: UUIDSchema,
  userId: z.string(),
  agentId: AgentIdSchema,
  role: AgentMessageRoleSchema,
  content: z.string(),
  inputMode: z.enum(["text", "voice"]),
  audioRecordingId: UUIDSchema.nullable(),
  structuredPayload: z.record(z.string(), z.unknown()).nullable(),
  toolCalls: z.array(z.record(z.string(), z.unknown())).nullable(),
  createdAt: z.string(),
});
export type AgentMessage = z.infer<typeof AgentMessageSchema>;

export const SendAgentMessageSchema = z.object({
  conversationId: UUIDSchema.optional(),
  content: z.string().min(1).max(4000),
  inputMode: z.enum(["text", "voice"]).default("text"),
  audioRecordingId: UUIDSchema.nullable().optional(),
  stream: z.boolean().default(true),
  contextRefs: z
    .object({
      appointmentId: UUIDSchema.optional(),
      consultationId: UUIDSchema.optional(),
      checkInId: UUIDSchema.optional(),
    })
    .optional(),
});
export type SendAgentMessageInput = z.infer<typeof SendAgentMessageSchema>;

export const SharedMemoryCategorySchema = z.enum([
  "symptom_observation",
  "appointment_question",
  "consultation_instruction",
  "medication_concern",
  "routine_adherence",
  "vital_trend",
]);
export type SharedMemoryCategory = z.infer<typeof SharedMemoryCategorySchema>;

export const SharedMemoryEntrySchema = z.object({
  id: UUIDSchema,
  userId: z.string(),
  sourceAgentId: AgentIdSchema,
  targetAgentIds: z.array(AgentIdSchema),
  category: SharedMemoryCategorySchema,
  title: z.string(),
  summary: z.string(),
  dataSource: DataSourceSchema,
  confirmationStatus: ConfirmationStatusSchema,
  sourceRecordType: z.string().nullable(),
  sourceRecordId: z.string().nullable(),
  severity: z.enum(["low", "medium", "high"]).default("low"),
  metadata: z.record(z.string(), z.unknown()).nullable(),
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type SharedMemoryEntry = z.infer<typeof SharedMemoryEntrySchema>;

export const AgentThreadSummarySchema = z.object({
  agentId: AgentIdSchema,
  displayName: z.string(),
  roleBadge: z.string(),
  conversationId: UUIDSchema.nullable(),
  lastMessagePreview: z.string().nullable(),
  lastMessageAt: z.string().nullable(),
  unreadCount: z.number().int().nonnegative(),
  statusHint: z.string().nullable(),
});
export type AgentThreadSummary = z.infer<typeof AgentThreadSummarySchema>;
