import {
  boolean,
  date,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import type { HealthPreferences } from "@/contracts/profile";
import { user } from "./auth";

export const patientProfiles = pgTable(
  "patient_profiles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .unique()
      .references(() => user.id, { onDelete: "cascade" }),
    fullName: text("full_name").notNull(),
    preferredName: text("preferred_name").notNull(),
    dateOfBirth: date("date_of_birth"),
    timezone: text("timezone").notNull().default("UTC"),
    existingConditions: jsonb("existing_conditions")
      .$type<string[]>()
      .notNull()
      .default([]),
    healthPreferences: jsonb("health_preferences")
      .$type<HealthPreferences>()
      .notNull()
      .default({
        preferredCheckInTime: "08:00",
        eveningCheckInTime: "19:00",
        voiceSpeed: 0.95,
        reminderChannel: "both",
        preferredLanguage: "en",
        largeTextPreferred: true,
      }),
    onboardingCompleted: boolean("onboarding_completed").notNull().default(false),
    isDemoData: boolean("is_demo_data").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("patient_profiles_user_idx").on(table.userId)]
);

export const medications = pgTable(
  "medications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    genericName: text("generic_name"),
    dosage: text("dosage"),
    frequency: text("frequency"),
    scheduleTimes: jsonb("schedule_times").$type<string[]>().notNull().default([]),
    purpose: text("purpose"),
    prescribingDoctor: text("prescribing_doctor"),
    status: text("status").notNull().default("active"),
    source: text("source").notNull().default("patient_reported"),
    confirmedByClinician: boolean("confirmed_by_clinician").notNull().default(false),
    consultationId: uuid("consultation_id"),
    startedAt: date("started_at"),
    endedAt: date("ended_at"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("medications_user_status_idx").on(table.userId, table.status),
  ]
);

export const allergies = pgTable(
  "allergies",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    allergen: text("allergen").notNull(),
    reaction: text("reaction"),
    severity: text("severity").notNull().default("unknown"),
    source: text("source").notNull().default("patient_reported"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("allergies_user_idx").on(table.userId)]
);
