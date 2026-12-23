import { z } from "zod";
import { DataSourceSchema, ISODateStringSchema, UUIDSchema } from "./common";

export const HealthPreferencesSchema = z.object({
  preferredCheckInTime: z.string().default("08:00"),
  eveningCheckInTime: z.string().default("19:00"),
  voiceSpeed: z.number().min(0.75).max(1.5).default(0.95),
  reminderChannel: z.enum(["in_app", "voice", "both"]).default("both"),
  preferredLanguage: z.string().default("en"),
  largeTextPreferred: z.boolean().default(true),
  notes: z.string().max(1000).optional(),
});
export type HealthPreferences = z.infer<typeof HealthPreferencesSchema>;

export const PatientProfileSchema = z.object({
  id: UUIDSchema,
  userId: z.string(),
  fullName: z.string().min(1).max(120),
  preferredName: z.string().min(1).max(60),
  dateOfBirth: ISODateStringSchema.nullable(),
  timezone: z.string().min(1).max(64),
  existingConditions: z.array(z.string()),
  healthPreferences: HealthPreferencesSchema,
  onboardingCompleted: z.boolean(),
  isDemoData: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type PatientProfile = z.infer<typeof PatientProfileSchema>;

export const UpsertPatientProfileSchema = z.object({
  fullName: z.string().min(1).max(120).optional(),
  preferredName: z.string().min(1).max(60).optional(),
  dateOfBirth: ISODateStringSchema.nullable().optional(),
  timezone: z.string().min(1).max(64).optional(),
  existingConditions: z.array(z.string().min(1).max(120)).max(50).optional(),
  healthPreferences: HealthPreferencesSchema.partial().optional(),
  onboardingCompleted: z.boolean().optional(),
});
export type UpsertPatientProfileInput = z.infer<typeof UpsertPatientProfileSchema>;

export const MedicationStatusSchema = z.enum([
  "active",
  "paused",
  "discontinued",
  "pending_review",
]);
export type MedicationStatus = z.infer<typeof MedicationStatusSchema>;

export const MedicationSchema = z.object({
  id: UUIDSchema,
  userId: z.string(),
  name: z.string().min(1).max(160),
  genericName: z.string().max(160).nullable(),
  dosage: z.string().max(100).nullable(),
  frequency: z.string().max(120).nullable(),
  scheduleTimes: z.array(z.string()),
  purpose: z.string().max(240).nullable(),
  prescribingDoctor: z.string().max(120).nullable(),
  status: MedicationStatusSchema,
  source: DataSourceSchema,
  confirmedByClinician: z.boolean(),
  consultationId: UUIDSchema.nullable(),
  startedAt: ISODateStringSchema.nullable(),
  endedAt: ISODateStringSchema.nullable(),
  notes: z.string().max(1000).nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Medication = z.infer<typeof MedicationSchema>;

export const CreateMedicationSchema = z.object({
  name: z.string().min(1).max(160),
  genericName: z.string().max(160).nullable().optional(),
  dosage: z.string().max(100).nullable().optional(),
  frequency: z.string().max(120).nullable().optional(),
  scheduleTimes: z.array(z.string().max(20)).max(12).default([]),
  purpose: z.string().max(240).nullable().optional(),
  prescribingDoctor: z.string().max(120).nullable().optional(),
  status: MedicationStatusSchema.default("active"),
  source: DataSourceSchema.default("patient_reported"),
  confirmedByClinician: z.boolean().default(false),
  consultationId: UUIDSchema.nullable().optional(),
  startedAt: ISODateStringSchema.nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
});
export type CreateMedicationInput = z.infer<typeof CreateMedicationSchema>;

export const UpdateMedicationSchema = CreateMedicationSchema.partial().extend({
  endedAt: ISODateStringSchema.nullable().optional(),
});
export type UpdateMedicationInput = z.infer<typeof UpdateMedicationSchema>;

export const AllergySeveritySchema = z.enum([
  "mild",
  "moderate",
  "severe",
  "unknown",
]);
export type AllergySeverity = z.infer<typeof AllergySeveritySchema>;

export const AllergySchema = z.object({
  id: UUIDSchema,
  userId: z.string(),
  allergen: z.string().min(1).max(160),
  reaction: z.string().max(240).nullable(),
  severity: AllergySeveritySchema,
  source: DataSourceSchema,
  notes: z.string().max(1000).nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Allergy = z.infer<typeof AllergySchema>;

export const CreateAllergySchema = z.object({
  allergen: z.string().min(1).max(160),
  reaction: z.string().max(240).nullable().optional(),
  severity: AllergySeveritySchema.default("unknown"),
  source: DataSourceSchema.default("patient_reported"),
  notes: z.string().max(1000).nullable().optional(),
});
export type CreateAllergyInput = z.infer<typeof CreateAllergySchema>;

export const UpdateAllergySchema = CreateAllergySchema.partial();
export type UpdateAllergyInput = z.infer<typeof UpdateAllergySchema>;

export const CompleteOnboardingSchema = z.object({
  fullName: z.string().min(1).max(120),
  preferredName: z.string().min(1).max(60),
  dateOfBirth: ISODateStringSchema.nullable().optional(),
  timezone: z.string().min(1).max(64).default("UTC"),
  existingConditions: z.array(z.string().min(1).max(120)).default([]),
  allergies: z.array(CreateAllergySchema).default([]),
  medications: z.array(CreateMedicationSchema).default([]),
  healthPreferences: HealthPreferencesSchema.partial().optional(),
});
export type CompleteOnboardingInput = z.infer<typeof CompleteOnboardingSchema>;

export const FullProfileBundleSchema = z.object({
  profile: PatientProfileSchema,
  medications: z.array(MedicationSchema),
  allergies: z.array(AllergySchema),
});
export type FullProfileBundle = z.infer<typeof FullProfileBundleSchema>;
