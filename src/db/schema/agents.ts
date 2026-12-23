import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import type { AgentId } from "@/contracts/common";
import { user } from "./auth";

export const agentConversations = pgTable(
  "agent_conversations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    agentId: text("agent_id").$type<AgentId>().notNull(),
    title: text("title").notNull(),
    lastMessagePreview: text("last_message_preview"),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true }),
    unreadCount: integer("unread_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("agent_conversations_user_agent_idx").on(table.userId, table.agentId),
  ]
);

export const agentMessages = pgTable(
  "agent_messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => agentConversations.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    agentId: text("agent_id").$type<AgentId>().notNull(),
    role: text("role").notNull(),
    content: text("content").notNull(),
    inputMode: text("input_mode").notNull().default("text"),
    audioRecordingId: uuid("audio_recording_id"),
    structuredPayload: jsonb("structured_payload").$type<Record<string, unknown> | null>(),
    toolCalls: jsonb("tool_calls").$type<Record<string, unknown>[] | null>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("agent_messages_conversation_created_idx").on(
      table.conversationId,
      table.createdAt
    ),
    index("agent_messages_user_agent_idx").on(table.userId, table.agentId),
  ]
);

export const sharedMemories = pgTable(
  "shared_memories",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    sourceAgentId: text("source_agent_id").$type<AgentId>().notNull(),
    targetAgentIds: jsonb("target_agent_ids").$type<AgentId[]>().notNull().default([]),
    category: text("category").notNull(),
    title: text("title").notNull(),
    summary: text("summary").notNull(),
    dataSource: text("data_source").notNull(),
    confirmationStatus: text("confirmation_status").notNull().default("unconfirmed"),
    sourceRecordType: text("source_record_type"),
    sourceRecordId: text("source_record_id"),
    severity: text("severity").notNull().default("low"),
    metadata: jsonb("metadata").$type<Record<string, unknown> | null>(),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("shared_memories_user_active_idx").on(table.userId, table.isActive),
    index("shared_memories_user_category_idx").on(table.userId, table.category),
  ]
);
