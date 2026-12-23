import { and, asc, desc, eq, inArray } from "drizzle-orm";
import type {
  Appointment,
  CreateAppointmentInput,
  CreateDoctorQuestionInput,
  CreatePrepTaskInput,
  DoctorQuestion,
  MiloDashboard,
  PrepTask,
  UpdateAppointmentInput,
  UpdateDoctorQuestionInput,
  UpdatePrepTaskInput,
} from "@/contracts/milo";
import { getDb, schema } from "@/db";
import { listSharedMemories, recordSharedMemory } from "./context-hub";
import { NotFoundError } from "./http";

function serializePrepTask(
  row: typeof schema.appointmentPrepTasks.$inferSelect
): PrepTask {
  return {
    id: row.id,
    appointmentId: row.appointmentId,
    userId: row.userId,
    title: row.title,
    completed: row.completed,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    sortOrder: row.sortOrder,
    source: row.source as PrepTask["source"],
    createdAt: row.createdAt.toISOString(),
  };
}

function serializeDoctorQuestion(
  row: typeof schema.doctorQuestions.$inferSelect
): DoctorQuestion {
  return {
    id: row.id,
    appointmentId: row.appointmentId,
    userId: row.userId,
    question: row.question,
    rationale: row.rationale,
    sourceAgentId: row.sourceAgentId,
    sourceMemoryId: row.sourceMemoryId,
    dataSource: row.dataSource as DoctorQuestion["dataSource"],
    confirmationStatus:
      row.confirmationStatus as DoctorQuestion["confirmationStatus"],
    asked: row.asked,
    answerNotes: row.answerNotes,
    createdAt: row.createdAt.toISOString(),
  };
}

function serializeAppointment(
  row: typeof schema.appointments.$inferSelect,
  prepTasks?: PrepTask[],
  doctorQuestions?: DoctorQuestion[]
): Appointment {
  return {
    id: row.id,
    userId: row.userId,
    title: row.title,
    specialty: row.specialty,
    doctorName: row.doctorName,
    clinicName: row.clinicName,
    location: row.location,
    scheduledAt: row.scheduledAt.toISOString(),
    durationMinutes: row.durationMinutes,
    status: row.status as Appointment["status"],
    reminderAt: row.reminderAt ? row.reminderAt.toISOString() : null,
    notes: row.notes,
    consultationId: row.consultationId,
    prepTasks,
    doctorQuestions,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function attachChildrenToAppointments(
  userId: string,
  appointmentRows: Array<typeof schema.appointments.$inferSelect>
): Promise<Appointment[]> {
  if (appointmentRows.length === 0) return [];
  const db = getDb();
  const ids = appointmentRows.map((a) => a.id);

  const [taskRows, questionRows] = await Promise.all([
    db
      .select()
      .from(schema.appointmentPrepTasks)
      .where(
        and(
          eq(schema.appointmentPrepTasks.userId, userId),
          inArray(schema.appointmentPrepTasks.appointmentId, ids)
        )
      )
      .orderBy(asc(schema.appointmentPrepTasks.sortOrder)),
    db
      .select()
      .from(schema.doctorQuestions)
      .where(
        and(
          eq(schema.doctorQuestions.userId, userId),
          inArray(schema.doctorQuestions.appointmentId, ids)
        )
      )
      .orderBy(asc(schema.doctorQuestions.createdAt)),
  ]);

  const tasksByAppt = new Map<string, PrepTask[]>();
  for (const t of taskRows) {
    const list = tasksByAppt.get(t.appointmentId) ?? [];
    list.push(serializePrepTask(t));
    tasksByAppt.set(t.appointmentId, list);
  }

  const questionsByAppt = new Map<string, DoctorQuestion[]>();
  for (const q of questionRows) {
    const list = questionsByAppt.get(q.appointmentId) ?? [];
    list.push(serializeDoctorQuestion(q));
    questionsByAppt.set(q.appointmentId, list);
  }

  return appointmentRows.map((row) =>
    serializeAppointment(
      row,
      tasksByAppt.get(row.id) ?? [],
      questionsByAppt.get(row.id) ?? []
    )
  );
}

export async function listAppointments(userId: string): Promise<Appointment[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.appointments)
    .where(eq(schema.appointments.userId, userId))
    .orderBy(asc(schema.appointments.scheduledAt));

  return attachChildrenToAppointments(userId, rows);
}

export async function getAppointmentById(
  userId: string,
  appointmentId: string
): Promise<Appointment> {
  const db = getDb();
  const [row] = await db
    .select()
    .from(schema.appointments)
    .where(
      and(
        eq(schema.appointments.id, appointmentId),
        eq(schema.appointments.userId, userId)
      )
    )
    .limit(1);

  if (!row) {
    throw new NotFoundError("Appointment not found");
  }

  const [withChildren] = await attachChildrenToAppointments(userId, [row]);
  return withChildren;
}

export async function createAppointment(
  userId: string,
  input: CreateAppointmentInput
): Promise<Appointment> {
  const db = getDb();
  const scheduledDate = new Date(input.scheduledAt);
  const defaultReminder = new Date(scheduledDate.getTime() - 24 * 60 * 60 * 1000);

  const [created] = await db
    .insert(schema.appointments)
    .values({
      userId,
      title: input.title ?? `${input.specialty} with ${input.doctorName}`,
      specialty: input.specialty,
      doctorName: input.doctorName,
      clinicName: input.clinicName ?? null,
      location: input.location ?? null,
      scheduledAt: scheduledDate,
      durationMinutes: input.durationMinutes,
      status: "upcoming",
      reminderAt: input.reminderAt ? new Date(input.reminderAt) : defaultReminder,
      notes: input.notes ?? null,
    })
    .returning();

  if (input.autoGeneratePrep) {
    await generateAppointmentPrep(userId, created.id);
  }

  return getAppointmentById(userId, created.id);
}

export async function updateAppointment(
  userId: string,
  appointmentId: string,
  input: UpdateAppointmentInput
): Promise<Appointment> {
  const db = getDb();
  const [updated] = await db
    .update(schema.appointments)
    .set({
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.specialty !== undefined ? { specialty: input.specialty } : {}),
      ...(input.doctorName !== undefined ? { doctorName: input.doctorName } : {}),
      ...(input.clinicName !== undefined ? { clinicName: input.clinicName } : {}),
      ...(input.location !== undefined ? { location: input.location } : {}),
      ...(input.scheduledAt !== undefined
        ? { scheduledAt: new Date(input.scheduledAt) }
        : {}),
      ...(input.durationMinutes !== undefined
        ? { durationMinutes: input.durationMinutes }
        : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.reminderAt !== undefined
        ? { reminderAt: input.reminderAt ? new Date(input.reminderAt) : null }
        : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(schema.appointments.id, appointmentId),
        eq(schema.appointments.userId, userId)
      )
    )
    .returning();

  if (!updated) {
    throw new NotFoundError("Appointment not found");
  }

  return getAppointmentById(userId, appointmentId);
}

export async function deleteAppointment(
  userId: string,
  appointmentId: string
): Promise<void> {
  const db = getDb();
  const deleted = await db
    .delete(schema.appointments)
    .where(
      and(
        eq(schema.appointments.id, appointmentId),
        eq(schema.appointments.userId, userId)
      )
    )
    .returning({ id: schema.appointments.id });

  if (deleted.length === 0) {
    throw new NotFoundError("Appointment not found");
  }
}

export async function createPrepTask(
  userId: string,
  appointmentId: string,
  input: CreatePrepTaskInput
): Promise<PrepTask> {
  await getAppointmentById(userId, appointmentId);
  const db = getDb();

  const existing = await db
    .select({ sortOrder: schema.appointmentPrepTasks.sortOrder })
    .from(schema.appointmentPrepTasks)
    .where(eq(schema.appointmentPrepTasks.appointmentId, appointmentId));

  const nextSort =
    input.sortOrder ??
    (existing.length ? Math.max(...existing.map((e) => e.sortOrder)) + 1 : 0);

  const [created] = await db
    .insert(schema.appointmentPrepTasks)
    .values({
      appointmentId,
      userId,
      title: input.title,
      sortOrder: nextSort,
      source: input.source,
    })
    .returning();

  return serializePrepTask(created);
}

export async function updatePrepTask(
  userId: string,
  appointmentId: string,
  taskId: string,
  input: UpdatePrepTaskInput
): Promise<PrepTask> {
  const db = getDb();
  const [updated] = await db
    .update(schema.appointmentPrepTasks)
    .set({
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      ...(input.completed !== undefined
        ? {
            completed: input.completed,
            completedAt: input.completed ? new Date() : null,
          }
        : {}),
    })
    .where(
      and(
        eq(schema.appointmentPrepTasks.id, taskId),
        eq(schema.appointmentPrepTasks.appointmentId, appointmentId),
        eq(schema.appointmentPrepTasks.userId, userId)
      )
    )
    .returning();

  if (!updated) {
    throw new NotFoundError("Preparation task not found");
  }
  return serializePrepTask(updated);
}

export async function deletePrepTask(
  userId: string,
  appointmentId: string,
  taskId: string
): Promise<void> {
  const db = getDb();
  const deleted = await db
    .delete(schema.appointmentPrepTasks)
    .where(
      and(
        eq(schema.appointmentPrepTasks.id, taskId),
        eq(schema.appointmentPrepTasks.appointmentId, appointmentId),
        eq(schema.appointmentPrepTasks.userId, userId)
      )
    )
    .returning({ id: schema.appointmentPrepTasks.id });

  if (deleted.length === 0) {
    throw new NotFoundError("Preparation task not found");
  }
}

export async function createDoctorQuestion(
  userId: string,
  appointmentId: string,
  input: CreateDoctorQuestionInput
): Promise<DoctorQuestion> {
  await getAppointmentById(userId, appointmentId);
  const db = getDb();

  const [created] = await db
    .insert(schema.doctorQuestions)
    .values({
      appointmentId,
      userId,
      question: input.question,
      rationale: input.rationale ?? null,
      sourceAgentId: input.sourceAgentId ?? null,
      sourceMemoryId: input.sourceMemoryId ?? null,
      dataSource: input.dataSource,
      confirmationStatus: input.confirmationStatus,
    })
    .returning();

  return serializeDoctorQuestion(created);
}

export async function updateDoctorQuestion(
  userId: string,
  appointmentId: string,
  questionId: string,
  input: UpdateDoctorQuestionInput
): Promise<DoctorQuestion> {
  const db = getDb();
  const [updated] = await db
    .update(schema.doctorQuestions)
    .set({
      ...(input.question !== undefined ? { question: input.question } : {}),
      ...(input.rationale !== undefined ? { rationale: input.rationale } : {}),
      ...(input.confirmationStatus !== undefined
        ? { confirmationStatus: input.confirmationStatus }
        : {}),
      ...(input.asked !== undefined ? { asked: input.asked } : {}),
      ...(input.answerNotes !== undefined ? { answerNotes: input.answerNotes } : {}),
    })
    .where(
      and(
        eq(schema.doctorQuestions.id, questionId),
        eq(schema.doctorQuestions.appointmentId, appointmentId),
        eq(schema.doctorQuestions.userId, userId)
      )
    )
    .returning();

  if (!updated) {
    throw new NotFoundError("Doctor question not found");
  }
  return serializeDoctorQuestion(updated);
}

export async function deleteDoctorQuestion(
  userId: string,
  appointmentId: string,
  questionId: string
): Promise<void> {
  const db = getDb();
  const deleted = await db
    .delete(schema.doctorQuestions)
    .where(
      and(
        eq(schema.doctorQuestions.id, questionId),
        eq(schema.doctorQuestions.appointmentId, appointmentId),
        eq(schema.doctorQuestions.userId, userId)
      )
    )
    .returning({ id: schema.doctorQuestions.id });

  if (deleted.length === 0) {
    throw new NotFoundError("Doctor question not found");
  }
}

/**
 * Generates tailored visit preparation tasks and doctor questions using:
 * 1. Active medications & prior consultations (from Luna)
 * 2. Recent symptom observations & vital trends (from Nori's shared memory)
 * Clearly marks generated items as `ai_suggestion` + `unconfirmed` until patient confirms.
 */
export async function generateAppointmentPrep(
  userId: string,
  appointmentId: string
): Promise<{ tasks: PrepTask[]; questions: DoctorQuestion[] }> {
  const appointment = await getAppointmentById(userId, appointmentId);
  const db = getDb();

  const [memoriesForMilo, existingMeds, recentReviews] = await Promise.all([
    listSharedMemories(userId, {
      targetAgentId: "milo",
      activeOnly: true,
      limit: 10,
    }),
    db
      .select()
      .from(schema.medications)
      .where(
        and(
          eq(schema.medications.userId, userId),
          eq(schema.medications.status, "active")
        )
      ),
    db
      .select()
      .from(schema.medicationReviews)
      .where(
        and(
          eq(schema.medicationReviews.userId, userId),
          eq(schema.medicationReviews.reviewStatus, "pending")
        )
      )
      .orderBy(desc(schema.medicationReviews.createdAt))
      .limit(3),
  ]);

  const existingTaskTitles = new Set(
    (appointment.prepTasks ?? []).map((t) => t.title.toLowerCase())
  );
  const defaultChecklist = [
    "Pack insurance card and photo ID",
    "Save recent blood pressure and vital readings",
    "Bring current medication list",
    "Confirm transport and arrival time",
  ];

  const createdTasks: PrepTask[] = [];
  let sortOrder = appointment.prepTasks?.length ?? 0;

  for (const title of defaultChecklist) {
    if (existingTaskTitles.has(title.toLowerCase())) continue;
    const [row] = await db
      .insert(schema.appointmentPrepTasks)
      .values({
        appointmentId,
        userId,
        title,
        sortOrder: sortOrder++,
        source: "ai_suggestion",
      })
      .returning();
    createdTasks.push(serializePrepTask(row));
  }

  const existingQuestionSet = new Set(
    (appointment.doctorQuestions ?? []).map((q) => q.question.toLowerCase())
  );
  const createdQuestions: DoctorQuestion[] = [];

  // Pull Nori symptom observations directly into doctor questions
  for (const memory of memoriesForMilo) {
    if (memory.category !== "symptom_observation" && memory.category !== "vital_trend") {
      continue;
    }
    const suggestedQuestion =
      memory.metadata && typeof memory.metadata.suggestedQuestion === "string"
        ? memory.metadata.suggestedQuestion
        : `Could we review "${memory.title}" noted during recent daily check-ins?`;

    if (existingQuestionSet.has(suggestedQuestion.toLowerCase())) continue;

    const [row] = await db
      .insert(schema.doctorQuestions)
      .values({
        appointmentId,
        userId,
        question: suggestedQuestion,
        rationale: `Suggested from ${memory.sourceAgentId.toUpperCase()} observation: ${memory.summary}`,
        sourceAgentId: memory.sourceAgentId,
        sourceMemoryId: memory.id,
        dataSource: "ai_suggestion",
        confirmationStatus: "unconfirmed",
      })
      .returning();

    existingQuestionSet.add(suggestedQuestion.toLowerCase());
    createdQuestions.push(serializeDoctorQuestion(row));
  }

  // Pull pending medication reviews from Luna into doctor questions
  for (const review of recentReviews) {
    const qText = `Can you confirm the exact dose and timing for ${review.extractedMedicationName}${review.extractedDosage ? ` (${review.extractedDosage})` : ""}?`;
    if (existingQuestionSet.has(qText.toLowerCase())) continue;

    const [row] = await db
      .insert(schema.doctorQuestions)
      .values({
        appointmentId,
        userId,
        question: qText,
        rationale: "Flagged by Luna during medication review for clinician confirmation.",
        sourceAgentId: "luna",
        dataSource: "ai_suggestion",
        confirmationStatus: "unconfirmed",
      })
      .returning();

    existingQuestionSet.add(qText.toLowerCase());
    createdQuestions.push(serializeDoctorQuestion(row));
  }

  // If no questions exist yet and patient has active medications, add one practical review question
  if (
    createdQuestions.length === 0 &&
    (appointment.doctorQuestions?.length ?? 0) === 0 &&
    existingMeds.length > 0
  ) {
    const [row] = await db
      .insert(schema.doctorQuestions)
      .values({
        appointmentId,
        userId,
        question: `Should I continue all ${existingMeds.length} current medications at the same doses?`,
        rationale: "Routine medication reconciliation before visit.",
        sourceAgentId: "milo",
        dataSource: "ai_suggestion",
        confirmationStatus: "unconfirmed",
      })
      .returning();
    createdQuestions.push(serializeDoctorQuestion(row));
  }

  if (createdQuestions.length > 0) {
    await recordSharedMemory({
      userId,
      sourceAgentId: "milo",
      targetAgentIds: ["luna", "nori"],
      category: "appointment_question",
      title: `Prepared ${createdQuestions.length} question(s) for ${appointment.doctorName}`,
      summary: createdQuestions.map((q) => q.question).join(" | "),
      dataSource: "ai_suggestion",
      confirmationStatus: "unconfirmed",
      sourceRecordType: "appointment",
      sourceRecordId: appointment.id,
      severity: "low",
    });
  }

  return { tasks: createdTasks, questions: createdQuestions };
}

export async function getMiloDashboard(userId: string): Promise<MiloDashboard> {
  const all = await listAppointments(userId);
  const upcomingAppointments = all.filter((a) => a.status === "upcoming");
  const pastAppointments = all
    .filter((a) => a.status !== "upcoming")
    .sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt));

  const nextAppointment = upcomingAppointments[0] ?? null;
  const tasks = nextAppointment?.prepTasks ?? [];
  const completed = tasks.filter((t) => t.completed).length;

  const suggestedQuestionsFromNori = (nextAppointment?.doctorQuestions ?? []).filter(
    (q) => q.sourceAgentId === "nori"
  );

  return {
    nextAppointment,
    upcomingAppointments,
    pastAppointments,
    checklistProgress: {
      completed,
      total: tasks.length,
    },
    suggestedQuestionsFromNori,
  };
}
