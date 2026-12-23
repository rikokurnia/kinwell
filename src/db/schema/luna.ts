import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type {
  ConsultationActionItem,
  ConsultationHighlight,
  MedicationConcern,
  ReviewChecklistItem,
} from "@/contracts/luna";
import { user } from "./auth";
import { appointments } from "./milo";
import { medications } from "./profile";

export const audioRecordings = pgTable(
  "audio_recordings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    purpose: text("purpose").notNull(),
    blobPathname: text("blob_pathname").notNull(),
    blobUrl: text("blob_url").notNull(),
    fileName: text("file_name").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    durationSeconds: integer("duration_seconds"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("audio_recordings_user_idx").on(table.userId, table.createdAt)]
);

export const consultations = pgTable(
  "consultations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    appointmentId: uuid("appointment_id").references(() => appointments.id, {
      onDelete: "set null",
    }),
    title: text("title").notNull(),
    doctorName: text("doctor_name"),
    specialty: text("specialty"),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
    durationSeconds: integer("duration_seconds").notNull().default(0),
    status: text("status").notNull().default("recording"),
    audioRecordingId: uuid("audio_recording_id").references(() => audioRecordings.id, {
      onDelete: "set null",
    }),
    summary: text("summary"),
    highlights: jsonb("highlights")
      .$type<ConsultationHighlight[]>()
      .notNull()
      .default([]),
    actionItems: jsonb("action_items")
      .$type<ConsultationActionItem[]>()
      .notNull()
      .default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("consultations_user_recorded_idx").on(table.userId, table.recordedAt),
    index("consultations_user_status_idx").on(table.userId, table.status),
  ]
);

export const consultationTranscriptSegments = pgTable(
  "consultation_transcript_segments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    consultationId: uuid("consultation_id")
      .notNull()
      .references(() => consultations.id, { onDelete: "cascade" }),
    speaker: text("speaker").notNull().default("Speaker"),
    startSeconds: real("start_seconds").notNull(),
    endSeconds: real("end_seconds").notNull(),
    text: text("text").notNull(),
    confidence: real("confidence"),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [
    index("transcript_segments_consultation_idx").on(
      table.consultationId,
      table.sortOrder
    ),
  ]
);

export const medicationReviews = pgTable(
  "medication_reviews",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    consultationId: uuid("consultation_id")
      .notNull()
      .references(() => consultations.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    extractedMedicationName: text("extracted_medication_name").notNull(),
    extractedDosage: text("extracted_dosage"),
    extractedFrequency: text("extracted_frequency"),
    changeType: text("change_type").notNull().default("new"),
    matchedExistingMedicationId: uuid("matched_existing_medication_id").references(
      () => medications.id,
      { onDelete: "set null" }
    ),
    potentialConcerns: jsonb("potential_concerns")
      .$type<MedicationConcern[]>()
      .notNull()
      .default([]),
    checklist: jsonb("checklist")
      .$type<ReviewChecklistItem[]>()
      .notNull()
      .default([]),
    safetyDisclaimer: text("safety_disclaimer").notNull(),
    uncertaintyStatement: text("uncertainty_statement").notNull(),
    reviewStatus: text("review_status").notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("medication_reviews_consultation_idx").on(table.consultationId),
    index("medication_reviews_user_idx").on(table.userId, table.reviewStatus),
  ]
);

export const openfdaReferences = pgTable(
  "openfda_references",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    medicationReviewId: uuid("medication_review_id")
      .notNull()
      .references(() => medicationReviews.id, { onDelete: "cascade" }),
    queryTerm: text("query_term").notNull(),
    brandName: text("brand_name"),
    genericName: text("generic_name"),
    manufacturerName: text("manufacturer_name"),
    setId: text("set_id"),
    effectiveTime: text("effective_time"),
    warningsExcerpt: text("warnings_excerpt"),
    drugInteractionsExcerpt: text("drug_interactions_excerpt"),
    adverseReactionsExcerpt: text("adverse_reactions_excerpt"),
    dosageExcerpt: text("dosage_excerpt"),
    sourceUrl: text("source_url").notNull(),
    retrievedAt: timestamp("retrieved_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("openfda_references_review_idx").on(table.medicationReviewId)]
);

export const carePlans = pgTable(
  "care_plans",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    consultationId: uuid("consultation_id").references(() => consultations.id, {
      onDelete: "set null",
    }),
    title: text("title").notNull(),
    summary: text("summary").notNull(),
    status: text("status").notNull().default("draft"),
    instructions: jsonb("instructions")
      .$type<
        Array<{
          id: string;
          text: string;
          category: string;
          dataSource:
            | "patient_reported"
            | "doctor_confirmed"
            | "ai_suggestion"
            | "openfda_label"
            | "device_measurement";
          confirmationStatus:
            | "unconfirmed"
            | "confirmed_by_patient"
            | "confirmed_by_clinician"
            | "dismissed";
        }>
      >()
      .notNull()
      .default([]),
    confirmedByPatient: boolean("confirmed_by_patient").notNull().default(false),
    activatedAt: timestamp("activated_at", { withTimezone: true }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("care_plans_user_status_idx").on(table.userId, table.status),
    // Database-level guarantee: at most ONE active care plan per patient
    uniqueIndex("care_plans_one_active_per_user_idx")
      .on(table.userId)
      .where(sql`${table.status} = 'active'`),
  ]
);
