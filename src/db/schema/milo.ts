import {
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import type { AgentId } from "@/contracts/common";
import { user } from "./auth";
import { sharedMemories } from "./agents";

export const appointments = pgTable(
  "appointments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    specialty: text("specialty").notNull(),
    doctorName: text("doctor_name").notNull(),
    clinicName: text("clinic_name"),
    location: text("location"),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }).notNull(),
    durationMinutes: integer("duration_minutes").notNull().default(30),
    status: text("status").notNull().default("upcoming"),
    reminderAt: timestamp("reminder_at", { withTimezone: true }),
    notes: text("notes"),
    consultationId: uuid("consultation_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("appointments_user_scheduled_idx").on(table.userId, table.scheduledAt),
    index("appointments_user_status_idx").on(table.userId, table.status),
  ]
);

export const appointmentPrepTasks = pgTable(
  "appointment_prep_tasks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    appointmentId: uuid("appointment_id")
      .notNull()
      .references(() => appointments.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    completed: boolean("completed").notNull().default(false),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    sortOrder: integer("sort_order").notNull().default(0),
    source: text("source").notNull().default("ai_suggestion"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("appointment_prep_tasks_appt_idx").on(table.appointmentId, table.sortOrder),
  ]
);

export const doctorQuestions = pgTable(
  "doctor_questions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    appointmentId: uuid("appointment_id")
      .notNull()
      .references(() => appointments.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    question: text("question").notNull(),
    rationale: text("rationale"),
    sourceAgentId: text("source_agent_id").$type<AgentId | null>(),
    sourceMemoryId: uuid("source_memory_id").references(() => sharedMemories.id, {
      onDelete: "set null",
    }),
    dataSource: text("data_source").notNull().default("patient_reported"),
    confirmationStatus: text("confirmation_status")
      .notNull()
      .default("confirmed_by_patient"),
    asked: boolean("asked").notNull().default(false),
    answerNotes: text("answer_notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("doctor_questions_appt_idx").on(table.appointmentId),
    index("doctor_questions_user_idx").on(table.userId),
  ]
);
