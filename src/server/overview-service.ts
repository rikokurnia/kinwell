import { and, eq } from "drizzle-orm";
import type { DashboardOverview, SyncStatus } from "@/contracts/overview";
import { getDb, schema } from "@/db";
import { listAgentThreadSummaries } from "@/agents/chat-service";
import { listSharedMemories } from "./context-hub";
import { getLunaDashboard } from "./luna-service";
import { getMiloDashboard } from "./milo-service";
import { getNoriDashboard, getTodayIsoDate } from "./nori-service";
import { ensurePatientProfile } from "./profile-service";

export const DEFAULT_POLLING_INTERVAL_MS = 15000;

export async function getDashboardOverview(
  userId: string,
  fallbackName?: string
): Promise<DashboardOverview> {
  const [profile, milo, luna, nori, agentThreads, recentMemory] =
    await Promise.all([
      ensurePatientProfile(userId, fallbackName),
      getMiloDashboard(userId),
      getLunaDashboard(userId),
      getNoriDashboard(userId, "7d"),
      listAgentThreadSummaries(userId),
      listSharedMemories(userId, { activeOnly: true, limit: 8 }),
    ]);

  const pendingReviewsCount = luna.consultations
    .flatMap((c) => c.medicationReviews ?? [])
    .filter((r) => r.reviewStatus === "pending").length;

  const miloSubtitle = milo.nextAppointment
    ? `${milo.nextAppointment.specialty} with ${milo.nextAppointment.doctorName}`
    : "No upcoming visits scheduled";

  const lunaSubtitle =
    pendingReviewsCount > 0
      ? `${pendingReviewsCount} medicine review${pendingReviewsCount === 1 ? "" : "s"} to check`
      : luna.activeConsultation
        ? `Latest visit: ${luna.activeConsultation.title}`
        : "No visit summaries yet";

  const noriSubtitle =
    nori.nextCheckInLabel ??
    `${nori.routineProgress.completed} of ${nori.routineProgress.total} tasks done today`;

  return {
    patient: {
      preferredName: profile.preferredName,
      fullName: profile.fullName,
      timezone: profile.timezone,
      onboardingCompleted: profile.onboardingCompleted,
      isDemoData: profile.isDemoData,
    },
    todayRoutine: nori.routineProgress,
    latestVitals: {
      heartRateBpm: nori.charts.heartRate.latest,
      sleepMinutes: nori.charts.sleep.latestMinutes,
      sleepFormatted: nori.charts.sleep.latestFormatted,
      steps: nori.charts.steps.latest,
      bloodPressure: nori.charts.bloodPressure.latest,
    },
    careTeam: {
      milo: {
        subtitle: miloSubtitle,
        nextAppointmentId: milo.nextAppointment?.id ?? null,
        nextAppointmentAt: milo.nextAppointment?.scheduledAt ?? null,
      },
      luna: {
        subtitle: lunaSubtitle,
        activeConsultationId: luna.activeConsultation?.id ?? null,
        pendingReviewsCount,
      },
      nori: {
        subtitle: noriSubtitle,
        nextCheckInLabel: nori.nextCheckInLabel,
      },
    },
    agentThreads,
    recentCollaborationMemory: recentMemory,
    sync: {
      updatedAt: new Date().toISOString(),
      pollingIntervalMs: DEFAULT_POLLING_INTERVAL_MS,
    },
  };
}

export async function getSyncStatus(userId: string): Promise<SyncStatus> {
  const db = getDb();
  const today = getTodayIsoDate();

  const [convs, pendingTasks, pendingReviews, upcomingAppts] =
    await Promise.all([
      db
        .select({ unreadCount: schema.agentConversations.unreadCount })
        .from(schema.agentConversations)
        .where(eq(schema.agentConversations.userId, userId)),
      db
        .select({ id: schema.routineTasks.id })
        .from(schema.routineTasks)
        .where(
          and(
            eq(schema.routineTasks.userId, userId),
            eq(schema.routineTasks.scheduledDate, today),
            eq(schema.routineTasks.completed, false)
          )
        ),
      db
        .select({ id: schema.medicationReviews.id })
        .from(schema.medicationReviews)
        .where(
          and(
            eq(schema.medicationReviews.userId, userId),
            eq(schema.medicationReviews.reviewStatus, "pending")
          )
        ),
      db
        .select({ id: schema.appointments.id })
        .from(schema.appointments)
        .where(
          and(
            eq(schema.appointments.userId, userId),
            eq(schema.appointments.status, "upcoming")
          )
        ),
    ]);

  const unreadAgentMessages = convs.reduce((sum, c) => sum + c.unreadCount, 0);

  return {
    updatedAt: new Date().toISOString(),
    pollingIntervalMs: DEFAULT_POLLING_INTERVAL_MS,
    counts: {
      unreadAgentMessages,
      pendingRoutineTasks: pendingTasks.length,
      pendingMedicationReviews: pendingReviews.length,
      upcomingAppointments: upcomingAppts.length,
    },
  };
}
