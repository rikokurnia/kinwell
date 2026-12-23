import { and, asc, desc, eq } from "drizzle-orm";
import type {
  Allergy,
  CompleteOnboardingInput,
  CreateAllergyInput,
  CreateMedicationInput,
  FullProfileBundle,
  HealthPreferences,
  Medication,
  PatientProfile,
  UpdateAllergyInput,
  UpdateMedicationInput,
  UpsertPatientProfileInput,
} from "@/contracts/profile";
import { getDb, schema } from "@/db";
import { NotFoundError } from "./http";

const DEFAULT_PREFERENCES: HealthPreferences = {
  preferredCheckInTime: "08:00",
  eveningCheckInTime: "19:00",
  voiceSpeed: 0.95,
  reminderChannel: "both",
  preferredLanguage: "en",
  largeTextPreferred: true,
};

function serializeProfile(
  row: typeof schema.patientProfiles.$inferSelect
): PatientProfile {
  return {
    id: row.id,
    userId: row.userId,
    fullName: row.fullName,
    preferredName: row.preferredName,
    dateOfBirth: row.dateOfBirth,
    timezone: row.timezone,
    existingConditions: row.existingConditions ?? [],
    healthPreferences: {
      ...DEFAULT_PREFERENCES,
      ...(row.healthPreferences ?? {}),
    },
    onboardingCompleted: row.onboardingCompleted,
    isDemoData: row.isDemoData,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function serializeMedication(
  row: typeof schema.medications.$inferSelect
): Medication {
  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    genericName: row.genericName,
    dosage: row.dosage,
    frequency: row.frequency,
    scheduleTimes: row.scheduleTimes ?? [],
    purpose: row.purpose,
    prescribingDoctor: row.prescribingDoctor,
    status: row.status as Medication["status"],
    source: row.source as Medication["source"],
    confirmedByClinician: row.confirmedByClinician,
    consultationId: row.consultationId,
    startedAt: row.startedAt,
    endedAt: row.endedAt,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function serializeAllergy(row: typeof schema.allergies.$inferSelect): Allergy {
  return {
    id: row.id,
    userId: row.userId,
    allergen: row.allergen,
    reaction: row.reaction,
    severity: row.severity as Allergy["severity"],
    source: row.source as Allergy["source"],
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function ensurePatientProfile(
  userId: string,
  fallbackName = "Friend"
): Promise<PatientProfile> {
  const db = getDb();
  const [existing] = await db
    .select()
    .from(schema.patientProfiles)
    .where(eq(schema.patientProfiles.userId, userId))
    .limit(1);

  if (existing) {
    return serializeProfile(existing);
  }

  const firstName = fallbackName.trim().split(/\s+/)[0] || "Friend";
  const [created] = await db
    .insert(schema.patientProfiles)
    .values({
      userId,
      fullName: fallbackName.trim() || "Friend",
      preferredName: firstName,
      timezone: "UTC",
      existingConditions: [],
      healthPreferences: DEFAULT_PREFERENCES,
      onboardingCompleted: false,
      isDemoData: false,
    })
    .returning();

  return serializeProfile(created);
}

export async function getFullProfileBundle(
  userId: string,
  fallbackName?: string
): Promise<FullProfileBundle> {
  const db = getDb();
  const profile = await ensurePatientProfile(userId, fallbackName);

  const [medRows, allergyRows] = await Promise.all([
    db
      .select()
      .from(schema.medications)
      .where(eq(schema.medications.userId, userId))
      .orderBy(desc(schema.medications.createdAt)),
    db
      .select()
      .from(schema.allergies)
      .where(eq(schema.allergies.userId, userId))
      .orderBy(asc(schema.allergies.allergen)),
  ]);

  return {
    profile,
    medications: medRows.map(serializeMedication),
    allergies: allergyRows.map(serializeAllergy),
  };
}

export async function updatePatientProfile(
  userId: string,
  input: UpsertPatientProfileInput,
  fallbackName?: string
): Promise<PatientProfile> {
  const db = getDb();
  const current = await ensurePatientProfile(userId, fallbackName);

  const mergedPreferences: HealthPreferences = {
    ...DEFAULT_PREFERENCES,
    ...current.healthPreferences,
    ...(input.healthPreferences ?? {}),
  };

  const [updated] = await db
    .update(schema.patientProfiles)
    .set({
      fullName: input.fullName ?? current.fullName,
      preferredName: input.preferredName ?? current.preferredName,
      dateOfBirth:
        input.dateOfBirth !== undefined ? input.dateOfBirth : current.dateOfBirth,
      timezone: input.timezone ?? current.timezone,
      existingConditions: input.existingConditions ?? current.existingConditions,
      healthPreferences: mergedPreferences,
      onboardingCompleted:
        input.onboardingCompleted ?? current.onboardingCompleted,
      updatedAt: new Date(),
    })
    .where(eq(schema.patientProfiles.userId, userId))
    .returning();

  return serializeProfile(updated);
}

export async function completeOnboarding(
  userId: string,
  input: CompleteOnboardingInput
): Promise<FullProfileBundle> {
  const db = getDb();

  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(schema.patientProfiles)
      .where(eq(schema.patientProfiles.userId, userId))
      .limit(1);

    const mergedPreferences: HealthPreferences = {
      ...DEFAULT_PREFERENCES,
      ...(existing?.healthPreferences ?? {}),
      ...(input.healthPreferences ?? {}),
    };

    if (existing) {
      await tx
        .update(schema.patientProfiles)
        .set({
          fullName: input.fullName,
          preferredName: input.preferredName,
          dateOfBirth: input.dateOfBirth ?? existing.dateOfBirth,
          timezone: input.timezone,
          existingConditions: input.existingConditions,
          healthPreferences: mergedPreferences,
          onboardingCompleted: true,
          updatedAt: new Date(),
        })
        .where(eq(schema.patientProfiles.userId, userId));
    } else {
      await tx.insert(schema.patientProfiles).values({
        userId,
        fullName: input.fullName,
        preferredName: input.preferredName,
        dateOfBirth: input.dateOfBirth ?? null,
        timezone: input.timezone,
        existingConditions: input.existingConditions,
        healthPreferences: mergedPreferences,
        onboardingCompleted: true,
        isDemoData: false,
      });
    }

    if (input.allergies.length > 0) {
      await tx.insert(schema.allergies).values(
        input.allergies.map((allergy) => ({
          userId,
          allergen: allergy.allergen,
          reaction: allergy.reaction ?? null,
          severity: allergy.severity,
          source: allergy.source,
          notes: allergy.notes ?? null,
        }))
      );
    }

    if (input.medications.length > 0) {
      await tx.insert(schema.medications).values(
        input.medications.map((med) => ({
          userId,
          name: med.name,
          genericName: med.genericName ?? null,
          dosage: med.dosage ?? null,
          frequency: med.frequency ?? null,
          scheduleTimes: med.scheduleTimes ?? [],
          purpose: med.purpose ?? null,
          prescribingDoctor: med.prescribingDoctor ?? null,
          status: med.status,
          source: med.source,
          confirmedByClinician: med.confirmedByClinician,
          consultationId: med.consultationId ?? null,
          startedAt: med.startedAt ?? null,
          notes: med.notes ?? null,
        }))
      );
    }
  });

  return getFullProfileBundle(userId, input.fullName);
}

export async function listMedications(userId: string): Promise<Medication[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.medications)
    .where(eq(schema.medications.userId, userId))
    .orderBy(desc(schema.medications.createdAt));
  return rows.map(serializeMedication);
}

export async function createMedication(
  userId: string,
  input: CreateMedicationInput
): Promise<Medication> {
  const db = getDb();
  const [created] = await db
    .insert(schema.medications)
    .values({
      userId,
      name: input.name,
      genericName: input.genericName ?? null,
      dosage: input.dosage ?? null,
      frequency: input.frequency ?? null,
      scheduleTimes: input.scheduleTimes ?? [],
      purpose: input.purpose ?? null,
      prescribingDoctor: input.prescribingDoctor ?? null,
      status: input.status,
      source: input.source,
      confirmedByClinician: input.confirmedByClinician,
      consultationId: input.consultationId ?? null,
      startedAt: input.startedAt ?? null,
      notes: input.notes ?? null,
    })
    .returning();
  return serializeMedication(created);
}

export async function updateMedication(
  userId: string,
  medicationId: string,
  input: UpdateMedicationInput
): Promise<Medication> {
  const db = getDb();
  const [updated] = await db
    .update(schema.medications)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.genericName !== undefined ? { genericName: input.genericName } : {}),
      ...(input.dosage !== undefined ? { dosage: input.dosage } : {}),
      ...(input.frequency !== undefined ? { frequency: input.frequency } : {}),
      ...(input.scheduleTimes !== undefined ? { scheduleTimes: input.scheduleTimes } : {}),
      ...(input.purpose !== undefined ? { purpose: input.purpose } : {}),
      ...(input.prescribingDoctor !== undefined
        ? { prescribingDoctor: input.prescribingDoctor }
        : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.source !== undefined ? { source: input.source } : {}),
      ...(input.confirmedByClinician !== undefined
        ? { confirmedByClinician: input.confirmedByClinician }
        : {}),
      ...(input.startedAt !== undefined ? { startedAt: input.startedAt } : {}),
      ...(input.endedAt !== undefined ? { endedAt: input.endedAt } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(schema.medications.id, medicationId),
        eq(schema.medications.userId, userId)
      )
    )
    .returning();

  if (!updated) {
    throw new NotFoundError("Medication not found");
  }
  return serializeMedication(updated);
}

export async function deleteMedication(
  userId: string,
  medicationId: string
): Promise<void> {
  const db = getDb();
  const deleted = await db
    .delete(schema.medications)
    .where(
      and(
        eq(schema.medications.id, medicationId),
        eq(schema.medications.userId, userId)
      )
    )
    .returning({ id: schema.medications.id });

  if (deleted.length === 0) {
    throw new NotFoundError("Medication not found");
  }
}

export async function listAllergies(userId: string): Promise<Allergy[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.allergies)
    .where(eq(schema.allergies.userId, userId))
    .orderBy(asc(schema.allergies.allergen));
  return rows.map(serializeAllergy);
}

export async function createAllergy(
  userId: string,
  input: CreateAllergyInput
): Promise<Allergy> {
  const db = getDb();
  const [created] = await db
    .insert(schema.allergies)
    .values({
      userId,
      allergen: input.allergen,
      reaction: input.reaction ?? null,
      severity: input.severity,
      source: input.source,
      notes: input.notes ?? null,
    })
    .returning();
  return serializeAllergy(created);
}

export async function updateAllergy(
  userId: string,
  allergyId: string,
  input: UpdateAllergyInput
): Promise<Allergy> {
  const db = getDb();
  const [updated] = await db
    .update(schema.allergies)
    .set({
      ...(input.allergen !== undefined ? { allergen: input.allergen } : {}),
      ...(input.reaction !== undefined ? { reaction: input.reaction } : {}),
      ...(input.severity !== undefined ? { severity: input.severity } : {}),
      ...(input.source !== undefined ? { source: input.source } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      updatedAt: new Date(),
    })
    .where(
      and(eq(schema.allergies.id, allergyId), eq(schema.allergies.userId, userId))
    )
    .returning();

  if (!updated) {
    throw new NotFoundError("Allergy not found");
  }
  return serializeAllergy(updated);
}

export async function deleteAllergy(
  userId: string,
  allergyId: string
): Promise<void> {
  const db = getDb();
  const deleted = await db
    .delete(schema.allergies)
    .where(
      and(eq(schema.allergies.id, allergyId), eq(schema.allergies.userId, userId))
    )
    .returning({ id: schema.allergies.id });

  if (deleted.length === 0) {
    throw new NotFoundError("Allergy not found");
  }
}
