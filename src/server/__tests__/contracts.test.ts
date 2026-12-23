import { describe, expect, it } from "vitest";
import {
  CompleteOnboardingSchema,
  CreateAppointmentSchema,
  CreateFamilyShareLinkSchema,
  CreateHealthMeasurementSchema,
  ProcessConsultationSchema,
} from "@/contracts";

describe("Kinwell Shared API Contracts", () => {
  it("validates blood pressure requires both systolic and diastolic", () => {
    const missingDiastolic = CreateHealthMeasurementSchema.safeParse({
      type: "blood_pressure",
      systolic: 125,
    });
    expect(missingDiastolic.success).toBe(false);

    const validBp = CreateHealthMeasurementSchema.safeParse({
      type: "blood_pressure",
      systolic: 125,
      diastolic: 80,
    });
    expect(validBp.success).toBe(true);
  });

  it("validates non-BP measurements require numericValue", () => {
    const missingValue = CreateHealthMeasurementSchema.safeParse({
      type: "heart_rate",
    });
    expect(missingValue.success).toBe(false);

    const validHr = CreateHealthMeasurementSchema.safeParse({
      type: "heart_rate",
      numericValue: 72,
    });
    expect(validHr.success).toBe(true);
  });

  it("validates complete onboarding payload", () => {
    const parsed = CompleteOnboardingSchema.safeParse({
      fullName: "Alice Henderson",
      preferredName: "Alice",
      dateOfBirth: "1951-04-12",
      timezone: "America/New_York",
      existingConditions: ["Hypertension"],
      allergies: [{ allergen: "Penicillin", severity: "moderate" }],
      medications: [{ name: "Lisinopril", dosage: "10 mg" }],
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects family share link with empty visibleSections", () => {
    const parsed = CreateFamilyShareLinkSchema.safeParse({
      label: "Daniel",
      visibleSections: [],
      expiresInHours: 48,
    });
    expect(parsed.success).toBe(false);
  });

  it("validates appointment and consultation processing contracts", () => {
    const appt = CreateAppointmentSchema.safeParse({
      specialty: "Cardiology",
      doctorName: "Dr. Emily Carter",
      scheduledAt: "2026-12-24T15:00:00.000Z",
    });
    expect(appt.success).toBe(true);

    const proc = ProcessConsultationSchema.safeParse({
      transcriptText: "Doctor reviewed blood pressure and Lisinopril 10 mg daily.",
      activateAsCarePlan: false,
    });
    expect(proc.success).toBe(true);
  });
});
