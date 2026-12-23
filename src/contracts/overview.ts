import { z } from "zod";
import { AgentThreadSummarySchema, SharedMemoryEntrySchema } from "./agents";

export const DashboardOverviewSchema = z.object({
  patient: z.object({
    preferredName: z.string(),
    fullName: z.string(),
    timezone: z.string(),
    onboardingCompleted: z.boolean(),
    isDemoData: z.boolean(),
  }),
  todayRoutine: z.object({
    completed: z.number().int().nonnegative(),
    total: z.number().int().nonnegative(),
  }),
  latestVitals: z.object({
    heartRateBpm: z.number().int().nullable(),
    sleepMinutes: z.number().int().nullable(),
    sleepFormatted: z.string().nullable(),
    steps: z.number().int().nullable(),
    bloodPressure: z
      .object({
        systolic: z.number().int(),
        diastolic: z.number().int(),
        measuredAt: z.string(),
      })
      .nullable(),
  }),
  careTeam: z.object({
    milo: z.object({
      subtitle: z.string(),
      nextAppointmentId: z.string().nullable(),
      nextAppointmentAt: z.string().nullable(),
    }),
    luna: z.object({
      subtitle: z.string(),
      activeConsultationId: z.string().nullable(),
      pendingReviewsCount: z.number().int().nonnegative(),
    }),
    nori: z.object({
      subtitle: z.string(),
      nextCheckInLabel: z.string().nullable(),
    }),
  }),
  agentThreads: z.array(AgentThreadSummarySchema),
  recentCollaborationMemory: z.array(SharedMemoryEntrySchema),
  sync: z.object({
    updatedAt: z.string(),
    pollingIntervalMs: z.number().int().positive(),
  }),
});
export type DashboardOverview = z.infer<typeof DashboardOverviewSchema>;

export const SyncStatusSchema = z.object({
  updatedAt: z.string(),
  pollingIntervalMs: z.number().int().positive(),
  counts: z.object({
    unreadAgentMessages: z.number().int().nonnegative(),
    pendingRoutineTasks: z.number().int().nonnegative(),
    pendingMedicationReviews: z.number().int().nonnegative(),
    upcomingAppointments: z.number().int().nonnegative(),
  }),
});
export type SyncStatus = z.infer<typeof SyncStatusSchema>;
