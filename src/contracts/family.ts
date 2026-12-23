import { z } from "zod";
import { UUIDSchema } from "./common";

export const FamilyVisibleSectionSchema = z.enum([
  "overview",
  "vitals",
  "routine",
  "appointments",
  "visit_summaries",
  "medications",
]);
export type FamilyVisibleSection = z.infer<typeof FamilyVisibleSectionSchema>;

export const FamilyShareStatusSchema = z.enum(["active", "expired", "revoked"]);
export type FamilyShareStatus = z.infer<typeof FamilyShareStatusSchema>;

export const CreateFamilyShareLinkSchema = z.object({
  label: z.string().min(1).max(120),
  recipientName: z.string().min(1).max(80).optional(),
  visibleSections: z.array(FamilyVisibleSectionSchema).min(1),
  expiresInHours: z.number().int().min(1).max(24 * 90).default(24 * 7),
});
export type CreateFamilyShareLinkInput = z.infer<typeof CreateFamilyShareLinkSchema>;

export const FamilyShareLinkSchema = z.object({
  id: UUIDSchema,
  label: z.string(),
  recipientName: z.string().nullable(),
  visibleSections: z.array(FamilyVisibleSectionSchema),
  status: FamilyShareStatusSchema,
  expiresAt: z.string(),
  revokedAt: z.string().nullable(),
  redeemedCount: z.number().int().nonnegative(),
  shareUrl: z.string().url().optional(),
  createdAt: z.string(),
});
export type FamilyShareLink = z.infer<typeof FamilyShareLinkSchema>;

export const FamilyInvitePreviewSchema = z.object({
  valid: z.boolean(),
  status: z.enum(["active", "expired", "revoked", "invalid"]),
  patientDisplayName: z.string().nullable(),
  recipientName: z.string().nullable(),
  visibleSections: z.array(FamilyVisibleSectionSchema),
  expiresAt: z.string().nullable(),
  requiresRedemption: z.literal(true),
});
export type FamilyInvitePreview = z.infer<typeof FamilyInvitePreviewSchema>;

export const RedeemFamilyInviteSchema = z.object({
  token: z.string().min(16).max(256),
  guestName: z.string().min(1).max(80).optional(),
});
export type RedeemFamilyInviteInput = z.infer<typeof RedeemFamilyInviteSchema>;

export const FamilyPatientSummarySchema = z.object({
  membershipId: UUIDSchema,
  shareLinkId: UUIDSchema,
  patientDisplayName: z.string(),
  timezone: z.string(),
  visibleSections: z.array(FamilyVisibleSectionSchema),
  expiresAt: z.string(),
  lastUpdatedAt: z.string(),
  overview: z
    .object({
      dailyTasksCompleted: z.number().int().nonnegative(),
      dailyTasksTotal: z.number().int().nonnegative(),
      latestCheckInStatus: z.string().nullable(),
      nextCheckInLabel: z.string().nullable(),
    })
    .nullable(),
  vitals: z
    .object({
      latestBloodPressure: z
        .object({
          systolic: z.number().int(),
          diastolic: z.number().int(),
          measuredAt: z.string(),
        })
        .nullable(),
      latestHeartRateBpm: z.number().int().nullable(),
      latestSleepFormatted: z.string().nullable(),
      latestSleepMinutes: z.number().int().nullable(),
      latestSteps: z.number().int().nullable(),
      sevenDayBloodPressure: z.array(
        z.object({
          date: z.string(),
          label: z.string(),
          systolic: z.number().int(),
          diastolic: z.number().int(),
        })
      ),
      sevenDaySleepMinutes: z.array(
        z.object({
          date: z.string(),
          label: z.string(),
          minutes: z.number().int(),
        })
      ),
      sevenDaySteps: z.array(
        z.object({
          date: z.string(),
          label: z.string(),
          value: z.number().int(),
        })
      ),
    })
    .nullable(),
  routine: z
    .array(
      z.object({
        id: UUIDSchema,
        title: z.string(),
        scheduledLabel: z.string(),
        completed: z.boolean(),
        category: z.string(),
      })
    )
    .nullable(),
  appointments: z
    .object({
      nextAppointment: z
        .object({
          id: UUIDSchema,
          specialty: z.string(),
          doctorName: z.string(),
          location: z.string().nullable(),
          scheduledAt: z.string(),
          checklistCompleted: z.number().int().nonnegative(),
          checklistTotal: z.number().int().nonnegative(),
        })
        .nullable(),
    })
    .nullable(),
  visitSummaries: z
    .object({
      latestVisit: z
        .object({
          id: UUIDSchema,
          title: z.string(),
          doctorName: z.string().nullable(),
          recordedAt: z.string(),
          summary: z.string().nullable(),
          highlights: z.array(
            z.object({
              timestampLabel: z.string(),
              title: z.string(),
            })
          ),
          reviewChecklistCompleted: z.number().int().nonnegative(),
          reviewChecklistTotal: z.number().int().nonnegative(),
        })
        .nullable(),
    })
    .nullable(),
  medications: z
    .array(
      z.object({
        id: UUIDSchema,
        name: z.string(),
        dosage: z.string().nullable(),
        frequency: z.string().nullable(),
        status: z.string(),
        confirmedByClinician: z.boolean(),
      })
    )
    .nullable(),
});
export type FamilyPatientSummary = z.infer<typeof FamilyPatientSummarySchema>;

export const FamilyDashboardResponseSchema = z.object({
  guestSession: z.object({
    id: UUIDSchema,
    guestName: z.string().nullable(),
    linkedPatientsCount: z.number().int().nonnegative(),
  }),
  patients: z.array(FamilyPatientSummarySchema),
  pollingIntervalMs: z.number().int().positive(),
  generatedAt: z.string(),
});
export type FamilyDashboardResponse = z.infer<typeof FamilyDashboardResponseSchema>;

export const FamilySummaryQuestionSchema = z.object({
  membershipId: UUIDSchema,
  question: z.string().min(1).max(500),
});
export type FamilySummaryQuestionInput = z.infer<typeof FamilySummaryQuestionSchema>;
