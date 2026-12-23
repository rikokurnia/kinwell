import { and, desc, eq, gte } from "drizzle-orm";
import type {
  AgentId,
  ConfirmationStatus,
  DataSource,
} from "@/contracts/common";
import type {
  SharedMemoryCategory,
  SharedMemoryEntry,
} from "@/contracts/agents";
import { getDb, schema } from "@/db";

export function serializeSharedMemory(
  row: typeof schema.sharedMemories.$inferSelect
): SharedMemoryEntry {
  return {
    id: row.id,
    userId: row.userId,
    sourceAgentId: row.sourceAgentId,
    targetAgentIds: row.targetAgentIds ?? [],
    category: row.category as SharedMemoryCategory,
    title: row.title,
    summary: row.summary,
    dataSource: row.dataSource as DataSource,
    confirmationStatus: row.confirmationStatus as ConfirmationStatus,
    sourceRecordType: row.sourceRecordType,
    sourceRecordId: row.sourceRecordId,
    severity: (row.severity as "low" | "medium" | "high") ?? "low",
    metadata: row.metadata ?? null,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export interface CreateSharedMemoryInput {
  userId: string;
  sourceAgentId: AgentId;
  targetAgentIds: AgentId[];
  category: SharedMemoryCategory;
  title: string;
  summary: string;
  dataSource: DataSource;
  confirmationStatus: ConfirmationStatus;
  sourceRecordType?: string;
  sourceRecordId?: string;
  severity?: "low" | "medium" | "high";
  metadata?: Record<string, unknown>;
}

export async function recordSharedMemory(
  input: CreateSharedMemoryInput
): Promise<SharedMemoryEntry> {
  const db = getDb();
  const [created] = await db
    .insert(schema.sharedMemories)
    .values({
      userId: input.userId,
      sourceAgentId: input.sourceAgentId,
      targetAgentIds: input.targetAgentIds,
      category: input.category,
      title: input.title,
      summary: input.summary,
      dataSource: input.dataSource,
      confirmationStatus: input.confirmationStatus,
      sourceRecordType: input.sourceRecordType ?? null,
      sourceRecordId: input.sourceRecordId ?? null,
      severity: input.severity ?? "low",
      metadata: input.metadata ?? null,
      isActive: true,
    })
    .returning();

  return serializeSharedMemory(created);
}

export async function listSharedMemories(
  userId: string,
  options?: {
    targetAgentId?: AgentId;
    category?: SharedMemoryCategory;
    activeOnly?: boolean;
    limit?: number;
  }
): Promise<SharedMemoryEntry[]> {
  const db = getDb();
  const conditions = [eq(schema.sharedMemories.userId, userId)];
  if (options?.activeOnly !== false) {
    conditions.push(eq(schema.sharedMemories.isActive, true));
  }
  if (options?.category) {
    conditions.push(eq(schema.sharedMemories.category, options.category));
  }

  const rows = await db
    .select()
    .from(schema.sharedMemories)
    .where(and(...conditions))
    .orderBy(desc(schema.sharedMemories.createdAt))
    .limit(options?.limit ?? 30);

  const filtered = options?.targetAgentId
    ? rows.filter((row) =>
        (row.targetAgentIds ?? []).includes(options.targetAgentId!)
      )
    : rows;

  return filtered.map(serializeSharedMemory);
}

export interface AuthorizedPatientContext {
  profile: {
    preferredName: string;
    fullName: string;
    dateOfBirth: string | null;
    timezone: string;
    existingConditions: string[];
    healthPreferences: Record<string, unknown>;
  } | null;
  activeMedications: Array<{
    id: string;
    name: string;
    dosage: string | null;
    frequency: string | null;
    status: string;
    source: string;
    confirmedByClinician: boolean;
  }>;
  allergies: Array<{
    allergen: string;
    reaction: string | null;
    severity: string;
  }>;
  activeCarePlan: {
    id: string;
    title: string;
    summary: string;
    confirmedByPatient: boolean;
    instructions: Array<{
      id: string;
      text: string;
      category: string;
      dataSource: string;
      confirmationStatus: string;
    }>;
  } | null;
  upcomingAppointments: Array<{
    id: string;
    specialty: string;
    doctorName: string;
    location: string | null;
    scheduledAt: string;
  }>;
  recentCheckIns: Array<{
    id: string;
    checkInDate: string;
    slot: string;
    mood: string | null;
    symptoms: Array<{ name: string; severity: number; recurring?: boolean; timeOfDay?: string }>;
    notes: string | null;
  }>;
  recentVitals: Array<{
    type: string;
    systolic: number | null;
    diastolic: number | null;
    numericValue: number | null;
    unit: string;
    measuredAt: string;
  }>;
  recentConsultations: Array<{
    id: string;
    title: string;
    doctorName: string | null;
    recordedAt: string;
    status: string;
    summary: string | null;
  }>;
  sharedMemories: SharedMemoryEntry[];
}

/**
 * Loads the authorized patient context scoped strictly to `userId`.
 * All three agents (Milo, Luna, Nori) read from this unified context
 * so observations flow cleanly while preserving source attribution and confirmation status.
 */
export async function buildAuthorizedPatientContext(
  userId: string,
  forAgent?: AgentId
): Promise<AuthorizedPatientContext> {
  const db = getDb();
  const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);

  const [
    profileRows,
    medRows,
    allergyRows,
    activePlanRows,
    apptRows,
    checkInRows,
    vitalRows,
    consultRows,
    memoryRows,
  ] = await Promise.all([
    db
      .select()
      .from(schema.patientProfiles)
      .where(eq(schema.patientProfiles.userId, userId))
      .limit(1),
    db
      .select()
      .from(schema.medications)
      .where(
        and(
          eq(schema.medications.userId, userId),
          eq(schema.medications.status, "active")
        )
      )
      .orderBy(desc(schema.medications.updatedAt)),
    db
      .select()
      .from(schema.allergies)
      .where(eq(schema.allergies.userId, userId)),
    db
      .select()
      .from(schema.carePlans)
      .where(
        and(
          eq(schema.carePlans.userId, userId),
          eq(schema.carePlans.status, "active")
        )
      )
      .limit(1),
    db
      .select()
      .from(schema.appointments)
      .where(
        and(
          eq(schema.appointments.userId, userId),
          eq(schema.appointments.status, "upcoming")
        )
      )
      .orderBy(schema.appointments.scheduledAt)
      .limit(5),
    db
      .select()
      .from(schema.dailyCheckIns)
      .where(eq(schema.dailyCheckIns.userId, userId))
      .orderBy(desc(schema.dailyCheckIns.createdAt))
      .limit(7),
    db
      .select()
      .from(schema.healthMeasurements)
      .where(
        and(
          eq(schema.healthMeasurements.userId, userId),
          gte(schema.healthMeasurements.measuredAt, fourteenDaysAgo)
        )
      )
      .orderBy(desc(schema.healthMeasurements.measuredAt))
      .limit(20),
    db
      .select()
      .from(schema.consultations)
      .where(eq(schema.consultations.userId, userId))
      .orderBy(desc(schema.consultations.recordedAt))
      .limit(3),
    listSharedMemories(userId, {
      targetAgentId: forAgent,
      activeOnly: true,
      limit: 15,
    }),
  ]);

  const profileRow = profileRows[0];
  const activePlan = activePlanRows[0];

  return {
    profile: profileRow
      ? {
          preferredName: profileRow.preferredName,
          fullName: profileRow.fullName,
          dateOfBirth: profileRow.dateOfBirth,
          timezone: profileRow.timezone,
          existingConditions: profileRow.existingConditions ?? [],
          healthPreferences: (profileRow.healthPreferences ?? {}) as Record<
            string,
            unknown
          >,
        }
      : null,
    activeMedications: medRows.map((m) => ({
      id: m.id,
      name: m.name,
      dosage: m.dosage,
      frequency: m.frequency,
      status: m.status,
      source: m.source,
      confirmedByClinician: m.confirmedByClinician,
    })),
    allergies: allergyRows.map((a) => ({
      allergen: a.allergen,
      reaction: a.reaction,
      severity: a.severity,
    })),
    activeCarePlan: activePlan
      ? {
          id: activePlan.id,
          title: activePlan.title,
          summary: activePlan.summary,
          confirmedByPatient: activePlan.confirmedByPatient,
          instructions: activePlan.instructions ?? [],
        }
      : null,
    upcomingAppointments: apptRows.map((a) => ({
      id: a.id,
      specialty: a.specialty,
      doctorName: a.doctorName,
      location: a.location,
      scheduledAt: a.scheduledAt.toISOString(),
    })),
    recentCheckIns: checkInRows.map((c) => ({
      id: c.id,
      checkInDate: c.checkInDate,
      slot: c.slot,
      mood: c.mood,
      symptoms: c.symptoms ?? [],
      notes: c.notes,
    })),
    recentVitals: vitalRows.map((v) => ({
      type: v.type,
      systolic: v.systolic,
      diastolic: v.diastolic,
      numericValue: v.numericValue,
      unit: v.unit,
      measuredAt: v.measuredAt.toISOString(),
    })),
    recentConsultations: consultRows.map((c) => ({
      id: c.id,
      title: c.title,
      doctorName: c.doctorName,
      recordedAt: c.recordedAt.toISOString(),
      status: c.status,
      summary: c.summary,
    })),
    sharedMemories: memoryRows,
  };
}

export function formatPatientContextForPrompt(
  ctx: AuthorizedPatientContext
): string {
  const lines: string[] = [];

  if (ctx.profile) {
    lines.push(
      `Patient: ${ctx.profile.preferredName} (${ctx.profile.fullName}), DOB: ${ctx.profile.dateOfBirth ?? "not provided"}, Timezone: ${ctx.profile.timezone}`
    );
    lines.push(
      `Existing Conditions: ${ctx.profile.existingConditions.length ? ctx.profile.existingConditions.join(", ") : "None listed"}`
    );
  }

  lines.push(
    `Allergies: ${ctx.allergies.length ? ctx.allergies.map((a) => `${a.allergen} (${a.severity}${a.reaction ? `, ${a.reaction}` : ""})`).join("; ") : "None listed"}`
  );

  lines.push(
    `Active Medications: ${
      ctx.activeMedications.length
        ? ctx.activeMedications
            .map(
              (m) =>
                `${m.name}${m.dosage ? ` ${m.dosage}` : ""}${m.frequency ? ` (${m.frequency})` : ""} [source=${m.source}, clinicianConfirmed=${m.confirmedByClinician}]`
            )
            .join("; ")
        : "None listed"
    }`
  );

  if (ctx.activeCarePlan) {
    lines.push(
      `Active Care Plan: "${ctx.activeCarePlan.title}" (patientConfirmed=${ctx.activeCarePlan.confirmedByPatient}) — ${ctx.activeCarePlan.summary}`
    );
  }

  if (ctx.upcomingAppointments.length) {
    lines.push(
      `Upcoming Appointments: ${ctx.upcomingAppointments
        .map((a) => `${a.specialty} with ${a.doctorName} on ${a.scheduledAt}${a.location ? ` (${a.location})` : ""}`)
        .join("; ")}`
    );
  }

  if (ctx.recentCheckIns.length) {
    const symptomLines = ctx.recentCheckIns
      .filter((c) => c.symptoms.length > 0 || c.notes)
      .slice(0, 5)
      .map(
        (c) =>
          `${c.checkInDate} (${c.slot}): symptoms=[${c.symptoms
            .map((s) => `${s.name} sev:${s.severity}/5${s.recurring ? " recurring" : ""}${s.timeOfDay ? ` ${s.timeOfDay}` : ""}`)
            .join(", ")}]${c.notes ? ` notes="${c.notes}"` : ""}`
      );
    if (symptomLines.length) {
      lines.push(`Recent Nori Check-ins:\n  - ${symptomLines.join("\n  - ")}`);
    }
  }

  if (ctx.sharedMemories.length) {
    lines.push(
      `Shared Cross-Agent Memory (distinguish AI suggestions from doctor-confirmed instructions):\n${ctx.sharedMemories
        .slice(0, 8)
        .map(
          (m) =>
            `  - [${m.sourceAgentId.toUpperCase()} -> ${m.targetAgentIds.join(",")}] (${m.category}, source=${m.dataSource}, status=${m.confirmationStatus}): ${m.title} — ${m.summary}`
        )
        .join("\n")}`
    );
  }

  return lines.join("\n");
}
