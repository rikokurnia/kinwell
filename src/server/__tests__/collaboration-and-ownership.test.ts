import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDb, schema } from "@/db";
import { GET as getProfileRoute } from "@/app/api/profile/route";
import { GET as getFamilyDashboardRoute } from "@/app/api/family/dashboard/route";
import {
  completeOnboarding,
  createMedication,
  updateMedication,
} from "@/server/profile-service";
import {
  createAppointment,
  getAppointmentById,
  updateAppointment,
} from "@/server/milo-service";
import {
  activateCarePlan,
  createConsultation,
  getConsultationById,
  listCarePlans,
  listConsultations,
  processConsultation,
} from "@/server/luna-service";
import {
  createDailyCheckIn,
  listRoutineTasks,
} from "@/server/nori-service";
import { listSharedMemories } from "@/server/context-hub";
import { getDashboardOverview } from "@/server/overview-service";

describe("Multi-Agent Collaboration Loop & Ownership Boundaries", () => {
  const runId = crypto.randomBytes(4).toString("hex");
  const aliceId = `test_collab_alice_${runId}`;
  const bobId = `test_collab_bob_${runId}`;

  beforeAll(async () => {
    const db = getDb();
    await db.insert(schema.user).values([
      {
        id: aliceId,
        name: "Alice Collab",
        email: `${aliceId}@test.kinwell.local`,
        emailVerified: true,
      },
      {
        id: bobId,
        name: "Bob Isolated",
        email: `${bobId}@test.kinwell.local`,
        emailVerified: true,
      },
    ]);
  });

  afterAll(async () => {
    const db = getDb();
    await db.delete(schema.user).where(eq(schema.user.id, aliceId));
    await db.delete(schema.user).where(eq(schema.user.id, bobId));
  });

  it("blocks unauthenticated requests on protected patient and family routes with 401", async () => {
    const profileRes = await getProfileRoute(
      new Request("http://localhost/api/profile")
    );
    expect(profileRes.status).toBe(401);

    const familyRes = await getFamilyDashboardRoute(
      new Request("http://localhost/api/family/dashboard")
    );
    expect(familyRes.status).toBe(401);
  });

  it("executes full Nori -> Milo -> Luna -> Nori collaboration cycle and enforces single active care plan", async () => {
    // 1. Onboarding profile + baseline medication
    const bundle = await completeOnboarding(aliceId, {
      fullName: "Alice Collab",
      preferredName: "Alice",
      dateOfBirth: "1951-04-12",
      timezone: "America/New_York",
      existingConditions: ["Hypertension"],
      allergies: [{ allergen: "Penicillin", severity: "moderate", source: "doctor_confirmed" }],
      medications: [
        {
          name: "Lisinopril",
          genericName: "lisinopril",
          dosage: "10 mg",
          frequency: "Once daily",
          scheduleTimes: ["07:00"],
          status: "active",
          source: "doctor_confirmed",
          confirmedByClinician: true,
        },
      ],
    });
    expect(bundle.profile.onboardingCompleted).toBe(true);
    expect(bundle.medications).toHaveLength(1);

    // 2. Milo creates upcoming Cardiology appointment
    const appt = await createAppointment(aliceId, {
      specialty: "Cardiology",
      doctorName: "Dr. Emily Carter",
      location: "Room 204",
      scheduledAt: new Date(Date.now() + 2 * 86400000).toISOString(),
      durationMinutes: 30,
      autoGeneratePrep: true,
    });
    expect((appt.prepTasks ?? []).length).toBeGreaterThanOrEqual(4);

    // 3. Nori logs recurring morning dizziness -> shares with Milo -> auto-adds question to Milo's appointment
    const checkInResult = await createDailyCheckIn(aliceId, {
      slot: "morning",
      inputMode: "voice",
      mood: "okay",
      symptoms: [
        {
          name: "Dizziness",
          severity: 3,
          timeOfDay: "morning",
          recurring: true,
        },
      ],
      notes: "Felt lightheaded after waking up.",
      measurements: {
        systolic: 125,
        diastolic: 80,
        heartRate: 72,
        sleepMinutes: 465,
        steps: 3240,
      },
    });
    expect(checkInResult.sharedObservationsCount).toBe(1);

    const miloMemories = await listSharedMemories(aliceId, {
      targetAgentId: "milo",
    });
    expect(miloMemories.some((m) => m.title.toLowerCase().includes("dizziness"))).toBe(true);

    const updatedAppt = await getAppointmentById(aliceId, appt.id);
    const dizzinessQuestion = (updatedAppt.doctorQuestions ?? []).find((q) =>
      q.question.toLowerCase().includes("dizziness")
    );
    expect(dizzinessQuestion).toBeDefined();
    expect(dizzinessQuestion?.sourceAgentId).toBe("nori");
    expect(dizzinessQuestion?.dataSource).toBe("ai_suggestion");
    expect(dizzinessQuestion?.confirmationStatus).toBe("unconfirmed");

    // 4. Luna records & processes Consultation #1 (mentioning Lisinopril 20 mg dose change)
    const consult1 = await createConsultation(aliceId, {
      title: "Cardiology Visit #1",
      doctorName: "Dr. Emily Carter",
      specialty: "Cardiology",
      appointmentId: appt.id,
      durationSeconds: 180,
      status: "recording",
    });

    const processed1 = await processConsultation(aliceId, consult1.id, {
      transcriptSegments: [
        {
          speaker: "Dr. Emily Carter",
          startSeconds: 10,
          endSeconds: 45,
          text: "Your blood pressure is stable. Let us review Lisinopril 20 mg in the morning.",
        },
        {
          speaker: "Dr. Emily Carter",
          startSeconds: 50,
          endSeconds: 95,
          text: "Please log your blood pressure every morning at 8 AM and follow up in two weeks.",
        },
      ],
      activateAsCarePlan: false,
    });

    expect(processed1.status).toBe("active");
    expect((processed1.transcriptSegments ?? []).length).toBe(2);
    expect((processed1.medicationReviews ?? []).length).toBeGreaterThanOrEqual(1);
    const lisinoprilReview = processed1.medicationReviews!.find((r) =>
      r.extractedMedicationName.toLowerCase().includes("lisinopril")
    );
    expect(lisinoprilReview?.changeType).toBe("dose_changed");
    expect(lisinoprilReview?.safetyDisclaimer).toContain("openFDA");

    // 5. Activate Care Plan from Consultation #1 -> forwards confirmed tasks to Nori
    const activated1 = await activateCarePlan(aliceId, {
      consultationId: consult1.id,
      confirmedByPatient: true,
      syncTasksToNori: true,
    });
    expect(activated1.carePlan.status).toBe("active");
    expect(activated1.forwardedRoutineTasksCount).toBeGreaterThanOrEqual(1);

    const noriTasks = await listRoutineTasks(aliceId);
    expect(noriTasks.some((t) => t.carePlanId === activated1.carePlan.id)).toBe(true);

    // 6. Luna creates Consultation #2 and activates a SECOND care plan ->
    // MUST archive Care Plan #1 & Consultation #1 while preserving history (ONLY ONE active care plan!)
    const consult2 = await createConsultation(aliceId, {
      title: "Cardiology Follow-up #2",
      doctorName: "Dr. Emily Carter",
      specialty: "Cardiology",
      durationSeconds: 140,
      status: "recording",
    });
    await processConsultation(aliceId, consult2.id, {
      transcriptText:
        "Follow up check. Continue daily blood pressure logging and evening check-in.",
      activateAsCarePlan: true,
    });

    const allPlans = await listCarePlans(aliceId);
    const activePlans = allPlans.filter((p) => p.status === "active");
    const archivedPlans = allPlans.filter((p) => p.status === "archived");
    expect(activePlans).toHaveLength(1);
    expect(activePlans[0].consultationId).toBe(consult2.id);
    expect(archivedPlans).toHaveLength(1);
    expect(archivedPlans[0].consultationId).toBe(consult1.id);

    // Verify historical consultation #1 is preserved (archived, not deleted)
    const allConsults = await listConsultations(aliceId);
    expect(allConsults).toHaveLength(2);
    expect(
      allConsults.find((c) => c.id === consult1.id)?.status
    ).toBe("archived");

    // 7. Verify unified overview aggregates everything cleanly
    const overview = await getDashboardOverview(aliceId);
    expect(overview.patient.preferredName).toBe("Alice");
    expect(overview.latestVitals.heartRateBpm).toBe(72);
    expect(overview.latestVitals.sleepFormatted).toBe("7h 45m");

    // 8. Strict Ownership Boundary: Bob CANNOT access or mutate Alice's records!
    const aliceMed = await createMedication(aliceId, {
      name: "Amlodipine",
      dosage: "5 mg",
      scheduleTimes: ["07:00"],
      status: "active",
      source: "patient_reported",
      confirmedByClinician: false,
    });

    await expect(
      updateMedication(bobId, aliceMed.id, { dosage: "999 mg" })
    ).rejects.toMatchObject({ status: 404 });

    await expect(
      updateAppointment(bobId, appt.id, { status: "cancelled" })
    ).rejects.toMatchObject({ status: 404 });

    await expect(
      getConsultationById(bobId, consult1.id)
    ).rejects.toMatchObject({ status: 404 });
  });
});
