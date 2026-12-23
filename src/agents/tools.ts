import { tool, type ToolSet } from "ai";
import { z } from "zod";
import type { AgentId } from "@/contracts/common";
import { listSharedMemories, recordSharedMemory } from "@/server/context-hub";
import {
  activateCarePlan,
  getConsultationById,
  listConsultations,
} from "@/server/luna-service";
import {
  createAppointment,
  createDoctorQuestion,
  createPrepTask,
  generateAppointmentPrep,
  listAppointments,
} from "@/server/milo-service";
import {
  createDailyCheckIn,
  createHealthMeasurement,
  getHealthCharts,
  listRoutineTasks,
  updateRoutineTask,
} from "@/server/nori-service";
import {
  lookupOpenFdaDrugLabel,
  OPENFDA_SAFETY_DISCLAIMER,
} from "@/server/openfda";

export function buildToolsForAgent(agentId: AgentId, userId: string): ToolSet {
  if (agentId === "milo") {
    return {
      listUpcomingAppointments: tool({
        description:
          "List the patient's scheduled appointments including checklists and doctor questions.",
        inputSchema: z.object({}),
        execute: async () => {
          const all = await listAppointments(userId);
          return all.filter((a) => a.status === "upcoming");
        },
      }),
      createAppointment: tool({
        description:
          "Schedule a new medical appointment and optionally auto-generate preparation checklist and doctor questions.",
        inputSchema: z.object({
          specialty: z.string(),
          doctorName: z.string(),
          location: z.string().optional(),
          scheduledAt: z.string().describe("ISO 8601 datetime with timezone offset"),
          notes: z.string().optional(),
        }),
        execute: async (input) =>
          createAppointment(userId, {
            specialty: input.specialty,
            doctorName: input.doctorName,
            location: input.location ?? null,
            scheduledAt: input.scheduledAt,
            durationMinutes: 30,
            notes: input.notes ?? null,
            autoGeneratePrep: true,
          }),
      }),
      addPreparationTask: tool({
        description: "Add a checklist item to help the patient prepare for an appointment.",
        inputSchema: z.object({
          appointmentId: z.string().uuid(),
          title: z.string(),
        }),
        execute: async (input) =>
          createPrepTask(userId, input.appointmentId, {
            title: input.title,
            source: "ai_suggestion",
          }),
      }),
      addDoctorQuestion: tool({
        description:
          "Add a suggested question for the patient to ask their doctor at an appointment.",
        inputSchema: z.object({
          appointmentId: z.string().uuid(),
          question: z.string(),
          rationale: z.string().optional(),
        }),
        execute: async (input) =>
          createDoctorQuestion(userId, input.appointmentId, {
            question: input.question,
            rationale: input.rationale ?? null,
            sourceAgentId: "milo",
            dataSource: "ai_suggestion",
            confirmationStatus: "unconfirmed",
          }),
      }),
      generateAppointmentPreparation: tool({
        description:
          "Generate preparation tasks and doctor questions using recent observations shared by Nori and pending reviews from Luna.",
        inputSchema: z.object({
          appointmentId: z.string().uuid(),
        }),
        execute: async (input) =>
          generateAppointmentPrep(userId, input.appointmentId),
      }),
      readSharedObservations: tool({
        description:
          "Read structured shared memory observations sent from Nori and Luna.",
        inputSchema: z.object({}),
        execute: async () =>
          listSharedMemories(userId, { targetAgentId: "milo", limit: 10 }),
      }),
    };
  }

  if (agentId === "luna") {
    return {
      listConsultations: tool({
        description:
          "List the patient's recorded and historical doctor consultation sessions.",
        inputSchema: z.object({}),
        execute: async () => listConsultations(userId),
      }),
      getConsultationDetails: tool({
        description:
          "Retrieve full transcript segments, highlights, action items, and medication reviews for a consultation.",
        inputSchema: z.object({
          consultationId: z.string().uuid(),
        }),
        execute: async (input) =>
          getConsultationById(userId, input.consultationId),
      }),
      lookupOfficialDrugLabel: tool({
        description:
          "Fetch official FDA drug labeling excerpts via openFDA with source URL and uncertainty notes. Never treats openFDA as a complete interaction checker or guarantees safety.",
        inputSchema: z.object({
          medicationName: z.string(),
        }),
        execute: async (input) => {
          const label = await lookupOpenFdaDrugLabel(input.medicationName);
          return {
            ...label,
            safetyDisclaimer: OPENFDA_SAFETY_DISCLAIMER,
          };
        },
      }),
      activateCarePlanFromConsultation: tool({
        description:
          "Archive any previous care plan, activate a single new care plan from a consultation, and forward confirmed follow-up tasks to Nori.",
        inputSchema: z.object({
          consultationId: z.string().uuid(),
          title: z.string().optional(),
          confirmedByPatient: z.boolean().default(true),
        }),
        execute: async (input) =>
          activateCarePlan(userId, {
            consultationId: input.consultationId,
            title: input.title,
            confirmedByPatient: input.confirmedByPatient,
            syncTasksToNori: true,
          }),
      }),
      shareMedicationOrVisitNote: tool({
        description:
          "Record a structured note in cross-agent shared memory for Milo and Nori.",
        inputSchema: z.object({
          title: z.string(),
          summary: z.string(),
          isClinicianConfirmed: z.boolean().default(false),
        }),
        execute: async (input) =>
          recordSharedMemory({
            userId,
            sourceAgentId: "luna",
            targetAgentIds: ["milo", "nori"],
            category: "consultation_instruction",
            title: input.title,
            summary: input.summary,
            dataSource: input.isClinicianConfirmed
              ? "doctor_confirmed"
              : "ai_suggestion",
            confirmationStatus: input.isClinicianConfirmed
              ? "confirmed_by_clinician"
              : "unconfirmed",
            severity: "low",
          }),
      }),
    };
  }

  // Nori tools
  return {
    logDailyCheckIn: tool({
      description:
        "Save a daily check-in with mood, symptoms, and optional vitals. Automatically shares recurring or notable symptoms with Milo.",
      inputSchema: z.object({
        slot: z.enum(["morning", "afternoon", "evening", "ad_hoc"]).default("morning"),
        mood: z.enum(["great", "good", "okay", "tired", "unwell"]).optional(),
        symptoms: z
          .array(
            z.object({
              name: z.string(),
              severity: z.number().int().min(1).max(5),
              timeOfDay: z
                .enum(["morning", "afternoon", "evening", "night", "all_day"])
                .optional(),
              recurring: z.boolean().default(false),
            })
          )
          .default([]),
        notes: z.string().optional(),
        systolic: z.number().int().optional(),
        diastolic: z.number().int().optional(),
        heartRate: z.number().int().optional(),
        sleepMinutes: z.number().int().optional(),
        steps: z.number().int().optional(),
      }),
      execute: async (input) =>
        createDailyCheckIn(userId, {
          slot: input.slot,
          inputMode: "text",
          mood: input.mood ?? null,
          symptoms: input.symptoms,
          notes: input.notes ?? null,
          measurements: {
            systolic: input.systolic,
            diastolic: input.diastolic,
            heartRate: input.heartRate,
            sleepMinutes: input.sleepMinutes,
            steps: input.steps,
          },
        }),
    }),
    logHealthMeasurement: tool({
      description:
        "Record a blood pressure, heart rate, sleep, steps, weight, or glucose measurement.",
      inputSchema: z.object({
        type: z.enum([
          "blood_pressure",
          "heart_rate",
          "sleep",
          "steps",
          "weight",
          "blood_glucose",
        ]),
        systolic: z.number().int().optional(),
        diastolic: z.number().int().optional(),
        numericValue: z.number().optional(),
        notes: z.string().optional(),
      }),
      execute: async (input) =>
        createHealthMeasurement(userId, {
          type: input.type,
          systolic: input.systolic ?? null,
          diastolic: input.diastolic ?? null,
          numericValue: input.numericValue ?? null,
          source: "patient_reported",
          notes: input.notes ?? null,
        }),
    }),
    getHealthTrendCharts: tool({
      description:
        "Get daily and historical blood pressure, heart rate, sleep, and step trends.",
      inputSchema: z.object({
        range: z.enum(["7d", "14d", "30d"]).default("7d"),
      }),
      execute: async (input) => getHealthCharts(userId, input.range),
    }),
    getTodayRoutineTasks: tool({
      description: "Get the patient's daily routine and medication reminder tasks.",
      inputSchema: z.object({}),
      execute: async () => listRoutineTasks(userId),
    }),
    completeRoutineTask: tool({
      description: "Mark one of today's routine tasks as completed.",
      inputSchema: z.object({
        taskId: z.string().uuid(),
        completed: z.boolean().default(true),
      }),
      execute: async (input) =>
        updateRoutineTask(userId, input.taskId, { completed: input.completed }),
    }),
    shareSymptomWithMilo: tool({
      description:
        "Explicitly share an observation with Milo so it is included in the patient's next doctor visit questions.",
      inputSchema: z.object({
        title: z.string(),
        summary: z.string(),
        suggestedQuestion: z.string(),
        severity: z.enum(["low", "medium", "high"]).default("medium"),
      }),
      execute: async (input) =>
        recordSharedMemory({
          userId,
          sourceAgentId: "nori",
          targetAgentIds: ["milo", "luna"],
          category: "symptom_observation",
          title: input.title,
          summary: input.summary,
          dataSource: "patient_reported",
          confirmationStatus: "confirmed_by_patient",
          severity: input.severity,
          metadata: {
            suggestedQuestion: input.suggestedQuestion,
          },
        }),
    }),
  };
}
