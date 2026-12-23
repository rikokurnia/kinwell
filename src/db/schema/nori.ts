import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import type { SymptomEntry } from "@/contracts/nori";
import { user } from "./auth";
import { audioRecordings, carePlans } from "./luna";
import { medications } from "./profile";

export const dailyCheckIns = pgTable(
  "daily_check_ins",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    checkInDate: date("check_in_date").notNull(),
    slot: text("slot").notNull().default("morning"),
    inputMode: text("input_mode").notNull().default("text"),
    mood: text("mood"),
    energyLevel: integer("energy_level"),
    symptoms: jsonb("symptoms").$type<SymptomEntry[]>().notNull().default([]),
    summary: text("summary"),
    notes: text("notes"),
    audioRecordingId: uuid("audio_recording_id").references(() => audioRecordings.id, {
      onDelete: "set null",
    }),
    sharedWithMilo: boolean("shared_with_milo").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("daily_check_ins_user_date_idx").on(table.userId, table.checkInDate),
  ]
);

export const healthMeasurements = pgTable(
  "health_measurements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    checkInId: uuid("check_in_id").references(() => dailyCheckIns.id, {
      onDelete: "set null",
    }),
    measuredAt: timestamp("measured_at", { withTimezone: true }).notNull().defaultNow(),
    type: text("type").notNull(),
    systolic: integer("systolic"),
    diastolic: integer("diastolic"),
    numericValue: real("numeric_value"),
    unit: text("unit").notNull(),
    source: text("source").notNull().default("patient_reported"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("health_measurements_user_type_time_idx").on(
      table.userId,
      table.type,
      table.measuredAt
    ),
  ]
);

export const routineTasks = pgTable(
  "routine_tasks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    carePlanId: uuid("care_plan_id").references(() => carePlans.id, {
      onDelete: "set null",
    }),
    medicationId: uuid("medication_id").references(() => medications.id, {
      onDelete: "set null",
    }),
    title: text("title").notNull(),
    category: text("category").notNull().default("follow_up"),
    scheduledDate: date("scheduled_date").notNull(),
    scheduledTime: text("scheduled_time").notNull().default("08:00"),
    scheduledLabel: text("scheduled_label").notNull().default("8 AM"),
    completed: boolean("completed").notNull().default(false),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    dataSource: text("data_source").notNull().default("patient_reported"),
    confirmationStatus: text("confirmation_status")
      .notNull()
      .default("confirmed_by_patient"),
    isRecurring: boolean("is_recurring").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("routine_tasks_user_date_idx").on(table.userId, table.scheduledDate),
    index("routine_tasks_care_plan_idx").on(table.carePlanId),
  ]
);
