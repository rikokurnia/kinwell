import crypto from "node:crypto";
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import type {
  CreateFamilyShareLinkInput,
  FamilyDashboardResponse,
  FamilyInvitePreview,
  FamilyPatientSummary,
  FamilyShareLink,
  FamilyShareStatus,
  FamilyVisibleSection,
  RedeemFamilyInviteInput,
} from "@/contracts/family";
import { getDb, schema } from "@/db";
import { getAppUrl, getFamilySessionSecret } from "./env";
import {
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from "./http";
import { getHealthCharts, getTodayIsoDate, listRoutineTasks } from "./nori-service";

export const FAMILY_COOKIE_NAME = "kinwell_family_session";
export const FAMILY_POLLING_INTERVAL_MS = 30000;
const GUEST_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days max cookie lifetime

export function hashSecretToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function generateSecureToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function signGuestSessionToken(rawSessionToken: string): string {
  const sig = crypto
    .createHmac("sha256", getFamilySessionSecret())
    .update(rawSessionToken)
    .digest("base64url");
  return `${rawSessionToken}.${sig}`;
}

export function verifySignedGuestSessionCookie(cookieValue: string): string | null {
  const dotIdx = cookieValue.lastIndexOf(".");
  if (dotIdx <= 0) return null;
  const rawToken = cookieValue.slice(0, dotIdx);
  const providedSig = cookieValue.slice(dotIdx + 1);

  const expectedSig = crypto
    .createHmac("sha256", getFamilySessionSecret())
    .update(rawToken)
    .digest("base64url");

  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  return rawToken;
}

export function extractCookieFromRequest(
  request: Request,
  name: string
): string | null {
  const cookieHeader = request.headers.get("cookie");
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(";");
  for (const pair of pairs) {
    const idx = pair.indexOf("=");
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return null;
}

export function buildFamilySessionSetCookieHeader(
  signedValue: string,
  expiresAt: Date
): string {
  const secureFlag = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${FAMILY_COOKIE_NAME}=${encodeURIComponent(signedValue)}; Path=/; HttpOnly; SameSite=Lax; Expires=${expiresAt.toUTCString()}${secureFlag}`;
}

export function buildClearFamilySessionCookieHeader(): string {
  const secureFlag = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${FAMILY_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secureFlag}`;
}

function resolveLinkStatus(
  row: typeof schema.familyShareLinks.$inferSelect
): FamilyShareStatus {
  if (row.revokedAt) return "revoked";
  if (row.expiresAt.getTime() <= Date.now()) return "expired";
  return "active";
}

function serializeShareLink(
  row: typeof schema.familyShareLinks.$inferSelect,
  rawToken?: string
): FamilyShareLink {
  return {
    id: row.id,
    label: row.label,
    recipientName: row.recipientName,
    visibleSections: row.visibleSections ?? [],
    status: resolveLinkStatus(row),
    expiresAt: row.expiresAt.toISOString(),
    revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
    redeemedCount: row.redeemedCount,
    shareUrl: rawToken
      ? `${getAppUrl()}/family/invite/${encodeURIComponent(rawToken)}`
      : undefined,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listPatientShareLinks(
  patientUserId: string
): Promise<FamilyShareLink[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.familyShareLinks)
    .where(eq(schema.familyShareLinks.patientUserId, patientUserId))
    .orderBy(desc(schema.familyShareLinks.createdAt));

  return rows.map((row) => serializeShareLink(row));
}

export async function createPatientShareLink(
  patientUserId: string,
  input: CreateFamilyShareLinkInput
): Promise<FamilyShareLink> {
  const db = getDb();
  const rawToken = generateSecureToken();
  const tokenHash = hashSecretToken(rawToken);
  const expiresAt = new Date(Date.now() + input.expiresInHours * 60 * 60 * 1000);

  const [created] = await db
    .insert(schema.familyShareLinks)
    .values({
      patientUserId,
      label: input.label,
      recipientName: input.recipientName ?? null,
      tokenHash,
      visibleSections: Array.from(new Set(input.visibleSections)),
      expiresAt,
    })
    .returning();

  return serializeShareLink(created, rawToken);
}

export async function revokePatientShareLink(
  patientUserId: string,
  shareLinkId: string
): Promise<FamilyShareLink> {
  const db = getDb();
  const now = new Date();

  const [updated] = await db
    .update(schema.familyShareLinks)
    .set({ revokedAt: now })
    .where(
      and(
        eq(schema.familyShareLinks.id, shareLinkId),
        eq(schema.familyShareLinks.patientUserId, patientUserId)
      )
    )
    .returning();

  if (!updated) {
    throw new NotFoundError("Share link not found");
  }

  await db
    .update(schema.familyGuestMembers)
    .set({ revokedAt: now })
    .where(eq(schema.familyGuestMembers.shareLinkId, shareLinkId));

  return serializeShareLink(updated);
}

/**
 * Read-only invite preview safe for WhatsApp / social link unfurlers.
 * NEVER consumes, redeems, or mutates invite counts or guest sessions.
 */
export async function previewFamilyInvite(
  rawToken: string
): Promise<FamilyInvitePreview> {
  const db = getDb();
  const tokenHash = hashSecretToken(rawToken);

  const [link] = await db
    .select()
    .from(schema.familyShareLinks)
    .where(eq(schema.familyShareLinks.tokenHash, tokenHash))
    .limit(1);

  if (!link) {
    return {
      valid: false,
      status: "invalid",
      patientDisplayName: null,
      recipientName: null,
      visibleSections: [],
      expiresAt: null,
      requiresRedemption: true,
    };
  }

  const status = resolveLinkStatus(link);
  if (status !== "active") {
    return {
      valid: false,
      status,
      patientDisplayName: null,
      recipientName: null,
      visibleSections: [],
      expiresAt: link.expiresAt.toISOString(),
      requiresRedemption: true,
    };
  }

  const [profile] = await db
    .select({ preferredName: schema.patientProfiles.preferredName })
    .from(schema.patientProfiles)
    .where(eq(schema.patientProfiles.userId, link.patientUserId))
    .limit(1);

  return {
    valid: true,
    status: "active",
    patientDisplayName: profile?.preferredName ?? "Your loved one",
    recipientName: link.recipientName,
    visibleSections: link.visibleSections ?? [],
    expiresAt: link.expiresAt.toISOString(),
    requiresRedemption: true,
  };
}

async function resolveActiveGuestSessionFromRequest(
  request: Request
): Promise<typeof schema.familyGuestSessions.$inferSelect | null> {
  const cookieVal = extractCookieFromRequest(request, FAMILY_COOKIE_NAME);
  if (!cookieVal) return null;

  const rawSessionToken = verifySignedGuestSessionCookie(cookieVal);
  if (!rawSessionToken) return null;

  const sessionHash = hashSecretToken(rawSessionToken);
  const db = getDb();
  const [session] = await db
    .select()
    .from(schema.familyGuestSessions)
    .where(eq(schema.familyGuestSessions.sessionTokenHash, sessionHash))
    .limit(1);

  if (!session || session.expiresAt.getTime() <= Date.now()) {
    return null;
  }

  return session;
}

/**
 * Explicit POST redemption of a share link into a guest browser session.
 * Supports redeeming multiple share links (e.g., multiple family members / patients)
 * into the exact same guest session cookie so all show up on /family.
 */
export async function redeemFamilyInvite(
  request: Request,
  input: RedeemFamilyInviteInput
): Promise<{
  dashboard: FamilyDashboardResponse;
  setCookieHeader?: string;
}> {
  const db = getDb();
  const tokenHash = hashSecretToken(input.token);

  const [link] = await db
    .select()
    .from(schema.familyShareLinks)
    .where(eq(schema.familyShareLinks.tokenHash, tokenHash))
    .limit(1);

  if (!link) {
    throw new NotFoundError("This family invitation link is invalid");
  }

  const status = resolveLinkStatus(link);
  if (status === "revoked") {
    throw new ForbiddenError("This family share link has been revoked by the patient");
  }
  if (status === "expired") {
    throw new ForbiddenError("This family share link has expired");
  }

  let guestSession = await resolveActiveGuestSessionFromRequest(request);
  let setCookieHeader: string | undefined;

  if (!guestSession) {
    const rawSessionToken = generateSecureToken();
    const sessionTokenHash = hashSecretToken(rawSessionToken);
    const expiresAt = new Date(Date.now() + GUEST_SESSION_TTL_MS);
    const ua = request.headers.get("user-agent") ?? "";
    const userAgentHash = ua ? hashSecretToken(ua).slice(0, 32) : null;

    const [createdSession] = await db
      .insert(schema.familyGuestSessions)
      .values({
        sessionTokenHash,
        guestName: input.guestName ?? link.recipientName ?? "Family Guest",
        userAgentHash,
        expiresAt,
      })
      .returning();

    guestSession = createdSession;
    setCookieHeader = buildFamilySessionSetCookieHeader(
      signGuestSessionToken(rawSessionToken),
      expiresAt
    );
  } else if (input.guestName && input.guestName !== guestSession.guestName) {
    const [updatedSession] = await db
      .update(schema.familyGuestSessions)
      .set({ guestName: input.guestName, lastSeenAt: new Date() })
      .where(eq(schema.familyGuestSessions.id, guestSession.id))
      .returning();
    guestSession = updatedSession;
  }

  // Upsert membership linking this guest browser session to this share link
  const [existingMembership] = await db
    .select()
    .from(schema.familyGuestMembers)
    .where(
      and(
        eq(schema.familyGuestMembers.guestSessionId, guestSession.id),
        eq(schema.familyGuestMembers.shareLinkId, link.id)
      )
    )
    .limit(1);

  if (!existingMembership) {
    await db.insert(schema.familyGuestMembers).values({
      guestSessionId: guestSession.id,
      shareLinkId: link.id,
      patientUserId: link.patientUserId,
      guestDisplayName: input.guestName ?? link.recipientName ?? guestSession.guestName,
    });

    await db
      .update(schema.familyShareLinks)
      .set({
        redeemedCount: sql`${schema.familyShareLinks.redeemedCount} + 1`,
      })
      .where(eq(schema.familyShareLinks.id, link.id));
  }

  const dashboard = await buildFamilyDashboardForSession(guestSession);
  return { dashboard, setCookieHeader };
}

/**
 * Builds a strictly read-only, section-filtered summary for a single patient.
 * SECURITY BOUNDARY:
 * - Never queries or returns `agent_messages` (private conversations)
 * - Never returns `audio_recordings` or `playbackUrl` (raw recordings)
 * - Only populates sections explicitly granted in `visibleSections`
 */
async function buildFilteredPatientSummary(params: {
  membershipId: string;
  shareLinkId: string;
  patientUserId: string;
  visibleSections: FamilyVisibleSection[];
  expiresAt: Date;
}): Promise<FamilyPatientSummary> {
  const db = getDb();
  const allowed = new Set<FamilyVisibleSection>(params.visibleSections);
  const today = getTodayIsoDate();

  const [profileRow] = await db
    .select({
      preferredName: schema.patientProfiles.preferredName,
      timezone: schema.patientProfiles.timezone,
      updatedAt: schema.patientProfiles.updatedAt,
    })
    .from(schema.patientProfiles)
    .where(eq(schema.patientProfiles.userId, params.patientUserId))
    .limit(1);

  const needsTasks = allowed.has("overview") || allowed.has("routine");
  const todayTasks = needsTasks
    ? await listRoutineTasks(params.patientUserId, today)
    : [];

  let overview: FamilyPatientSummary["overview"] = null;
  if (allowed.has("overview")) {
    const [latestCheckIn] = await db
      .select({
        slot: schema.dailyCheckIns.slot,
        checkInDate: schema.dailyCheckIns.checkInDate,
        mood: schema.dailyCheckIns.mood,
      })
      .from(schema.dailyCheckIns)
      .where(eq(schema.dailyCheckIns.userId, params.patientUserId))
      .orderBy(desc(schema.dailyCheckIns.createdAt))
      .limit(1);

    const nextPendingCheckIn = todayTasks.find(
      (t) => !t.completed && t.category === "check_in"
    );

    overview = {
      dailyTasksCompleted: todayTasks.filter((t) => t.completed).length,
      dailyTasksTotal: todayTasks.length,
      latestCheckInStatus: latestCheckIn
        ? `Completed ${latestCheckIn.slot} check-in on ${latestCheckIn.checkInDate}${latestCheckIn.mood ? ` (feeling ${latestCheckIn.mood})` : ""}`
        : null,
      nextCheckInLabel: nextPendingCheckIn
        ? `${nextPendingCheckIn.title} at ${nextPendingCheckIn.scheduledLabel}`
        : null,
    };
  }

  let vitals: FamilyPatientSummary["vitals"] = null;
  if (allowed.has("vitals")) {
    const charts = await getHealthCharts(params.patientUserId, "7d");
    vitals = {
      latestBloodPressure: charts.bloodPressure.latest,
      latestHeartRateBpm: charts.heartRate.latest,
      latestSleepFormatted: charts.sleep.latestFormatted,
      latestSleepMinutes: charts.sleep.latestMinutes,
      latestSteps: charts.steps.latest,
      sevenDayBloodPressure: charts.bloodPressure.points,
      sevenDaySleepMinutes: charts.sleep.points,
      sevenDaySteps: charts.steps.points,
    };
  }

  const routine: FamilyPatientSummary["routine"] = allowed.has("routine")
    ? todayTasks.map((t) => ({
        id: t.id,
        title: t.title,
        scheduledLabel: t.scheduledLabel,
        completed: t.completed,
        category: t.category,
      }))
    : null;

  let appointments: FamilyPatientSummary["appointments"] = null;
  if (allowed.has("appointments")) {
    const [nextAppt] = await db
      .select()
      .from(schema.appointments)
      .where(
        and(
          eq(schema.appointments.userId, params.patientUserId),
          eq(schema.appointments.status, "upcoming")
        )
      )
      .orderBy(asc(schema.appointments.scheduledAt))
      .limit(1);

    if (nextAppt) {
      const prepTasks = await db
        .select({ completed: schema.appointmentPrepTasks.completed })
        .from(schema.appointmentPrepTasks)
        .where(eq(schema.appointmentPrepTasks.appointmentId, nextAppt.id));

      appointments = {
        nextAppointment: {
          id: nextAppt.id,
          specialty: nextAppt.specialty,
          doctorName: nextAppt.doctorName,
          location: nextAppt.location,
          scheduledAt: nextAppt.scheduledAt.toISOString(),
          checklistCompleted: prepTasks.filter((t) => t.completed).length,
          checklistTotal: prepTasks.length,
        },
      };
    } else {
      appointments = { nextAppointment: null };
    }
  }

  let visitSummaries: FamilyPatientSummary["visitSummaries"] = null;
  if (allowed.has("visit_summaries")) {
    // Only expose active/archived summarized consultations — NEVER raw audio or transcripts
    const [latestConsult] = await db
      .select()
      .from(schema.consultations)
      .where(
        and(
          eq(schema.consultations.userId, params.patientUserId),
          eq(schema.consultations.status, "active")
        )
      )
      .orderBy(desc(schema.consultations.recordedAt))
      .limit(1);

    if (latestConsult) {
      const reviews = await db
        .select({ checklist: schema.medicationReviews.checklist })
        .from(schema.medicationReviews)
        .where(eq(schema.medicationReviews.consultationId, latestConsult.id));

      const allChecklist = reviews.flatMap((r) => r.checklist ?? []);

      visitSummaries = {
        latestVisit: {
          id: latestConsult.id,
          title: latestConsult.title,
          doctorName: latestConsult.doctorName,
          recordedAt: latestConsult.recordedAt.toISOString(),
          summary: latestConsult.summary,
          highlights: (latestConsult.highlights ?? []).map((h) => ({
            timestampLabel: h.timestampLabel,
            title: h.title,
          })),
          reviewChecklistCompleted: allChecklist.filter((c) => c.completed).length,
          reviewChecklistTotal: allChecklist.length,
        },
      };
    } else {
      visitSummaries = { latestVisit: null };
    }
  }

  let medications: FamilyPatientSummary["medications"] = null;
  if (allowed.has("medications")) {
    const medRows = await db
      .select()
      .from(schema.medications)
      .where(
        and(
          eq(schema.medications.userId, params.patientUserId),
          eq(schema.medications.status, "active")
        )
      )
      .orderBy(asc(schema.medications.name));

    medications = medRows.map((m) => ({
      id: m.id,
      name: m.name,
      dosage: m.dosage,
      frequency: m.frequency,
      status: m.status,
      confirmedByClinician: m.confirmedByClinician,
    }));
  }

  return {
    membershipId: params.membershipId,
    shareLinkId: params.shareLinkId,
    patientDisplayName: profileRow?.preferredName ?? "Patient",
    timezone: profileRow?.timezone ?? "UTC",
    visibleSections: params.visibleSections,
    expiresAt: params.expiresAt.toISOString(),
    lastUpdatedAt: (profileRow?.updatedAt ?? new Date()).toISOString(),
    overview,
    vitals,
    routine,
    appointments,
    visitSummaries,
    medications,
  };
}

export async function buildFamilyDashboardForSession(
  guestSession: typeof schema.familyGuestSessions.$inferSelect
): Promise<FamilyDashboardResponse> {
  const db = getDb();

  await db
    .update(schema.familyGuestSessions)
    .set({ lastSeenAt: new Date() })
    .where(eq(schema.familyGuestSessions.id, guestSession.id));

  const memberships = await db
    .select({
      membershipId: schema.familyGuestMembers.id,
      shareLinkId: schema.familyShareLinks.id,
      patientUserId: schema.familyShareLinks.patientUserId,
      visibleSections: schema.familyShareLinks.visibleSections,
      expiresAt: schema.familyShareLinks.expiresAt,
      linkRevokedAt: schema.familyShareLinks.revokedAt,
      memberRevokedAt: schema.familyGuestMembers.revokedAt,
    })
    .from(schema.familyGuestMembers)
    .innerJoin(
      schema.familyShareLinks,
      eq(schema.familyGuestMembers.shareLinkId, schema.familyShareLinks.id)
    )
    .where(
      and(
        eq(schema.familyGuestMembers.guestSessionId, guestSession.id),
        isNull(schema.familyGuestMembers.revokedAt),
        isNull(schema.familyShareLinks.revokedAt)
      )
    )
    .orderBy(asc(schema.familyGuestMembers.redeemedAt));

  const now = Date.now();
  const activeMemberships = memberships.filter(
    (m) => m.expiresAt.getTime() > now && !m.linkRevokedAt && !m.memberRevokedAt
  );

  const patients = await Promise.all(
    activeMemberships.map((m) =>
      buildFilteredPatientSummary({
        membershipId: m.membershipId,
        shareLinkId: m.shareLinkId,
        patientUserId: m.patientUserId,
        visibleSections: m.visibleSections ?? [],
        expiresAt: m.expiresAt,
      })
    )
  );

  return {
    guestSession: {
      id: guestSession.id,
      guestName: guestSession.guestName,
      linkedPatientsCount: patients.length,
    },
    patients,
    pollingIntervalMs: FAMILY_POLLING_INTERVAL_MS,
    generatedAt: new Date().toISOString(),
  };
}

export async function getFamilyDashboardFromRequest(
  request: Request
): Promise<FamilyDashboardResponse> {
  const guestSession = await resolveActiveGuestSessionFromRequest(request);
  if (!guestSession) {
    throw new UnauthorizedError(
      "No active family monitoring session. Please open and accept a shared invitation link."
    );
  }
  return buildFamilyDashboardForSession(guestSession);
}

/**
 * Safe read-only Q&A for family members (e.g., "How did Alice sleep?").
 * Strictly grounded ONLY in the approved summary fields visible to this guest membership.
 * Never reads private conversations, raw recordings, or unshared sections.
 */
export async function answerFamilySummaryQuestion(
  request: Request,
  membershipId: string,
  question: string
): Promise<{
  answer: string;
  approvedSectionsUsed: FamilyVisibleSection[];
}> {
  const dashboard = await getFamilyDashboardFromRequest(request);
  const patient = dashboard.patients.find((p) => p.membershipId === membershipId);

  if (!patient) {
    throw new ForbiddenError(
      "You do not have active access to this patient's shared summary."
    );
  }

  const lower = question.toLowerCase();
  const sectionsUsed: FamilyVisibleSection[] = [];

  if (lower.includes("sleep")) {
    if (!patient.vitals) {
      return {
        answer: `${patient.patientDisplayName} has not shared sleep or vitals data on this link.`,
        approvedSectionsUsed: [],
      };
    }
    sectionsUsed.push("vitals");
    return {
      answer: patient.vitals.latestSleepFormatted
        ? `${patient.patientDisplayName} logged ${patient.vitals.latestSleepFormatted} of sleep on the latest check-in.`
        : `No sleep duration has been logged recently for ${patient.patientDisplayName}.`,
      approvedSectionsUsed: sectionsUsed,
    };
  }

  if (lower.includes("blood pressure") || lower.includes("bp") || lower.includes("heart")) {
    if (!patient.vitals) {
      return {
        answer: `${patient.patientDisplayName} has not shared vitals on this link.`,
        approvedSectionsUsed: [],
      };
    }
    sectionsUsed.push("vitals");
    const bp = patient.vitals.latestBloodPressure;
    const hr = patient.vitals.latestHeartRateBpm;
    const parts: string[] = [];
    if (bp) parts.push(`blood pressure was ${bp.systolic}/${bp.diastolic} mmHg`);
    if (hr) parts.push(`heart rate was ${hr} bpm`);
    return {
      answer: parts.length
        ? `${patient.patientDisplayName}'s latest ${parts.join(" and ")}.`
        : `No recent blood pressure or heart rate measurements are available.`,
      approvedSectionsUsed: sectionsUsed,
    };
  }

  if (lower.includes("appointment") || lower.includes("doctor") || lower.includes("visit")) {
    if (!patient.appointments) {
      return {
        answer: `${patient.patientDisplayName} has not shared appointment details on this link.`,
        approvedSectionsUsed: [],
      };
    }
    sectionsUsed.push("appointments");
    const next = patient.appointments.nextAppointment;
    return {
      answer: next
        ? `${patient.patientDisplayName}'s next appointment is ${next.specialty} with ${next.doctorName} (${next.checklistCompleted}/${next.checklistTotal} preparation tasks done).`
        : `${patient.patientDisplayName} currently has no upcoming appointments shared.`,
      approvedSectionsUsed: sectionsUsed,
    };
  }

  if (lower.includes("routine") || lower.includes("task") || lower.includes("check-in")) {
    if (!patient.overview && !patient.routine) {
      return {
        answer: `${patient.patientDisplayName} has not shared daily routine updates on this link.`,
        approvedSectionsUsed: [],
      };
    }
    if (patient.overview) sectionsUsed.push("overview");
    if (patient.routine) sectionsUsed.push("routine");
    const done = patient.overview?.dailyTasksCompleted ?? patient.routine?.filter((r) => r.completed).length ?? 0;
    const total = patient.overview?.dailyTasksTotal ?? patient.routine?.length ?? 0;
    return {
      answer: `${patient.patientDisplayName} has completed ${done} of ${total} daily tasks today.${patient.overview?.nextCheckInLabel ? ` Next up: ${patient.overview.nextCheckInLabel}.` : ""}`,
      approvedSectionsUsed: sectionsUsed,
    };
  }

  // General approved summary fallback — strictly limited to approved fields
  const highlights: string[] = [];
  if (patient.overview) {
    sectionsUsed.push("overview");
    highlights.push(
      `${patient.overview.dailyTasksCompleted}/${patient.overview.dailyTasksTotal} daily tasks completed`
    );
  }
  if (patient.vitals?.latestSleepFormatted) {
    sectionsUsed.push("vitals");
    highlights.push(`latest sleep ${patient.vitals.latestSleepFormatted}`);
  }
  if (patient.appointments?.nextAppointment) {
    sectionsUsed.push("appointments");
    highlights.push(
      `next visit: ${patient.appointments.nextAppointment.specialty} with ${patient.appointments.nextAppointment.doctorName}`
    );
  }

  return {
    answer:
      highlights.length > 0
        ? `Here is ${patient.patientDisplayName}'s approved summary: ${highlights.join("; ")}. Private conversations and raw recordings are never shared.`
        : `Only limited read-only summary data is currently available for ${patient.patientDisplayName}.`,
    approvedSectionsUsed: sectionsUsed,
  };
}
