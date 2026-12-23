import "dotenv/config";
import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb, schema } from "./index";
import { hashSecretToken } from "@/server/family-service";
import {
  OPENFDA_SAFETY_DISCLAIMER,
  OPENFDA_UNCERTAINTY_STATEMENT,
} from "@/server/openfda";

export const DEMO_ALICE_USER_ID = "demo_alice_primary";
export const DEMO_ALICE_EMAIL = "alice@demo.kinwell.app";
export const DEMO_DANIEL_INVITE_TOKEN = "kinwell_demo_daniel_alice_share_token_v1";

function daysAgoDate(daysAgo: number, hour = 8, minute = 0): Date {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - daysAgo);
  d.setUTCHours(hour, minute, 0, 0);
  return d;
}

function isoDateOffset(daysOffset: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

export async function seedAliceDemoData() {
  if (
    process.env.NODE_ENV === "production" &&
    process.env.ENABLE_DEMO_SEED !== "true"
  ) {
    throw new Error(
      "Refusing to seed demo data in production without ENABLE_DEMO_SEED=true."
    );
  }

  const db = getDb();

  // Remove only the isolated demo user (cascade cleans all demo domain records, never touches real users)
  await db.delete(schema.user).where(eq(schema.user.id, DEMO_ALICE_USER_ID));

  // 1. User & Patient Profile
  await db.insert(schema.user).values({
    id: DEMO_ALICE_USER_ID,
    name: "Alice Henderson",
    email: DEMO_ALICE_EMAIL,
    emailVerified: true,
    image: null,
  });

  await db.insert(schema.patientProfiles).values({
    userId: DEMO_ALICE_USER_ID,
    fullName: "Alice Henderson",
    preferredName: "Alice",
    dateOfBirth: "1951-04-12",
    timezone: "America/New_York",
    existingConditions: ["Hypertension", "Mild Osteoarthritis"],
    healthPreferences: {
      preferredCheckInTime: "08:00",
      eveningCheckInTime: "19:00",
      voiceSpeed: 0.92,
      reminderChannel: "both",
      preferredLanguage: "en",
      largeTextPreferred: true,
      notes: "Prefers calm voice summaries and morning medication reminders at 7 AM.",
    },
    onboardingCompleted: true,
    isDemoData: true,
  });

  // 2. Allergies & Medications
  await db.insert(schema.allergies).values([
    {
      userId: DEMO_ALICE_USER_ID,
      allergen: "Penicillin",
      reaction: "Skin rash",
      severity: "moderate",
      source: "doctor_confirmed",
      notes: "Confirmed in prior primary care chart.",
    },
  ]);

  const [lisinopril] = await db
    .insert(schema.medications)
    .values([
      {
        userId: DEMO_ALICE_USER_ID,
        name: "Lisinopril",
        genericName: "lisinopril",
        dosage: "10 mg",
        frequency: "Once daily in the morning",
        scheduleTimes: ["07:00"],
        purpose: "Blood pressure management",
        prescribingDoctor: "Dr. Emily Carter",
        status: "active",
        source: "doctor_confirmed",
        confirmedByClinician: true,
        startedAt: isoDateOffset(-180),
        notes: "Take with a glass of water; rise slowly if feeling lightheaded.",
      },
      {
        userId: DEMO_ALICE_USER_ID,
        name: "Amlodipine",
        genericName: "amlodipine besylate",
        dosage: "5 mg",
        frequency: "Once daily in the morning",
        scheduleTimes: ["07:00"],
        purpose: "Blood pressure support",
        prescribingDoctor: "Dr. Emily Carter",
        status: "active",
        source: "doctor_confirmed",
        confirmedByClinician: true,
        startedAt: isoDateOffset(-90),
      },
      {
        userId: DEMO_ALICE_USER_ID,
        name: "Vitamin D3",
        genericName: "cholecalciferol",
        dosage: "1000 IU",
        frequency: "Once daily with breakfast",
        scheduleTimes: ["08:00"],
        purpose: "Bone health",
        prescribingDoctor: "Dr. Hannah Brooks",
        status: "active",
        source: "patient_reported",
        confirmedByClinician: false,
        startedAt: isoDateOffset(-120),
      },
    ])
    .returning();

  // 3. Nori Check-in & Shared Memory (recurring morning dizziness -> Milo)
  const todayIso = isoDateOffset(0);
  const [dizzinessCheckIn] = await db
    .insert(schema.dailyCheckIns)
    .values([
      {
        userId: DEMO_ALICE_USER_ID,
        checkInDate: isoDateOffset(-1),
        slot: "morning",
        inputMode: "voice",
        mood: "okay",
        energyLevel: 3,
        symptoms: [
          {
            name: "Dizziness",
            severity: 3,
            timeOfDay: "morning",
            recurring: true,
            notes: "Mild lightheadedness when standing up after breakfast.",
          },
        ],
        summary: "Reported recurring morning dizziness (3/5) after standing up.",
        notes: "Drank water and rested 5 minutes; felt steadier afterward.",
        sharedWithMilo: true,
        createdAt: daysAgoDate(1, 8, 15),
      },
      {
        userId: DEMO_ALICE_USER_ID,
        checkInDate: todayIso,
        slot: "morning",
        inputMode: "voice",
        mood: "good",
        energyLevel: 4,
        symptoms: [],
        summary: "Slept 7h 45m, blood pressure 125/80 mmHg, feeling steady this morning.",
        notes: "Completed morning medicines and logged blood pressure.",
        sharedWithMilo: false,
        createdAt: daysAgoDate(0, 8, 5),
      },
    ])
    .returning();

  const [dizzinessMemory] = await db
    .insert(schema.sharedMemories)
    .values([
      {
        userId: DEMO_ALICE_USER_ID,
        sourceAgentId: "nori",
        targetAgentIds: ["milo", "luna"],
        category: "symptom_observation",
        title: "Recurring morning dizziness",
        summary:
          "Alice reported mild morning dizziness (3/5) on 2 recent mornings shortly after taking morning blood pressure medication.",
        dataSource: "patient_reported",
        confirmationStatus: "confirmed_by_patient",
        sourceRecordType: "daily_check_in",
        sourceRecordId: dizzinessCheckIn.id,
        severity: "medium",
        metadata: {
          symptomName: "Dizziness",
          timeOfDay: "morning",
          recurring: true,
          suggestedQuestion: "Why do I feel dizzy in the morning?",
        },
        isActive: true,
      },
    ])
    .returning();

  // 4. Milo Upcoming Appointment + Prep Checklist (2/4) + Nori-informed Doctor Question
  const tomorrow10Am = new Date();
  tomorrow10Am.setUTCDate(tomorrow10Am.getUTCDate() + 1);
  tomorrow10Am.setUTCHours(15, 0, 0, 0); // 10:00 AM EST

  const [cardiologyAppt] = await db
    .insert(schema.appointments)
    .values([
      {
        userId: DEMO_ALICE_USER_ID,
        title: "Cardiology Follow-up",
        specialty: "Cardiology",
        doctorName: "Dr. Emily Carter",
        clinicName: "Harbor Heart Clinic",
        location: "Room 204",
        scheduledAt: tomorrow10Am,
        durationMinutes: 30,
        status: "upcoming",
        reminderAt: daysAgoDate(0, 14, 0),
        notes: "Bring 7-day blood pressure log and review morning dizziness.",
      },
    ])
    .returning();

  await db.insert(schema.appointmentPrepTasks).values([
    {
      appointmentId: cardiologyAppt.id,
      userId: DEMO_ALICE_USER_ID,
      title: "Pack insurance card",
      completed: true,
      completedAt: daysAgoDate(0, 9, 0),
      sortOrder: 0,
      source: "ai_suggestion",
    },
    {
      appointmentId: cardiologyAppt.id,
      userId: DEMO_ALICE_USER_ID,
      title: "Save BP readings",
      completed: true,
      completedAt: daysAgoDate(0, 9, 5),
      sortOrder: 1,
      source: "ai_suggestion",
    },
    {
      appointmentId: cardiologyAppt.id,
      userId: DEMO_ALICE_USER_ID,
      title: "Bring medication list",
      completed: false,
      sortOrder: 2,
      source: "ai_suggestion",
    },
    {
      appointmentId: cardiologyAppt.id,
      userId: DEMO_ALICE_USER_ID,
      title: "Confirm transport",
      completed: false,
      sortOrder: 3,
      source: "ai_suggestion",
    },
  ]);

  await db.insert(schema.doctorQuestions).values([
    {
      appointmentId: cardiologyAppt.id,
      userId: DEMO_ALICE_USER_ID,
      question: "Why do I feel dizzy in the morning?",
      rationale:
        "Prepared by Milo from Nori's recent morning check-in notes about recurring lightheadedness.",
      sourceAgentId: "nori",
      sourceMemoryId: dizzinessMemory.id,
      dataSource: "ai_suggestion",
      confirmationStatus: "confirmed_by_patient",
      asked: false,
    },
  ]);

  // 5. Luna Consultations (1 archived historical + 1 active) & Single Active Care Plan
  const [archivedConsult] = await db
    .insert(schema.consultations)
    .values({
      userId: DEMO_ALICE_USER_ID,
      title: "Primary Care Annual Wellness Visit",
      doctorName: "Dr. Hannah Brooks",
      specialty: "Primary Care",
      recordedAt: daysAgoDate(41, 14, 0),
      durationSeconds: 310,
      status: "archived",
      summary:
        "Routine annual checkup. Recommended daily walking, hydration, and cardiology follow-up for blood pressure monitoring.",
      highlights: [
        {
          timestampSeconds: 35,
          timestampLabel: "00:35",
          title: "Routine blood work reviewed",
          category: "general",
        },
        {
          timestampSeconds: 185,
          timestampLabel: "03:05",
          title: "Cardiology referral discussed",
          category: "follow_up",
        },
      ],
      actionItems: [],
    })
    .returning();

  const [activeConsult] = await db
    .insert(schema.consultations)
    .values({
      userId: DEMO_ALICE_USER_ID,
      title: "Cardiology Visit — Blood Pressure & Medicine Review",
      doctorName: "Dr. Emily Carter",
      specialty: "Cardiology",
      recordedAt: daysAgoDate(6, 15, 0),
      durationSeconds: 220,
      status: "active",
      summary:
        "Dr. Emily Carter reviewed Alice's blood pressure logs (averaging 124/80 mmHg), confirmed continuing Lisinopril 10 mg each morning, and recommended logging blood pressure daily before the next follow-up.",
      highlights: [
        {
          timestampSeconds: 24,
          timestampLabel: "00:24",
          title: "Blood pressure discussed",
          detail: "Home systolic readings averaged 122-126 mmHg.",
          category: "vitals",
        },
        {
          timestampSeconds: 72,
          timestampLabel: "01:12",
          title: "Medication review",
          detail: "Continue Lisinopril 10 mg in the morning; confirm timing with pharmacist if dizziness persists.",
          category: "medication",
        },
        {
          timestampSeconds: 170,
          timestampLabel: "02:50",
          title: "Follow-up plan",
          detail: "Log morning blood pressure daily and check in each evening.",
          category: "follow_up",
        },
      ],
      actionItems: [
        {
          id: crypto.randomUUID(),
          text: "Take morning medicines at 7 AM",
          category: "medication",
          dataSource: "doctor_confirmed",
          confirmationStatus: "confirmed_by_patient",
          forwardedToNori: true,
        },
        {
          id: crypto.randomUUID(),
          text: "Log blood pressure every morning at 8 AM",
          category: "measurement",
          dataSource: "doctor_confirmed",
          confirmationStatus: "confirmed_by_patient",
          forwardedToNori: true,
        },
        {
          id: crypto.randomUUID(),
          text: "Complete evening check-in at 7 PM",
          category: "follow_up",
          dataSource: "doctor_confirmed",
          confirmationStatus: "confirmed_by_patient",
          forwardedToNori: true,
        },
      ],
    })
    .returning();

  await db.insert(schema.consultationTranscriptSegments).values([
    {
      consultationId: activeConsult.id,
      speaker: "Dr. Emily Carter",
      startSeconds: 0,
      endSeconds: 24,
      text: "Good morning Alice, thank you for bringing your blood pressure log today.",
      confidence: 0.97,
      sortOrder: 0,
    },
    {
      consultationId: activeConsult.id,
      speaker: "Dr. Emily Carter",
      startSeconds: 24,
      endSeconds: 72,
      text: "Your blood pressure has been steady around 125 over 80, which is a reassuring trend.",
      confidence: 0.96,
      sortOrder: 1,
    },
    {
      consultationId: activeConsult.id,
      speaker: "Dr. Emily Carter",
      startSeconds: 72,
      endSeconds: 145,
      text: "Let's continue Lisinopril 10 mg once each morning with water, and please confirm timing with your pharmacist if you notice morning dizziness.",
      confidence: 0.95,
      sortOrder: 2,
    },
    {
      consultationId: activeConsult.id,
      speaker: "Dr. Emily Carter",
      startSeconds: 170,
      endSeconds: 220,
      text: "For your follow-up plan, keep taking morning medicines at 7 AM, log blood pressure at 8 AM, and we will review together next week.",
      confidence: 0.96,
      sortOrder: 3,
    },
  ]);

  const [medReview] = await db
    .insert(schema.medicationReviews)
    .values({
      consultationId: activeConsult.id,
      userId: DEMO_ALICE_USER_ID,
      extractedMedicationName: "Lisinopril",
      extractedDosage: "10 mg",
      extractedFrequency: "Once daily in the morning",
      changeType: "unchanged",
      matchedExistingMedicationId: lisinopril.id,
      potentialConcerns: [
        {
          title: 'Recent symptom ("Dizziness") appears in official label information',
          severity: "caution",
          explanation:
            "Alice recently logged morning dizziness with Nori, and the official FDA label for Lisinopril lists dizziness/hypotension among possible adverse reactions.",
          uncertaintyNote:
            "A listed label side effect does not confirm the cause of your symptoms. Discuss with Dr. Emily Carter before changing your dose.",
          sourceUrl:
            "https://dailymed.nlm.nih.gov/dailymed/search.cfm?labeltype=all&query=lisinopril",
          sourceLabel: "openFDA / DailyMed Official Labeling",
        },
      ],
      checklist: [
        { id: "chk-1", label: "Medicine names matched", completed: true },
        { id: "chk-2", label: "Labels reviewed", completed: true },
        { id: "chk-3", label: "Confirm dose with pharmacist", completed: false },
      ],
      safetyDisclaimer: OPENFDA_SAFETY_DISCLAIMER,
      uncertaintyStatement: OPENFDA_UNCERTAINTY_STATEMENT,
      reviewStatus: "pending",
    })
    .returning();

  await db.insert(schema.openfdaReferences).values({
    medicationReviewId: medReview.id,
    queryTerm: "Lisinopril",
    brandName: "Zestril / Prinivil (Lisinopril)",
    genericName: "LISINOPRIL",
    manufacturerName: "Official FDA SPL Reference",
    setId: null,
    effectiveTime: "20250101",
    warningsExcerpt:
      "Hypotension: Symptomatic hypotension may occur, especially in volume- or salt-depleted patients. Monitor blood pressure and rise slowly if lightheaded.",
    drugInteractionsExcerpt:
      "Diuretics, potassium-sparing agents, NSAIDs, and lithium may interact with ACE inhibitors. Review all over-the-counter medicines with a pharmacist.",
    adverseReactionsExcerpt:
      "Commonly reported reactions include dizziness, headache, cough, and fatigue.",
    dosageExcerpt:
      "Hypertension initial and maintenance dosing is individualized by the prescribing clinician.",
    sourceUrl:
      "https://dailymed.nlm.nih.gov/dailymed/search.cfm?labeltype=all&query=lisinopril",
  });

  // Historical archived care plan + SINGLE active care plan
  await db.insert(schema.carePlans).values({
    userId: DEMO_ALICE_USER_ID,
    consultationId: archivedConsult.id,
    title: "Care Plan — Primary Care Annual Wellness Visit",
    summary: "Walk 20 minutes daily and schedule cardiology follow-up.",
    status: "archived",
    instructions: [],
    confirmedByPatient: true,
    activatedAt: daysAgoDate(41, 16, 0),
    archivedAt: daysAgoDate(6, 17, 0),
  });

  const [activePlan] = await db
    .insert(schema.carePlans)
    .values({
      userId: DEMO_ALICE_USER_ID,
      consultationId: activeConsult.id,
      title: "Care Plan — Cardiology Blood Pressure Routine",
      summary:
        "Take morning medicines at 7 AM, log blood pressure at 8 AM, and complete evening check-in at 7 PM.",
      status: "active",
      instructions: [
        {
          id: "inst-1",
          text: "Morning medicines at 7 AM",
          category: "medication",
          dataSource: "doctor_confirmed",
          confirmationStatus: "confirmed_by_patient",
        },
        {
          id: "inst-2",
          text: "Log blood pressure at 8 AM",
          category: "measurement",
          dataSource: "doctor_confirmed",
          confirmationStatus: "confirmed_by_patient",
        },
        {
          id: "inst-3",
          text: "Evening check-in at 7 PM",
          category: "follow_up",
          dataSource: "doctor_confirmed",
          confirmationStatus: "confirmed_by_patient",
        },
      ],
      confirmedByPatient: true,
      activatedAt: daysAgoDate(6, 17, 0),
    })
    .returning();

  // 6. Nori Today's Routine (2/3 done) & 7-Day Measurements
  await db.insert(schema.routineTasks).values([
    {
      userId: DEMO_ALICE_USER_ID,
      carePlanId: activePlan.id,
      medicationId: lisinopril.id,
      title: "Morning medicines",
      category: "medication",
      scheduledDate: todayIso,
      scheduledTime: "07:00",
      scheduledLabel: "7 AM",
      completed: true,
      completedAt: daysAgoDate(0, 7, 10),
      dataSource: "doctor_confirmed",
      confirmationStatus: "confirmed_by_patient",
      isRecurring: true,
    },
    {
      userId: DEMO_ALICE_USER_ID,
      carePlanId: activePlan.id,
      title: "Log blood pressure",
      category: "measurement",
      scheduledDate: todayIso,
      scheduledTime: "08:00",
      scheduledLabel: "8 AM",
      completed: true,
      completedAt: daysAgoDate(0, 8, 5),
      dataSource: "doctor_confirmed",
      confirmationStatus: "confirmed_by_patient",
      isRecurring: true,
    },
    {
      userId: DEMO_ALICE_USER_ID,
      carePlanId: activePlan.id,
      title: "Evening check-in",
      category: "check_in",
      scheduledDate: todayIso,
      scheduledTime: "19:00",
      scheduledLabel: "7 PM",
      completed: false,
      dataSource: "doctor_confirmed",
      confirmationStatus: "confirmed_by_patient",
      isRecurring: true,
    },
  ]);

  const sevenDayData = [
    { daysAgo: 6, sys: 124, dia: 80, hr: 71, sleep: 430, steps: 2850 },
    { daysAgo: 5, sys: 126, dia: 82, hr: 74, sleep: 455, steps: 3120 },
    { daysAgo: 4, sys: 121, dia: 79, hr: 70, sleep: 420, steps: 2740 },
    { daysAgo: 3, sys: 122, dia: 80, hr: 73, sleep: 460, steps: 3410 },
    { daysAgo: 2, sys: 124, dia: 82, hr: 71, sleep: 440, steps: 2990 },
    { daysAgo: 1, sys: 123, dia: 80, hr: 72, sleep: 450, steps: 3080 },
    { daysAgo: 0, sys: 125, dia: 80, hr: 72, sleep: 465, steps: 3240 },
  ];

  const measurementRows: Array<typeof schema.healthMeasurements.$inferInsert> = [];
  for (const day of sevenDayData) {
    const measuredAt = daysAgoDate(day.daysAgo, 8, 0);
    measurementRows.push(
      {
        userId: DEMO_ALICE_USER_ID,
        measuredAt,
        type: "blood_pressure",
        systolic: day.sys,
        diastolic: day.dia,
        numericValue: day.sys,
        unit: "mmHg",
        source: "patient_reported",
      },
      {
        userId: DEMO_ALICE_USER_ID,
        measuredAt,
        type: "heart_rate",
        numericValue: day.hr,
        unit: "bpm",
        source: "patient_reported",
      },
      {
        userId: DEMO_ALICE_USER_ID,
        measuredAt,
        type: "sleep",
        numericValue: day.sleep,
        unit: "minutes",
        source: "patient_reported",
      },
      {
        userId: DEMO_ALICE_USER_ID,
        measuredAt,
        type: "steps",
        numericValue: day.steps,
        unit: "steps",
        source: "patient_reported",
      }
    );
  }
  await db.insert(schema.healthMeasurements).values(measurementRows);

  // 7. Agent Conversations & Initial Thread Messages (Milo, Luna, Nori)
  const [miloConv, lunaConv, noriConv] = await db
    .insert(schema.agentConversations)
    .values([
      {
        userId: DEMO_ALICE_USER_ID,
        agentId: "milo",
        title: "Milo — Appointments",
        lastMessagePreview: "Ready for tomorrow's visit?",
        lastMessageAt: daysAgoDate(0, 9, 30),
        unreadCount: 1,
      },
      {
        userId: DEMO_ALICE_USER_ID,
        agentId: "luna",
        title: "Luna — Visit notes & medicines",
        lastMessagePreview: "Your visit summary is ready.",
        lastMessageAt: daysAgoDate(0, 9, 15),
        unreadCount: 0,
      },
      {
        userId: DEMO_ALICE_USER_ID,
        agentId: "nori",
        title: "Nori — Daily check-ins",
        lastMessagePreview: "How did you sleep, Alice?",
        lastMessageAt: daysAgoDate(0, 8, 0),
        unreadCount: 0,
      },
    ])
    .returning();

  await db.insert(schema.agentMessages).values([
    {
      conversationId: miloConv.id,
      userId: DEMO_ALICE_USER_ID,
      agentId: "milo",
      role: "assistant",
      content:
        "Ready for tomorrow's Cardiology visit with Dr. Emily Carter at 10 AM in Room 204? I added a question about your morning dizziness from Nori's notes.",
      inputMode: "text",
      createdAt: daysAgoDate(0, 9, 30),
    },
    {
      conversationId: lunaConv.id,
      userId: DEMO_ALICE_USER_ID,
      agentId: "luna",
      role: "assistant",
      content:
        "Your visit summary is ready. I also reviewed official FDA label info for Lisinopril — please confirm your morning timing with your pharmacist or Dr. Carter.",
      inputMode: "text",
      createdAt: daysAgoDate(0, 9, 15),
    },
    {
      conversationId: noriConv.id,
      userId: DEMO_ALICE_USER_ID,
      agentId: "nori",
      role: "assistant",
      content:
        "How did you sleep, Alice? You logged 7 hours and 45 minutes and blood pressure 125/80 mmHg this morning.",
      inputMode: "text",
      createdAt: daysAgoDate(0, 8, 0),
    },
  ]);

  // 8. Demo Family Share Link for Daniel (expires in 30 days)
  await db.insert(schema.familyShareLinks).values({
    patientUserId: DEMO_ALICE_USER_ID,
    label: "Daniel's Family Care Link",
    recipientName: "Daniel",
    tokenHash: hashSecretToken(DEMO_DANIEL_INVITE_TOKEN),
    visibleSections: [
      "overview",
      "vitals",
      "routine",
      "appointments",
      "visit_summaries",
      "medications",
    ],
    expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    redeemedCount: 0,
  });

  console.log("[Kinwell Demo Seed] Seeded Alice demo account cleanly.");
  console.log(`  Patient User ID : ${DEMO_ALICE_USER_ID}`);
  console.log(`  Patient Email   : ${DEMO_ALICE_EMAIL}`);
  console.log(`  Demo Family Link: /family/invite/${DEMO_DANIEL_INVITE_TOKEN}`);
}

const isDirectExecution =
  typeof process !== "undefined" &&
  process.argv[1]?.replace(/\\/g, "/").endsWith("seed-demo.ts");

if (isDirectExecution) {
  seedAliceDemoData()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("[Kinwell Demo Seed Error]", err);
      process.exit(1);
    });
}
