import { z } from "zod";
import {
  ConfirmationStatusSchema,
  DataSourceSchema,
  ISODateStringSchema,
  ISODateTimeStringSchema,
  UUIDSchema,
} from "./common";

export const SymptomEntrySchema = z.object({
  name: z.string().min(1).max(120),
  severity: z.number().int().min(1).max(5),
  timeOfDay: z.enum(["morning", "afternoon", "evening", "night", "all_day"]).optional(),
  recurring: z.boolean().default(false),
  notes: z.string().max(400).optional(),
});
export type SymptomEntry = z.infer<typeof SymptomEntrySchema>;

export const DailyCheckInSchema = z.object({
  id: UUIDSchema,
  userId: z.string(),
  checkInDate: ISODateStringSchema,
  slot: z.enum(["morning", "afternoon", "evening", "ad_hoc"]),
  inputMode: z.enum(["voice", "text"]),
  mood: z.enum(["great", "good", "okay", "tired", "unwell"]).nullable(),
  energyLevel: z.number().int().min(1).max(5).nullable(),
  symptoms: z.array(SymptomEntrySchema),
  summary: z.string().nullable(),
  notes: z.string().max(2000).nullable(),
  audioRecordingId: UUIDSchema.nullable(),
  sharedWithMilo: z.boolean(),
  createdAt: z.string(),
});
export type DailyCheckIn = z.infer<typeof DailyCheckInSchema>;

export const CreateDailyCheckInSchema = z.object({
  checkInDate: ISODateStringSchema.optional(),
  slot: z.enum(["morning", "afternoon", "evening", "ad_hoc"]).default("morning"),
  inputMode: z.enum(["voice", "text"]).default("text"),
  mood: z.enum(["great", "good", "okay", "tired", "unwell"]).nullable().optional(),
  energyLevel: z.number().int().min(1).max(5).nullable().optional(),
  symptoms: z.array(SymptomEntrySchema).default([]),
  notes: z.string().max(2000).nullable().optional(),
  audioRecordingId: UUIDSchema.nullable().optional(),
  measurements: z
    .object({
      systolic: z.number().int().min(50).max(260).optional(),
      diastolic: z.number().int().min(30).max(160).optional(),
      heartRate: z.number().int().min(30).max(220).optional(),
      sleepMinutes: z.number().int().min(0).max(1440).optional(),
      steps: z.number().int().min(0).max(100000).optional(),
    })
    .optional(),
});
export type CreateDailyCheckInInput = z.infer<typeof CreateDailyCheckInSchema>;

export const MeasurementTypeSchema = z.enum([
  "blood_pressure",
  "heart_rate",
  "sleep",
  "steps",
  "weight",
  "blood_glucose",
]);
export type MeasurementType = z.infer<typeof MeasurementTypeSchema>;

export const HealthMeasurementSchema = z.object({
  id: UUIDSchema,
  userId: z.string(),
  checkInId: UUIDSchema.nullable(),
  measuredAt: z.string(),
  type: MeasurementTypeSchema,
  systolic: z.number().int().nullable(),
  diastolic: z.number().int().nullable(),
  numericValue: z.number().nullable(),
  unit: z.string(),
  source: DataSourceSchema,
  notes: z.string().max(500).nullable(),
  createdAt: z.string(),
});
export type HealthMeasurement = z.infer<typeof HealthMeasurementSchema>;

export const CreateHealthMeasurementSchema = z
  .object({
    type: MeasurementTypeSchema,
    measuredAt: ISODateTimeStringSchema.optional(),
    systolic: z.number().int().min(50).max(260).nullable().optional(),
    diastolic: z.number().int().min(30).max(160).nullable().optional(),
    numericValue: z.number().min(0).max(200000).nullable().optional(),
    unit: z.string().min(1).max(32).optional(),
    source: DataSourceSchema.default("patient_reported"),
    notes: z.string().max(500).nullable().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.type === "blood_pressure") {
      if (val.systolic == null || val.diastolic == null) {
        ctx.addIssue({
          code: "custom",
          message: "Blood pressure requires both systolic and diastolic values",
        });
      }
    } else if (val.numericValue == null) {
      ctx.addIssue({
        code: "custom",
        message: `${val.type} requires numericValue`,
      });
    }
  });
export type CreateHealthMeasurementInput = z.infer<
  typeof CreateHealthMeasurementSchema
>;

export const RoutineTaskCategorySchema = z.enum([
  "medication",
  "measurement",
  "check_in",
  "exercise",
  "hydration",
  "follow_up",
]);
export type RoutineTaskCategory = z.infer<typeof RoutineTaskCategorySchema>;

export const RoutineTaskSchema = z.object({
  id: UUIDSchema,
  userId: z.string(),
  carePlanId: UUIDSchema.nullable(),
  medicationId: UUIDSchema.nullable(),
  title: z.string().min(1).max(200),
  category: RoutineTaskCategorySchema,
  scheduledDate: ISODateStringSchema,
  scheduledTime: z.string(),
  scheduledLabel: z.string(),
  completed: z.boolean(),
  completedAt: z.string().nullable(),
  dataSource: DataSourceSchema,
  confirmationStatus: ConfirmationStatusSchema,
  isRecurring: z.boolean(),
  createdAt: z.string(),
});
export type RoutineTask = z.infer<typeof RoutineTaskSchema>;

export const CreateRoutineTaskSchema = z.object({
  title: z.string().min(1).max(200),
  category: RoutineTaskCategorySchema.default("follow_up"),
  scheduledDate: ISODateStringSchema.optional(),
  scheduledTime: z.string().regex(/^\d{2}:\d{2}$/, "Expected HH:MM").default("08:00"),
  scheduledLabel: z.string().max(40).optional(),
  carePlanId: UUIDSchema.nullable().optional(),
  medicationId: UUIDSchema.nullable().optional(),
  dataSource: DataSourceSchema.default("patient_reported"),
  confirmationStatus: ConfirmationStatusSchema.default("confirmed_by_patient"),
  isRecurring: z.boolean().default(false),
});
export type CreateRoutineTaskInput = z.infer<typeof CreateRoutineTaskSchema>;

export const UpdateRoutineTaskSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  scheduledTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  scheduledLabel: z.string().max(40).optional(),
  completed: z.boolean().optional(),
  confirmationStatus: ConfirmationStatusSchema.optional(),
});
export type UpdateRoutineTaskInput = z.infer<typeof UpdateRoutineTaskSchema>;

export const ChartRangeSchema = z.enum(["7d", "14d", "30d"]).default("7d");
export type ChartRange = z.infer<typeof ChartRangeSchema>;

export const HealthChartsResponseSchema = z.object({
  range: ChartRangeSchema,
  bloodPressure: z.object({
    latest: z
      .object({
        systolic: z.number().int(),
        diastolic: z.number().int(),
        measuredAt: z.string(),
      })
      .nullable(),
    points: z.array(
      z.object({
        date: ISODateStringSchema,
        label: z.string(),
        systolic: z.number().int(),
        diastolic: z.number().int(),
      })
    ),
  }),
  heartRate: z.object({
    latest: z.number().int().nullable(),
    unit: z.literal("bpm"),
    points: z.array(
      z.object({
        date: ISODateStringSchema,
        label: z.string(),
        value: z.number().int(),
      })
    ),
  }),
  sleep: z.object({
    latestMinutes: z.number().int().nullable(),
    latestFormatted: z.string().nullable(),
    points: z.array(
      z.object({
        date: ISODateStringSchema,
        label: z.string(),
        minutes: z.number().int(),
      })
    ),
  }),
  steps: z.object({
    latest: z.number().int().nullable(),
    points: z.array(
      z.object({
        date: ISODateStringSchema,
        label: z.string(),
        value: z.number().int(),
      })
    ),
  }),
});
export type HealthChartsResponse = z.infer<typeof HealthChartsResponseSchema>;

export const NoriDashboardSchema = z.object({
  todayDate: ISODateStringSchema,
  routineTasks: z.array(RoutineTaskSchema),
  routineProgress: z.object({
    completed: z.number().int().nonnegative(),
    total: z.number().int().nonnegative(),
  }),
  recentCheckIns: z.array(DailyCheckInSchema),
  charts: HealthChartsResponseSchema,
  nextCheckInLabel: z.string().nullable(),
});
export type NoriDashboard = z.infer<typeof NoriDashboardSchema>;
