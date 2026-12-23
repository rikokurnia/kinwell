import { z } from "zod";
import {
  ConfirmationStatusSchema,
  DataSourceSchema,
  ISODateTimeStringSchema,
  UUIDSchema,
} from "./common";

export const ConsultationStatusSchema = z.enum([
  "recording",
  "processing",
  "active",
  "archived",
]);
export type ConsultationStatus = z.infer<typeof ConsultationStatusSchema>;

export const ConsultationHighlightSchema = z.object({
  timestampSeconds: z.number().nonnegative(),
  timestampLabel: z.string(),
  title: z.string(),
  detail: z.string().optional(),
  category: z.enum([
    "vitals",
    "medication",
    "follow_up",
    "symptom",
    "diagnosis",
    "general",
  ]),
});
export type ConsultationHighlight = z.infer<typeof ConsultationHighlightSchema>;

export const ConsultationActionItemSchema = z.object({
  id: z.string(),
  text: z.string(),
  category: z.enum(["medication", "measurement", "appointment", "lifestyle", "follow_up"]),
  dataSource: DataSourceSchema,
  confirmationStatus: ConfirmationStatusSchema,
  forwardedToNori: z.boolean().default(false),
});
export type ConsultationActionItem = z.infer<typeof ConsultationActionItemSchema>;

export const TranscriptSegmentSchema = z.object({
  id: UUIDSchema,
  consultationId: UUIDSchema,
  speaker: z.string().default("Speaker"),
  startSeconds: z.number().nonnegative(),
  endSeconds: z.number().nonnegative(),
  text: z.string(),
  confidence: z.number().min(0).max(1).nullable(),
  sortOrder: z.number().int(),
});
export type TranscriptSegment = z.infer<typeof TranscriptSegmentSchema>;

export const OpenFdaReferenceSchema = z.object({
  id: UUIDSchema,
  medicationReviewId: UUIDSchema,
  queryTerm: z.string(),
  brandName: z.string().nullable(),
  genericName: z.string().nullable(),
  manufacturerName: z.string().nullable(),
  setId: z.string().nullable(),
  effectiveTime: z.string().nullable(),
  warningsExcerpt: z.string().nullable(),
  drugInteractionsExcerpt: z.string().nullable(),
  adverseReactionsExcerpt: z.string().nullable(),
  dosageExcerpt: z.string().nullable(),
  sourceUrl: z.string().url(),
  retrievedAt: z.string(),
});
export type OpenFdaReference = z.infer<typeof OpenFdaReferenceSchema>;

export const MedicationConcernSchema = z.object({
  title: z.string(),
  severity: z.enum(["info", "caution", "review_with_clinician"]),
  explanation: z.string(),
  uncertaintyNote: z.string(),
  sourceUrl: z.string().url().nullable(),
  sourceLabel: z.string().nullable(),
});
export type MedicationConcern = z.infer<typeof MedicationConcernSchema>;

export const ReviewChecklistItemSchema = z.object({
  id: z.string(),
  label: z.string(),
  completed: z.boolean(),
});
export type ReviewChecklistItem = z.infer<typeof ReviewChecklistItemSchema>;

export const MedicationReviewSchema = z.object({
  id: UUIDSchema,
  consultationId: UUIDSchema,
  userId: z.string(),
  extractedMedicationName: z.string(),
  extractedDosage: z.string().nullable(),
  extractedFrequency: z.string().nullable(),
  changeType: z.enum([
    "new",
    "unchanged",
    "dose_changed",
    "discontinued",
    "potential_duplicate",
  ]),
  matchedExistingMedicationId: UUIDSchema.nullable(),
  potentialConcerns: z.array(MedicationConcernSchema),
  checklist: z.array(ReviewChecklistItemSchema),
  safetyDisclaimer: z.string(),
  uncertaintyStatement: z.string(),
  reviewStatus: z.enum(["pending", "reviewed", "confirmed_with_clinician"]),
  openFdaReferences: z.array(OpenFdaReferenceSchema).optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type MedicationReview = z.infer<typeof MedicationReviewSchema>;

export const ConsultationSchema = z.object({
  id: UUIDSchema,
  userId: z.string(),
  appointmentId: UUIDSchema.nullable(),
  title: z.string(),
  doctorName: z.string().nullable(),
  specialty: z.string().nullable(),
  recordedAt: z.string(),
  durationSeconds: z.number().int().nonnegative(),
  status: ConsultationStatusSchema,
  audioRecordingId: UUIDSchema.nullable(),
  playbackUrl: z.string().nullable(),
  summary: z.string().nullable(),
  highlights: z.array(ConsultationHighlightSchema),
  actionItems: z.array(ConsultationActionItemSchema),
  isActiveCarePlanSource: z.boolean(),
  transcriptSegments: z.array(TranscriptSegmentSchema).optional(),
  medicationReviews: z.array(MedicationReviewSchema).optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Consultation = z.infer<typeof ConsultationSchema>;

export const CreateConsultationSchema = z.object({
  title: z.string().min(1).max(180),
  doctorName: z.string().max(120).nullable().optional(),
  specialty: z.string().max(120).nullable().optional(),
  appointmentId: UUIDSchema.nullable().optional(),
  recordedAt: ISODateTimeStringSchema.optional(),
  durationSeconds: z.number().int().nonnegative().default(0),
  status: ConsultationStatusSchema.default("recording"),
  audioRecordingId: UUIDSchema.nullable().optional(),
});
export type CreateConsultationInput = z.infer<typeof CreateConsultationSchema>;

export const UpdateConsultationSchema = z.object({
  title: z.string().min(1).max(180).optional(),
  doctorName: z.string().max(120).nullable().optional(),
  specialty: z.string().max(120).nullable().optional(),
  durationSeconds: z.number().int().nonnegative().optional(),
  status: ConsultationStatusSchema.optional(),
  audioRecordingId: UUIDSchema.nullable().optional(),
  summary: z.string().max(10000).nullable().optional(),
  highlights: z.array(ConsultationHighlightSchema).optional(),
  actionItems: z.array(ConsultationActionItemSchema).optional(),
});
export type UpdateConsultationInput = z.infer<typeof UpdateConsultationSchema>;

export const ProcessConsultationSchema = z.object({
  audioRecordingId: UUIDSchema.optional(),
  transcriptText: z.string().min(10).max(50000).optional(),
  transcriptSegments: z
    .array(
      z.object({
        speaker: z.string().default("Speaker"),
        startSeconds: z.number().nonnegative(),
        endSeconds: z.number().nonnegative(),
        text: z.string().min(1),
      })
    )
    .optional(),
  activateAsCarePlan: z.boolean().default(false),
});
export type ProcessConsultationInput = z.infer<typeof ProcessConsultationSchema>;

export const CarePlanStatusSchema = z.enum(["draft", "active", "archived"]);
export type CarePlanStatus = z.infer<typeof CarePlanStatusSchema>;

export const CarePlanSchema = z.object({
  id: UUIDSchema,
  userId: z.string(),
  consultationId: UUIDSchema.nullable(),
  title: z.string(),
  summary: z.string(),
  status: CarePlanStatusSchema,
  instructions: z.array(
    z.object({
      id: z.string(),
      text: z.string(),
      category: z.string(),
      dataSource: DataSourceSchema,
      confirmationStatus: ConfirmationStatusSchema,
    })
  ),
  confirmedByPatient: z.boolean(),
  activatedAt: z.string().nullable(),
  archivedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type CarePlan = z.infer<typeof CarePlanSchema>;

export const ActivateCarePlanSchema = z.object({
  consultationId: UUIDSchema,
  title: z.string().min(1).max(180).optional(),
  confirmedByPatient: z.boolean().default(true),
  syncTasksToNori: z.boolean().default(true),
  confirmedActionItemIds: z.array(z.string()).optional(),
});
export type ActivateCarePlanInput = z.infer<typeof ActivateCarePlanSchema>;

export const UpdateMedicationReviewSchema = z.object({
  reviewStatus: z.enum(["pending", "reviewed", "confirmed_with_clinician"]).optional(),
  checklist: z.array(ReviewChecklistItemSchema).optional(),
});
export type UpdateMedicationReviewInput = z.infer<typeof UpdateMedicationReviewSchema>;

export const LunaDashboardSchema = z.object({
  activeConsultation: ConsultationSchema.nullable(),
  activeCarePlan: CarePlanSchema.nullable(),
  consultations: z.array(ConsultationSchema),
  reviewChecklistProgress: z.object({
    completed: z.number().int().nonnegative(),
    total: z.number().int().nonnegative(),
  }),
});
export type LunaDashboard = z.infer<typeof LunaDashboardSchema>;
