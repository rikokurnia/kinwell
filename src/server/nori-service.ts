import { and, asc, desc, eq, gte } from "drizzle-orm";
import type {
  ChartRange,
  CreateDailyCheckInInput,
  CreateHealthMeasurementInput,
  CreateRoutineTaskInput,
  DailyCheckIn,
  HealthChartsResponse,
  HealthMeasurement,
  MeasurementType,
  NoriDashboard,
  RoutineTask,
  UpdateRoutineTaskInput,
} from "@/contracts/nori";
import { getDb, schema } from "@/db";
import { recordSharedMemory } from "./context-hub";
import { NotFoundError } from "./http";

const DEFAULT_UNITS: Record<MeasurementType, string> = {
  blood_pressure: "mmHg",
  heart_rate: "bpm",
  sleep: "minutes",
  steps: "steps",
  weight: "kg",
  blood_glucose: "mg/dL",
};

export function formatMinutesAsSleep(minutes: number | null): string | null {
  if (minutes == null || !Number.isFinite(minutes)) return null;
  const hrs = Math.floor(minutes / 60);
  const mins = Math.round(minutes % 60);
  return `${hrs}h ${mins}m`;
}

export function formatTimeLabel(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = Number(mStr ?? 0);
  if (!Number.isFinite(h)) return hhmm;
  const suffix = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${hour12} ${suffix}` : `${hour12}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function serializeCheckIn(
  row: typeof schema.dailyCheckIns.$inferSelect
): DailyCheckIn {
  return {
    id: row.id,
    userId: row.userId,
    checkInDate: row.checkInDate,
    slot: row.slot as DailyCheckIn["slot"],
    inputMode: row.inputMode as DailyCheckIn["inputMode"],
    mood: row.mood as DailyCheckIn["mood"],
    energyLevel: row.energyLevel,
    symptoms: row.symptoms ?? [],
    summary: row.summary,
    notes: row.notes,
    audioRecordingId: row.audioRecordingId,
    sharedWithMilo: row.sharedWithMilo,
    createdAt: row.createdAt.toISOString(),
  };
}

function serializeMeasurement(
  row: typeof schema.healthMeasurements.$inferSelect
): HealthMeasurement {
  return {
    id: row.id,
    userId: row.userId,
    checkInId: row.checkInId,
    measuredAt: row.measuredAt.toISOString(),
    type: row.type as MeasurementType,
    systolic: row.systolic,
    diastolic: row.diastolic,
    numericValue: row.numericValue,
    unit: row.unit,
    source: row.source as HealthMeasurement["source"],
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
  };
}

function serializeRoutineTask(
  row: typeof schema.routineTasks.$inferSelect
): RoutineTask {
  return {
    id: row.id,
    userId: row.userId,
    carePlanId: row.carePlanId,
    medicationId: row.medicationId,
    title: row.title,
    category: row.category as RoutineTask["category"],
    scheduledDate: row.scheduledDate,
    scheduledTime: row.scheduledTime,
    scheduledLabel: row.scheduledLabel,
    completed: row.completed,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    dataSource: row.dataSource as RoutineTask["dataSource"],
    confirmationStatus:
      row.confirmationStatus as RoutineTask["confirmationStatus"],
    isRecurring: row.isRecurring,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listDailyCheckIns(
  userId: string,
  limit = 14
): Promise<DailyCheckIn[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.dailyCheckIns)
    .where(eq(schema.dailyCheckIns.userId, userId))
    .orderBy(desc(schema.dailyCheckIns.createdAt))
    .limit(limit);
  return rows.map(serializeCheckIn);
}

/**
 * Records a daily check-in (voice or text), saves attached measurements,
 * and shares recurring or notable symptoms into cross-agent shared memory for Milo & Luna.
 * If an upcoming appointment exists, Milo can automatically surface it as an unconfirmed doctor question.
 */
export async function createDailyCheckIn(
  userId: string,
  input: CreateDailyCheckInInput
): Promise<{
  checkIn: DailyCheckIn;
  measurements: HealthMeasurement[];
  sharedObservationsCount: number;
}> {
  const db = getDb();
  const checkInDate = input.checkInDate ?? getTodayIsoDate();

  const notableSymptoms = input.symptoms.filter(
    (s) => s.recurring || s.severity >= 3
  );
  const summaryParts: string[] = [];
  if (input.mood) summaryParts.push(`Mood: ${input.mood}`);
  if (input.symptoms.length > 0) {
    summaryParts.push(
      `Symptoms: ${input.symptoms
        .map((s) => `${s.name} (${s.severity}/5${s.recurring ? ", recurring" : ""})`)
        .join(", ")}`
    );
  }
  if (input.notes) summaryParts.push(input.notes);

  const [createdCheckIn] = await db
    .insert(schema.dailyCheckIns)
    .values({
      userId,
      checkInDate,
      slot: input.slot,
      inputMode: input.inputMode,
      mood: input.mood ?? null,
      energyLevel: input.energyLevel ?? null,
      symptoms: input.symptoms,
      summary: summaryParts.join(" — ") || "Daily check-in completed.",
      notes: input.notes ?? null,
      audioRecordingId: input.audioRecordingId ?? null,
      sharedWithMilo: notableSymptoms.length > 0,
    })
    .returning();

  const createdMeasurements: HealthMeasurement[] = [];
  const now = new Date();

  if (input.measurements) {
    const m = input.measurements;
    const toInsert: Array<typeof schema.healthMeasurements.$inferInsert> = [];

    if (m.systolic != null && m.diastolic != null) {
      toInsert.push({
        userId,
        checkInId: createdCheckIn.id,
        measuredAt: now,
        type: "blood_pressure",
        systolic: m.systolic,
        diastolic: m.diastolic,
        numericValue: m.systolic,
        unit: "mmHg",
        source: "patient_reported",
      });
    }
    if (m.heartRate != null) {
      toInsert.push({
        userId,
        checkInId: createdCheckIn.id,
        measuredAt: now,
        type: "heart_rate",
        numericValue: m.heartRate,
        unit: "bpm",
        source: "patient_reported",
      });
    }
    if (m.sleepMinutes != null) {
      toInsert.push({
        userId,
        checkInId: createdCheckIn.id,
        measuredAt: now,
        type: "sleep",
        numericValue: m.sleepMinutes,
        unit: "minutes",
        source: "patient_reported",
      });
    }
    if (m.steps != null) {
      toInsert.push({
        userId,
        checkInId: createdCheckIn.id,
        measuredAt: now,
        type: "steps",
        numericValue: m.steps,
        unit: "steps",
        source: "patient_reported",
      });
    }

    if (toInsert.length > 0) {
      const inserted = await db
        .insert(schema.healthMeasurements)
        .values(toInsert)
        .returning();
      createdMeasurements.push(...inserted.map(serializeMeasurement));
    }
  }

  let sharedObservationsCount = 0;
  for (const symptom of notableSymptoms) {
    const timePhrase = symptom.timeOfDay ? ` in the ${symptom.timeOfDay}` : "";
    const suggestedQuestion = `Why do I feel ${symptom.name.toLowerCase()}${timePhrase}?`;

    const memory = await recordSharedMemory({
      userId,
      sourceAgentId: "nori",
      targetAgentIds: ["milo", "luna"],
      category: "symptom_observation",
      title: `${symptom.recurring ? "Recurring " : ""}${symptom.name}${timePhrase}`,
      summary: `Patient reported ${symptom.name} (severity ${symptom.severity}/5${symptom.recurring ? ", recurring" : ""})${timePhrase} on ${checkInDate}.${symptom.notes ? ` Notes: ${symptom.notes}` : ""}`,
      dataSource: "patient_reported",
      confirmationStatus: "confirmed_by_patient",
      sourceRecordType: "daily_check_in",
      sourceRecordId: createdCheckIn.id,
      severity: symptom.severity >= 4 ? "high" : "medium",
      metadata: {
        symptomName: symptom.name,
        severity: symptom.severity,
        recurring: symptom.recurring,
        timeOfDay: symptom.timeOfDay ?? null,
        suggestedQuestion,
      },
    });
    sharedObservationsCount++;

    // Proactively attach as an AI-suggested (unconfirmed) question on the patient's next upcoming appointment
    const [nextAppointment] = await db
      .select()
      .from(schema.appointments)
      .where(
        and(
          eq(schema.appointments.userId, userId),
          eq(schema.appointments.status, "upcoming")
        )
      )
      .orderBy(asc(schema.appointments.scheduledAt))
      .limit(1);

    if (nextAppointment) {
      const existingQuestions = await db
        .select({ question: schema.doctorQuestions.question })
        .from(schema.doctorQuestions)
        .where(eq(schema.doctorQuestions.appointmentId, nextAppointment.id));

      const alreadyExists = existingQuestions.some(
        (q) => q.question.toLowerCase() === suggestedQuestion.toLowerCase()
      );

      if (!alreadyExists) {
        await db.insert(schema.doctorQuestions).values({
          appointmentId: nextAppointment.id,
          userId,
          question: suggestedQuestion,
          rationale: `Shared automatically by Nori from your ${checkInDate} check-in.`,
          sourceAgentId: "nori",
          sourceMemoryId: memory.id,
          dataSource: "ai_suggestion",
          confirmationStatus: "unconfirmed",
        });
      }
    }
  }

  return {
    checkIn: serializeCheckIn(createdCheckIn),
    measurements: createdMeasurements,
    sharedObservationsCount,
  };
}

export async function listHealthMeasurements(
  userId: string,
  options?: { type?: MeasurementType; range?: ChartRange }
): Promise<HealthMeasurement[]> {
  const db = getDb();
  const days = options?.range === "30d" ? 30 : options?.range === "14d" ? 14 : 7;
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const conditions = [
    eq(schema.healthMeasurements.userId, userId),
    gte(schema.healthMeasurements.measuredAt, since),
  ];
  if (options?.type) {
    conditions.push(eq(schema.healthMeasurements.type, options.type));
  }

  const rows = await db
    .select()
    .from(schema.healthMeasurements)
    .where(and(...conditions))
    .orderBy(desc(schema.healthMeasurements.measuredAt));

  return rows.map(serializeMeasurement);
}

export async function createHealthMeasurement(
  userId: string,
  input: CreateHealthMeasurementInput
): Promise<HealthMeasurement> {
  const db = getDb();
  const [created] = await db
    .insert(schema.healthMeasurements)
    .values({
      userId,
      measuredAt: input.measuredAt ? new Date(input.measuredAt) : new Date(),
      type: input.type,
      systolic: input.systolic ?? null,
      diastolic: input.diastolic ?? null,
      numericValue:
        input.type === "blood_pressure"
          ? (input.systolic ?? null)
          : (input.numericValue ?? null),
      unit: input.unit ?? DEFAULT_UNITS[input.type],
      source: input.source,
      notes: input.notes ?? null,
    })
    .returning();

  // Share notable elevated blood pressure trend with Milo & Luna
  if (
    input.type === "blood_pressure" &&
    input.systolic != null &&
    input.diastolic != null &&
    (input.systolic >= 140 || input.diastolic >= 90)
  ) {
    await recordSharedMemory({
      userId,
      sourceAgentId: "nori",
      targetAgentIds: ["milo", "luna"],
      category: "vital_trend",
      title: `Elevated blood pressure reading (${input.systolic}/${input.diastolic} mmHg)`,
      summary: `Logged blood pressure of ${input.systolic}/${input.diastolic} mmHg on ${created.measuredAt.toISOString().slice(0, 10)}.`,
      dataSource: input.source,
      confirmationStatus: "confirmed_by_patient",
      sourceRecordType: "health_measurement",
      sourceRecordId: created.id,
      severity: input.systolic >= 160 || input.diastolic >= 100 ? "high" : "medium",
      metadata: {
        systolic: input.systolic,
        diastolic: input.diastolic,
        suggestedQuestion: `My blood pressure was ${input.systolic}/${input.diastolic} mmHg recently — should we adjust my monitoring plan?`,
      },
    });
  }

  return serializeMeasurement(created);
}

export async function getHealthCharts(
  userId: string,
  range: ChartRange = "7d"
): Promise<HealthChartsResponse> {
  const db = getDb();
  const days = range === "30d" ? 30 : range === "14d" ? 14 : 7;
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const rows = await db
    .select()
    .from(schema.healthMeasurements)
    .where(
      and(
        eq(schema.healthMeasurements.userId, userId),
        gte(schema.healthMeasurements.measuredAt, since)
      )
    )
    .orderBy(asc(schema.healthMeasurements.measuredAt));

  const bpByDay = new Map<string, { systolic: number; diastolic: number }>();
  const hrByDay = new Map<string, number>();
  const sleepByDay = new Map<string, number>();
  const stepsByDay = new Map<string, number>();

  let latestBp: { systolic: number; diastolic: number; measuredAt: string } | null = null;
  let latestHr: number | null = null;
  let latestSleep: number | null = null;
  let latestSteps: number | null = null;

  for (const row of rows) {
    const day = row.measuredAt.toISOString().slice(0, 10);
    if (row.type === "blood_pressure" && row.systolic != null && row.diastolic != null) {
      bpByDay.set(day, { systolic: row.systolic, diastolic: row.diastolic });
      latestBp = {
        systolic: row.systolic,
        diastolic: row.diastolic,
        measuredAt: row.measuredAt.toISOString(),
      };
    } else if (row.type === "heart_rate" && row.numericValue != null) {
      const val = Math.round(row.numericValue);
      hrByDay.set(day, val);
      latestHr = val;
    } else if (row.type === "sleep" && row.numericValue != null) {
      const val = Math.round(row.numericValue);
      sleepByDay.set(day, val);
      latestSleep = val;
    } else if (row.type === "steps" && row.numericValue != null) {
      const val = Math.round(row.numericValue);
      stepsByDay.set(day, val);
      latestSteps = val;
    }
  }

  const dayLabel = (isoDate: string) => isoDate.slice(8, 10).replace(/^0/, "");

  return {
    range,
    bloodPressure: {
      latest: latestBp,
      points: Array.from(bpByDay.entries()).map(([date, val]) => ({
        date,
        label: dayLabel(date),
        systolic: val.systolic,
        diastolic: val.diastolic,
      })),
    },
    heartRate: {
      latest: latestHr,
      unit: "bpm",
      points: Array.from(hrByDay.entries()).map(([date, value]) => ({
        date,
        label: dayLabel(date),
        value,
      })),
    },
    sleep: {
      latestMinutes: latestSleep,
      latestFormatted: formatMinutesAsSleep(latestSleep),
      points: Array.from(sleepByDay.entries()).map(([date, minutes]) => ({
        date,
        label: dayLabel(date),
        minutes,
      })),
    },
    steps: {
      latest: latestSteps,
      points: Array.from(stepsByDay.entries()).map(([date, value]) => ({
        date,
        label: dayLabel(date),
        value,
      })),
    },
  };
}

export async function listRoutineTasks(
  userId: string,
  scheduledDate?: string
): Promise<RoutineTask[]> {
  const db = getDb();
  const targetDate = scheduledDate ?? getTodayIsoDate();

  const rows = await db
    .select()
    .from(schema.routineTasks)
    .where(
      and(
        eq(schema.routineTasks.userId, userId),
        eq(schema.routineTasks.scheduledDate, targetDate)
      )
    )
    .orderBy(asc(schema.routineTasks.scheduledTime));

  return rows.map(serializeRoutineTask);
}

export async function createRoutineTask(
  userId: string,
  input: CreateRoutineTaskInput
): Promise<RoutineTask> {
  const db = getDb();
  const scheduledDate = input.scheduledDate ?? getTodayIsoDate();
  const scheduledLabel = input.scheduledLabel ?? formatTimeLabel(input.scheduledTime);

  const [created] = await db
    .insert(schema.routineTasks)
    .values({
      userId,
      carePlanId: input.carePlanId ?? null,
      medicationId: input.medicationId ?? null,
      title: input.title,
      category: input.category,
      scheduledDate,
      scheduledTime: input.scheduledTime,
      scheduledLabel,
      dataSource: input.dataSource,
      confirmationStatus: input.confirmationStatus,
      isRecurring: input.isRecurring,
    })
    .returning();

  return serializeRoutineTask(created);
}

export async function updateRoutineTask(
  userId: string,
  taskId: string,
  input: UpdateRoutineTaskInput
): Promise<RoutineTask> {
  const db = getDb();
  const [updated] = await db
    .update(schema.routineTasks)
    .set({
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.scheduledTime !== undefined
        ? {
            scheduledTime: input.scheduledTime,
            scheduledLabel:
              input.scheduledLabel ?? formatTimeLabel(input.scheduledTime),
          }
        : input.scheduledLabel !== undefined
          ? { scheduledLabel: input.scheduledLabel }
          : {}),
      ...(input.completed !== undefined
        ? {
            completed: input.completed,
            completedAt: input.completed ? new Date() : null,
          }
        : {}),
      ...(input.confirmationStatus !== undefined
        ? { confirmationStatus: input.confirmationStatus }
        : {}),
    })
    .where(
      and(
        eq(schema.routineTasks.id, taskId),
        eq(schema.routineTasks.userId, userId)
      )
    )
    .returning();

  if (!updated) {
    throw new NotFoundError("Routine task not found");
  }
  return serializeRoutineTask(updated);
}

export async function deleteRoutineTask(
  userId: string,
  taskId: string
): Promise<void> {
  const db = getDb();
  const deleted = await db
    .delete(schema.routineTasks)
    .where(
      and(
        eq(schema.routineTasks.id, taskId),
        eq(schema.routineTasks.userId, userId)
      )
    )
    .returning({ id: schema.routineTasks.id });

  if (deleted.length === 0) {
    throw new NotFoundError("Routine task not found");
  }
}

export async function getNoriDashboard(
  userId: string,
  range: ChartRange = "7d"
): Promise<NoriDashboard> {
  const todayDate = getTodayIsoDate();
  const [tasks, recentCheckIns, charts] = await Promise.all([
    listRoutineTasks(userId, todayDate),
    listDailyCheckIns(userId, 7),
    getHealthCharts(userId, range),
  ]);

  const completed = tasks.filter((t) => t.completed).length;
  const nextPendingCheckIn = tasks.find(
    (t) => !t.completed && t.category === "check_in"
  );

  return {
    todayDate,
    routineTasks: tasks,
    routineProgress: {
      completed,
      total: tasks.length,
    },
    recentCheckIns,
    charts,
    nextCheckInLabel: nextPendingCheckIn
      ? `${nextPendingCheckIn.title} at ${nextPendingCheckIn.scheduledLabel}`
      : null,
  };
}
