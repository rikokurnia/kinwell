import crypto from "node:crypto";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { generateObject } from "ai";
import { z } from "zod";
import type {
  ActivateCarePlanInput,
  CarePlan,
  Consultation,
  ConsultationActionItem,
  ConsultationHighlight,
  CreateConsultationInput,
  LunaDashboard,
  MedicationReview,
  OpenFdaReference,
  ProcessConsultationInput,
  TranscriptSegment,
  UpdateConsultationInput,
  UpdateMedicationReviewInput,
} from "@/contracts/luna";
import { getDb, schema } from "@/db";
import { getLanguageModel } from "@/agents/provider";
import { recordSharedMemory } from "./context-hub";
import { isAiProviderConfigured } from "./env";
import { NotFoundError, ValidationError } from "./http";
import { formatTimeLabel, getTodayIsoDate } from "./nori-service";
import {
  compareMedicationAgainstProfile,
  lookupOpenFdaDrugLabel,
  OPENFDA_SAFETY_DISCLAIMER,
  OPENFDA_UNCERTAINTY_STATEMENT,
} from "./openfda";
import { transcribeAudioBuffer } from "./voice-ai";
import {
  buildAuthorizedPlaybackUrl,
  readPrivateAudioBuffer,
} from "./voice-storage";

function formatTimestampLabel(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function serializeTranscriptSegment(
  row: typeof schema.consultationTranscriptSegments.$inferSelect
): TranscriptSegment {
  return {
    id: row.id,
    consultationId: row.consultationId,
    speaker: row.speaker,
    startSeconds: row.startSeconds,
    endSeconds: row.endSeconds,
    text: row.text,
    confidence: row.confidence,
    sortOrder: row.sortOrder,
  };
}

function serializeOpenFdaReference(
  row: typeof schema.openfdaReferences.$inferSelect
): OpenFdaReference {
  return {
    id: row.id,
    medicationReviewId: row.medicationReviewId,
    queryTerm: row.queryTerm,
    brandName: row.brandName,
    genericName: row.genericName,
    manufacturerName: row.manufacturerName,
    setId: row.setId,
    effectiveTime: row.effectiveTime,
    warningsExcerpt: row.warningsExcerpt,
    drugInteractionsExcerpt: row.drugInteractionsExcerpt,
    adverseReactionsExcerpt: row.adverseReactionsExcerpt,
    dosageExcerpt: row.dosageExcerpt,
    sourceUrl: row.sourceUrl,
    retrievedAt: row.retrievedAt.toISOString(),
  };
}

function serializeMedicationReview(
  row: typeof schema.medicationReviews.$inferSelect,
  refs?: OpenFdaReference[]
): MedicationReview {
  return {
    id: row.id,
    consultationId: row.consultationId,
    userId: row.userId,
    extractedMedicationName: row.extractedMedicationName,
    extractedDosage: row.extractedDosage,
    extractedFrequency: row.extractedFrequency,
    changeType: row.changeType as MedicationReview["changeType"],
    matchedExistingMedicationId: row.matchedExistingMedicationId,
    potentialConcerns: row.potentialConcerns ?? [],
    checklist: row.checklist ?? [],
    safetyDisclaimer: row.safetyDisclaimer,
    uncertaintyStatement: row.uncertaintyStatement,
    reviewStatus: row.reviewStatus as MedicationReview["reviewStatus"],
    openFdaReferences: refs,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function serializeCarePlan(
  row: typeof schema.carePlans.$inferSelect
): CarePlan {
  return {
    id: row.id,
    userId: row.userId,
    consultationId: row.consultationId,
    title: row.title,
    summary: row.summary,
    status: row.status as CarePlan["status"],
    instructions: row.instructions ?? [],
    confirmedByPatient: row.confirmedByPatient,
    activatedAt: row.activatedAt ? row.activatedAt.toISOString() : null,
    archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function serializeConsultation(
  row: typeof schema.consultations.$inferSelect,
  options?: {
    activePlanConsultationId?: string | null;
    transcriptSegments?: TranscriptSegment[];
    medicationReviews?: MedicationReview[];
  }
): Consultation {
  return {
    id: row.id,
    userId: row.userId,
    appointmentId: row.appointmentId,
    title: row.title,
    doctorName: row.doctorName,
    specialty: row.specialty,
    recordedAt: row.recordedAt.toISOString(),
    durationSeconds: row.durationSeconds,
    status: row.status as Consultation["status"],
    audioRecordingId: row.audioRecordingId,
    playbackUrl: row.audioRecordingId
      ? buildAuthorizedPlaybackUrl(row.audioRecordingId)
      : null,
    summary: row.summary,
    highlights: row.highlights ?? [],
    actionItems: row.actionItems ?? [],
    isActiveCarePlanSource:
      options?.activePlanConsultationId === row.id,
    transcriptSegments: options?.transcriptSegments,
    medicationReviews: options?.medicationReviews,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

const ConsultationExtractionSchema = z.object({
  summary: z.string(),
  highlights: z.array(
    z.object({
      timestampSeconds: z.number().nonnegative(),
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
    })
  ),
  actionItems: z.array(
    z.object({
      text: z.string(),
      category: z.enum([
        "medication",
        "measurement",
        "appointment",
        "lifestyle",
        "follow_up",
      ]),
      isClinicianInstruction: z.boolean(),
    })
  ),
  medicationsMentioned: z.array(
    z.object({
      name: z.string(),
      dosage: z.string().nullable(),
      frequency: z.string().nullable(),
    })
  ),
});

function extractStructuredWithoutLlm(
  segments: Array<{ startSeconds: number; endSeconds: number; text: string }>,
  existingMedicationNames: string[]
): z.infer<typeof ConsultationExtractionSchema> {
  const fullText = segments.map((s) => s.text).join(" ");
  const highlights: z.infer<typeof ConsultationExtractionSchema>["highlights"] = [];

  for (const seg of segments) {
    const lower = seg.text.toLowerCase();
    if (lower.includes("blood pressure") || lower.includes("bp") || lower.includes("heart")) {
      highlights.push({
        timestampSeconds: seg.startSeconds,
        title: "Blood pressure & vitals discussed",
        detail: seg.text.slice(0, 160),
        category: "vitals",
      });
    } else if (
      lower.includes("mg") ||
      lower.includes("medication") ||
      lower.includes("medicine") ||
      lower.includes("dose") ||
      lower.includes("prescri")
    ) {
      highlights.push({
        timestampSeconds: seg.startSeconds,
        title: "Medication review",
        detail: seg.text.slice(0, 160),
        category: "medication",
      });
    } else if (
      lower.includes("follow") ||
      lower.includes("next visit") ||
      lower.includes("check")
    ) {
      highlights.push({
        timestampSeconds: seg.startSeconds,
        title: "Follow-up plan",
        detail: seg.text.slice(0, 160),
        category: "follow_up",
      });
    }
  }

  // Deterministic medication mention detection from transcript text (no fabrication)
  const medsFound = new Map<
    string,
    { name: string; dosage: string | null; frequency: string | null }
  >();

  // Match explicit "<DrugName> <number> mg" patterns
  const doseRegex = /\b([A-Z][a-zA-Z-]{3,})\s+(\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml))\b/g;
  let match: RegExpExecArray | null;
  while ((match = doseRegex.exec(fullText)) !== null) {
    const name = match[1];
    const dosage = match[2];
    if (!["Take", "With", "About", "After", "Before", "Every"].includes(name)) {
      medsFound.set(name.toLowerCase(), {
        name,
        dosage,
        frequency: null,
      });
    }
  }

  // Also check if any existing patient medication is mentioned in the transcript
  const lowerFull = fullText.toLowerCase();
  for (const existingName of existingMedicationNames) {
    const token = existingName.trim().toLowerCase();
    if (token.length >= 4 && lowerFull.includes(token) && !medsFound.has(token)) {
      medsFound.set(token, {
        name: existingName,
        dosage: null,
        frequency: null,
      });
    }
  }

  const actionItems: z.infer<typeof ConsultationExtractionSchema>["actionItems"] = [];
  for (const seg of segments) {
    const lower = seg.text.toLowerCase();
    if (
      lower.includes("take ") ||
      lower.includes("continue ") ||
      lower.includes("check your blood pressure") ||
      lower.includes("log ") ||
      lower.includes("follow up") ||
      lower.includes("drink ")
    ) {
      actionItems.push({
        text: seg.text.trim().slice(0, 220),
        category: lower.includes("blood pressure") || lower.includes("log ")
          ? "measurement"
          : lower.includes("take ") || lower.includes("mg")
            ? "medication"
            : "follow_up",
        isClinicianInstruction: true,
      });
    }
  }

  return {
    summary:
      segments.length > 0
        ? `Transcript captured (${segments.length} segments). Key topics extracted from recorded visit; review and confirm instructions with your clinician.`
        : "Consultation recorded without transcript segments.",
    highlights: highlights.slice(0, 8),
    actionItems: actionItems.slice(0, 8),
    medicationsMentioned: Array.from(medsFound.values()),
  };
}

export async function listConsultations(userId: string): Promise<Consultation[]> {
  const db = getDb();
  const [rows, activePlans] = await Promise.all([
    db
      .select()
      .from(schema.consultations)
      .where(eq(schema.consultations.userId, userId))
      .orderBy(desc(schema.consultations.recordedAt)),
    db
      .select({ consultationId: schema.carePlans.consultationId })
      .from(schema.carePlans)
      .where(
        and(
          eq(schema.carePlans.userId, userId),
          eq(schema.carePlans.status, "active")
        )
      )
      .limit(1),
  ]);

  const activePlanConsultationId = activePlans[0]?.consultationId ?? null;
  if (rows.length === 0) return [];

  const consultationIds = rows.map((r) => r.id);
  const reviewRows = await db
    .select()
    .from(schema.medicationReviews)
    .where(
      and(
        eq(schema.medicationReviews.userId, userId),
        inArray(schema.medicationReviews.consultationId, consultationIds)
      )
    );

  const reviewIds = reviewRows.map((r) => r.id);
  const refRows = reviewIds.length
    ? await db
        .select()
        .from(schema.openfdaReferences)
        .where(inArray(schema.openfdaReferences.medicationReviewId, reviewIds))
    : [];

  const refsByReview = new Map<string, OpenFdaReference[]>();
  for (const ref of refRows) {
    const list = refsByReview.get(ref.medicationReviewId) ?? [];
    list.push(serializeOpenFdaReference(ref));
    refsByReview.set(ref.medicationReviewId, list);
  }

  const reviewsByConsult = new Map<string, MedicationReview[]>();
  for (const rev of reviewRows) {
    const list = reviewsByConsult.get(rev.consultationId) ?? [];
    list.push(serializeMedicationReview(rev, refsByReview.get(rev.id) ?? []));
    reviewsByConsult.set(rev.consultationId, list);
  }

  return rows.map((row) =>
    serializeConsultation(row, {
      activePlanConsultationId,
      medicationReviews: reviewsByConsult.get(row.id) ?? [],
    })
  );
}

export async function getConsultationById(
  userId: string,
  consultationId: string
): Promise<Consultation> {
  const db = getDb();
  const [row] = await db
    .select()
    .from(schema.consultations)
    .where(
      and(
        eq(schema.consultations.id, consultationId),
        eq(schema.consultations.userId, userId)
      )
    )
    .limit(1);

  if (!row) {
    throw new NotFoundError("Consultation session not found");
  }

  const [segments, reviewRows, activePlans] = await Promise.all([
    db
      .select()
      .from(schema.consultationTranscriptSegments)
      .where(
        eq(schema.consultationTranscriptSegments.consultationId, consultationId)
      )
      .orderBy(asc(schema.consultationTranscriptSegments.sortOrder)),
    db
      .select()
      .from(schema.medicationReviews)
      .where(
        and(
          eq(schema.medicationReviews.consultationId, consultationId),
          eq(schema.medicationReviews.userId, userId)
        )
      ),
    db
      .select({ consultationId: schema.carePlans.consultationId })
      .from(schema.carePlans)
      .where(
        and(
          eq(schema.carePlans.userId, userId),
          eq(schema.carePlans.status, "active")
        )
      )
      .limit(1),
  ]);

  const reviewIds = reviewRows.map((r) => r.id);
  const refRows = reviewIds.length
    ? await db
        .select()
        .from(schema.openfdaReferences)
        .where(inArray(schema.openfdaReferences.medicationReviewId, reviewIds))
    : [];

  const refsByReview = new Map<string, OpenFdaReference[]>();
  for (const ref of refRows) {
    const list = refsByReview.get(ref.medicationReviewId) ?? [];
    list.push(serializeOpenFdaReference(ref));
    refsByReview.set(ref.medicationReviewId, list);
  }

  return serializeConsultation(row, {
    activePlanConsultationId: activePlans[0]?.consultationId ?? null,
    transcriptSegments: segments.map(serializeTranscriptSegment),
    medicationReviews: reviewRows.map((rev) =>
      serializeMedicationReview(rev, refsByReview.get(rev.id) ?? [])
    ),
  });
}

export async function createConsultation(
  userId: string,
  input: CreateConsultationInput
): Promise<Consultation> {
  const db = getDb();
  const [created] = await db
    .insert(schema.consultations)
    .values({
      userId,
      appointmentId: input.appointmentId ?? null,
      title: input.title,
      doctorName: input.doctorName ?? null,
      specialty: input.specialty ?? null,
      recordedAt: input.recordedAt ? new Date(input.recordedAt) : new Date(),
      durationSeconds: input.durationSeconds,
      status: input.status,
      audioRecordingId: input.audioRecordingId ?? null,
      highlights: [],
      actionItems: [],
    })
    .returning();

  return getConsultationById(userId, created.id);
}

export async function updateConsultation(
  userId: string,
  consultationId: string,
  input: UpdateConsultationInput
): Promise<Consultation> {
  const db = getDb();
  const [updated] = await db
    .update(schema.consultations)
    .set({
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.doctorName !== undefined ? { doctorName: input.doctorName } : {}),
      ...(input.specialty !== undefined ? { specialty: input.specialty } : {}),
      ...(input.durationSeconds !== undefined
        ? { durationSeconds: input.durationSeconds }
        : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.audioRecordingId !== undefined
        ? { audioRecordingId: input.audioRecordingId }
        : {}),
      ...(input.summary !== undefined ? { summary: input.summary } : {}),
      ...(input.highlights !== undefined ? { highlights: input.highlights } : {}),
      ...(input.actionItems !== undefined ? { actionItems: input.actionItems } : {}),
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(schema.consultations.id, consultationId),
        eq(schema.consultations.userId, userId)
      )
    )
    .returning();

  if (!updated) {
    throw new NotFoundError("Consultation session not found");
  }

  return getConsultationById(userId, consultationId);
}

/**
 * Full Luna Scribe & Safety processing pipeline:
 * 1. Marks session as `processing`.
 * 2. Obtains timestamped transcript (via STT from private audio OR provided transcript).
 * 3. Generates structured summary, timestamped highlights, action items & extracted medications.
 * 4. Compares each extracted medication against existing medications & allergies.
 * 5. Queries official openFDA drug labeling with source URLs & uncertainty disclaimers.
 * 6. Saves medication reviews + review checklists and transitions session to `active` (or activates care plan).
 */
export async function processConsultation(
  userId: string,
  consultationId: string,
  input: ProcessConsultationInput
): Promise<Consultation> {
  const existing = await getConsultationById(userId, consultationId);
  const db = getDb();

  const audioRecordingId = input.audioRecordingId ?? existing.audioRecordingId;

  await db
    .update(schema.consultations)
    .set({
      status: "processing",
      audioRecordingId,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(schema.consultations.id, consultationId),
        eq(schema.consultations.userId, userId)
      )
    );

  // Step 1: Resolve transcript segments
  let rawSegments: Array<{
    speaker: string;
    startSeconds: number;
    endSeconds: number;
    text: string;
  }> = [];
  let durationSeconds = existing.durationSeconds;

  if (input.transcriptSegments && input.transcriptSegments.length > 0) {
    rawSegments = input.transcriptSegments;
    durationSeconds = Math.max(
      durationSeconds,
      Math.ceil(Math.max(...rawSegments.map((s) => s.endSeconds)))
    );
  } else if (input.transcriptText) {
    const sentences = input.transcriptText
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    rawSegments = sentences.map((sentence, idx) => ({
      speaker: idx % 2 === 0 ? "Doctor" : "Patient",
      startSeconds: idx * 12,
      endSeconds: (idx + 1) * 12,
      text: sentence,
    }));
    durationSeconds = Math.max(durationSeconds, rawSegments.length * 12);
  } else if (audioRecordingId) {
    const { recording, buffer } = await readPrivateAudioBuffer(
      userId,
      audioRecordingId
    );
    const stt = await transcribeAudioBuffer({
      buffer,
      fileName: recording.fileName,
      mimeType: recording.mimeType,
      audioRecordingId: recording.id,
    });
    rawSegments =
      stt.segments.length > 0
        ? stt.segments.map((s) => ({
            speaker: s.speaker ?? "Speaker",
            startSeconds: s.startSeconds,
            endSeconds: s.endSeconds,
            text: s.text,
          }))
        : [
            {
              speaker: "Speaker",
              startSeconds: 0,
              endSeconds: stt.durationSeconds ?? 0,
              text: stt.text,
            },
          ];
    if (stt.durationSeconds != null) {
      durationSeconds = Math.round(stt.durationSeconds);
    }
  } else {
    throw new ValidationError(
      "Processing requires either an audioRecordingId, transcriptText, or transcriptSegments."
    );
  }

  // Persist timestamped transcript segments
  await db
    .delete(schema.consultationTranscriptSegments)
    .where(
      eq(schema.consultationTranscriptSegments.consultationId, consultationId)
    );

  if (rawSegments.length > 0) {
    await db.insert(schema.consultationTranscriptSegments).values(
      rawSegments.map((seg, idx) => ({
        consultationId,
        speaker: seg.speaker,
        startSeconds: seg.startSeconds,
        endSeconds: seg.endSeconds,
        text: seg.text,
        confidence: null,
        sortOrder: idx,
      }))
    );
  }

  // Step 2: Load patient's existing medications, allergies & recent symptoms
  const [existingMeds, existingAllergies, recentCheckIns] = await Promise.all([
    db
      .select()
      .from(schema.medications)
      .where(eq(schema.medications.userId, userId)),
    db
      .select()
      .from(schema.allergies)
      .where(eq(schema.allergies.userId, userId)),
    db
      .select()
      .from(schema.dailyCheckIns)
      .where(eq(schema.dailyCheckIns.userId, userId))
      .orderBy(desc(schema.dailyCheckIns.createdAt))
      .limit(7),
  ]);

  const recentSymptoms = Array.from(
    new Set(
      recentCheckIns.flatMap((c) => (c.symptoms ?? []).map((s) => s.name))
    )
  );

  // Step 3: Extract summary, highlights, action items & medications
  const transcriptFormatted = rawSegments
    .map(
      (s) =>
        `[${formatTimestampLabel(s.startSeconds)}] ${s.speaker}: ${s.text}`
    )
    .join("\n");

  let extracted: z.infer<typeof ConsultationExtractionSchema> | undefined;
  if (isAiProviderConfigured()) {
    const model = getLanguageModel("luna");
    for (const waitMs of [12_000, 14_000]) {
      try {
        const result = await generateObject({
          model,
          schema: ConsultationExtractionSchema,
          abortSignal: AbortSignal.timeout(waitMs),
          maxRetries: 0,
          system:
            "You are Luna, a clinical visit scribe for an elderly healthcare companion. Extract only what is explicitly supported by the transcript. Never fabricate diagnoses, test results, or clinical clearances. Keep language warm, plain, and clear for seniors.",
          prompt: `Consultation Title: ${existing.title}\nDoctor: ${existing.doctorName ?? "Unknown"}\nTranscript:\n${transcriptFormatted}`,
        });
        extracted = result.object;
        break;
      } catch {
        // Retry once on a stalled provider attempt before falling back.
      }
    }
  }
  if (!extracted) {
    extracted = extractStructuredWithoutLlm(
      rawSegments,
      existingMeds.map((m) => m.name)
    );
  }

  const highlights: ConsultationHighlight[] = extracted.highlights.map((h) => ({
    timestampSeconds: h.timestampSeconds,
    timestampLabel: formatTimestampLabel(h.timestampSeconds),
    title: h.title,
    detail: h.detail,
    category: h.category,
  }));

  const actionItems: ConsultationActionItem[] = extracted.actionItems.map((item) => ({
    id: crypto.randomUUID(),
    text: item.text,
    category: item.category,
    dataSource: item.isClinicianInstruction ? "doctor_confirmed" : "ai_suggestion",
    confirmationStatus: "unconfirmed",
    forwardedToNori: false,
  }));

  // Step 4: Replace prior medication reviews for this session & run openFDA lookups
  await db
    .delete(schema.medicationReviews)
    .where(eq(schema.medicationReviews.consultationId, consultationId));

  for (const med of extracted.medicationsMentioned) {
    const openFda = await lookupOpenFdaDrugLabel(med.name);
    const comparison = compareMedicationAgainstProfile({
      extractedName: med.name,
      extractedDosage: med.dosage,
      existingMedications: existingMeds,
      allergies: existingAllergies,
      recentSymptoms,
      openFda,
    });

    const checklist = [
      {
        id: crypto.randomUUID(),
        label: "Medicine names matched",
        completed: comparison.matchedExistingMedicationId !== null,
      },
      {
        id: crypto.randomUUID(),
        label: "Official FDA labels reviewed",
        completed: openFda.found,
      },
      {
        id: crypto.randomUUID(),
        label: "Confirm dose and timing with pharmacist or doctor",
        completed: false,
      },
    ];

    const [createdReview] = await db
      .insert(schema.medicationReviews)
      .values({
        consultationId,
        userId,
        extractedMedicationName: med.name,
        extractedDosage: med.dosage,
        extractedFrequency: med.frequency,
        changeType: comparison.changeType,
        matchedExistingMedicationId: comparison.matchedExistingMedicationId,
        potentialConcerns: comparison.concerns,
        checklist,
        safetyDisclaimer: OPENFDA_SAFETY_DISCLAIMER,
        uncertaintyStatement: openFda.uncertaintyNote || OPENFDA_UNCERTAINTY_STATEMENT,
        reviewStatus: "pending",
      })
      .returning();

    await db.insert(schema.openfdaReferences).values({
      medicationReviewId: createdReview.id,
      queryTerm: openFda.queryTerm,
      brandName: openFda.brandName,
      genericName: openFda.genericName,
      manufacturerName: openFda.manufacturerName,
      setId: openFda.setId,
      effectiveTime: openFda.effectiveTime,
      warningsExcerpt: openFda.warningsExcerpt,
      drugInteractionsExcerpt: openFda.drugInteractionsExcerpt,
      adverseReactionsExcerpt: openFda.adverseReactionsExcerpt,
      dosageExcerpt: openFda.dosageExcerpt,
      sourceUrl: openFda.sourceUrl,
    });

    if (comparison.concerns.some((c) => c.severity === "review_with_clinician")) {
      await recordSharedMemory({
        userId,
        sourceAgentId: "luna",
        targetAgentIds: ["milo", "nori"],
        category: "medication_concern",
        title: `Medication review flagged for ${med.name}`,
        summary: comparison.concerns.map((c) => c.title).join("; "),
        dataSource: "openfda_label",
        confirmationStatus: "unconfirmed",
        sourceRecordType: "medication_review",
        sourceRecordId: createdReview.id,
        severity: "medium",
      });
    }
  }

  // Step 5: Update consultation with summary, highlights, action items
  await db
    .update(schema.consultations)
    .set({
      durationSeconds,
      status: "active",
      summary: extracted.summary,
      highlights,
      actionItems,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(schema.consultations.id, consultationId),
        eq(schema.consultations.userId, userId)
      )
    );

  // Record visit summary in shared memory for Milo & Nori
  await recordSharedMemory({
    userId,
    sourceAgentId: "luna",
    targetAgentIds: ["milo", "nori"],
    category: "consultation_instruction",
    title: `Visit summary ready: ${existing.title}`,
    summary: extracted.summary,
    dataSource: "ai_suggestion",
    confirmationStatus: "unconfirmed",
    sourceRecordType: "consultation",
    sourceRecordId: consultationId,
    severity: "low",
  });

  if (input.activateAsCarePlan) {
    await activateCarePlan(userId, {
      consultationId,
      confirmedByPatient: true,
      syncTasksToNori: true,
    });
  }

  return getConsultationById(userId, consultationId);
}

export async function updateMedicationReview(
  userId: string,
  reviewId: string,
  input: UpdateMedicationReviewInput
): Promise<MedicationReview> {
  const db = getDb();
  const [updated] = await db
    .update(schema.medicationReviews)
    .set({
      ...(input.reviewStatus !== undefined
        ? { reviewStatus: input.reviewStatus }
        : {}),
      ...(input.checklist !== undefined ? { checklist: input.checklist } : {}),
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(schema.medicationReviews.id, reviewId),
        eq(schema.medicationReviews.userId, userId)
      )
    )
    .returning();

  if (!updated) {
    throw new NotFoundError("Medication review not found");
  }

  const refs = await db
    .select()
    .from(schema.openfdaReferences)
    .where(eq(schema.openfdaReferences.medicationReviewId, updated.id));

  return serializeMedicationReview(updated, refs.map(serializeOpenFdaReference));
}

export async function listCarePlans(userId: string): Promise<CarePlan[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.carePlans)
    .where(eq(schema.carePlans.userId, userId))
    .orderBy(desc(schema.carePlans.createdAt));
  return rows.map(serializeCarePlan);
}

/**
 * Enforces ONLY ONE active care plan per patient using an atomic PostgreSQL transaction
 * backed by the partial unique index `care_plans_one_active_per_user_idx`.
 * Previous care plans & consultations are preserved in `archived` state (never deleted).
 * Confirmed follow-up items are forwarded to Nori as daily routine tasks.
 */
export async function activateCarePlan(
  userId: string,
  input: ActivateCarePlanInput
): Promise<{
  carePlan: CarePlan;
  forwardedRoutineTasksCount: number;
}> {
  const consultation = await getConsultationById(userId, input.consultationId);
  const db = getDb();
  const now = new Date();

  const selectedItems = input.confirmedActionItemIds?.length
    ? consultation.actionItems.filter((item) =>
        input.confirmedActionItemIds!.includes(item.id)
      )
    : consultation.actionItems;

  const instructions = selectedItems.map((item) => ({
    id: item.id,
    text: item.text,
    category: item.category,
    dataSource: item.dataSource,
    confirmationStatus: input.confirmedByPatient
      ? ("confirmed_by_patient" as const)
      : item.confirmationStatus,
  }));

  let createdPlan!: typeof schema.carePlans.$inferSelect;
  let forwardedRoutineTasksCount = 0;

  await db.transaction(async (tx) => {
    // Archive any previously active care plan for this patient
    await tx
      .update(schema.carePlans)
      .set({
        status: "archived",
        archivedAt: now,
        updatedAt: now,
      })
      .where(
        and(
          eq(schema.carePlans.userId, userId),
          eq(schema.carePlans.status, "active")
        )
      );

    // Archive previously active consultations (preserving their historical records)
    await tx
      .update(schema.consultations)
      .set({
        status: "archived",
        updatedAt: now,
      })
      .where(
        and(
          eq(schema.consultations.userId, userId),
          eq(schema.consultations.status, "active")
        )
      );

    // Mark the selected consultation as active and flag forwarded action items
    const updatedActionItems: ConsultationActionItem[] = consultation.actionItems.map(
      (item) => {
        const isConfirmed = selectedItems.some((s) => s.id === item.id);
        return {
          ...item,
          confirmationStatus:
            isConfirmed && input.confirmedByPatient
              ? "confirmed_by_patient"
              : item.confirmationStatus,
          forwardedToNori:
            isConfirmed && input.syncTasksToNori ? true : item.forwardedToNori,
        };
      }
    );

    await tx
      .update(schema.consultations)
      .set({
        status: "active",
        actionItems: updatedActionItems,
        updatedAt: now,
      })
      .where(
        and(
          eq(schema.consultations.id, consultation.id),
          eq(schema.consultations.userId, userId)
        )
      );

    // Create the single active care plan
    const [plan] = await tx
      .insert(schema.carePlans)
      .values({
        userId,
        consultationId: consultation.id,
        title: input.title ?? `Care Plan — ${consultation.title}`,
        summary:
          consultation.summary ??
          `Active follow-up plan from ${consultation.title}.`,
        status: "active",
        instructions,
        confirmedByPatient: input.confirmedByPatient,
        activatedAt: now,
      })
      .returning();

    createdPlan = plan;

    // Forward confirmed follow-up instructions to Nori as routine tasks
    if (input.syncTasksToNori && instructions.length > 0) {
      const today = getTodayIsoDate();
      const tasksToInsert = instructions.map((inst, idx) => {
        const defaultTime =
          inst.category === "medication"
            ? "07:00"
            : inst.category === "measurement"
              ? "08:00"
              : `${String(9 + (idx % 10)).padStart(2, "0")}:00`;

        return {
          userId,
          carePlanId: plan.id,
          title: inst.text.slice(0, 195),
          category:
            inst.category === "medication" || inst.category === "measurement"
              ? inst.category
              : "follow_up",
          scheduledDate: today,
          scheduledTime: defaultTime,
          scheduledLabel: formatTimeLabel(defaultTime),
          completed: false,
          dataSource: inst.dataSource,
          confirmationStatus: inst.confirmationStatus,
          isRecurring: inst.category === "medication" || inst.category === "measurement",
        };
      });

      await tx.insert(schema.routineTasks).values(tasksToInsert);
      forwardedRoutineTasksCount = tasksToInsert.length;
    }
  });

  await recordSharedMemory({
    userId,
    sourceAgentId: "luna",
    targetAgentIds: ["nori", "milo"],
    category: "consultation_instruction",
    title: `Active care plan updated: ${createdPlan.title}`,
    summary: `Confirmed ${instructions.length} follow-up instruction(s) and forwarded ${forwardedRoutineTasksCount} task(s) to Nori.`,
    dataSource: input.confirmedByPatient ? "doctor_confirmed" : "ai_suggestion",
    confirmationStatus: input.confirmedByPatient
      ? "confirmed_by_patient"
      : "unconfirmed",
    sourceRecordType: "care_plan",
    sourceRecordId: createdPlan.id,
    severity: "low",
  });

  return {
    carePlan: serializeCarePlan(createdPlan),
    forwardedRoutineTasksCount,
  };
}

export async function getLunaDashboard(userId: string): Promise<LunaDashboard> {
  const [consultations, plans] = await Promise.all([
    listConsultations(userId),
    listCarePlans(userId),
  ]);

  const activeCarePlan = plans.find((p) => p.status === "active") ?? null;
  const activeConsultation =
    consultations.find((c) => c.id === activeCarePlan?.consultationId) ??
    consultations.find((c) => c.status === "active") ??
    consultations[0] ??
    null;

  const allChecklistItems = (activeConsultation?.medicationReviews ?? []).flatMap(
    (r) => r.checklist
  );
  const completed = allChecklistItems.filter((item) => item.completed).length;

  return {
    activeConsultation,
    activeCarePlan,
    consultations,
    reviewChecklistProgress: {
      completed,
      total: allChecklistItems.length,
    },
  };
}
