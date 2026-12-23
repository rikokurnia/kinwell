import { z } from "zod";
import {
  AgentIdSchema,
  ConfirmationStatusSchema,
  DataSourceSchema,
  ISODateTimeStringSchema,
  UUIDSchema,
} from "./common";

export const AppointmentStatusSchema = z.enum([
  "upcoming",
  "completed",
  "cancelled",
  "rescheduled",
]);
export type AppointmentStatus = z.infer<typeof AppointmentStatusSchema>;

export const PrepTaskSchema = z.object({
  id: UUIDSchema,
  appointmentId: UUIDSchema,
  userId: z.string(),
  title: z.string().min(1).max(200),
  completed: z.boolean(),
  completedAt: z.string().nullable(),
  sortOrder: z.number().int(),
  source: DataSourceSchema,
  createdAt: z.string(),
});
export type PrepTask = z.infer<typeof PrepTaskSchema>;

export const DoctorQuestionSchema = z.object({
  id: UUIDSchema,
  appointmentId: UUIDSchema,
  userId: z.string(),
  question: z.string().min(1).max(500),
  rationale: z.string().max(500).nullable(),
  sourceAgentId: AgentIdSchema.nullable(),
  sourceMemoryId: UUIDSchema.nullable(),
  dataSource: DataSourceSchema,
  confirmationStatus: ConfirmationStatusSchema,
  asked: z.boolean(),
  answerNotes: z.string().max(1000).nullable(),
  createdAt: z.string(),
});
export type DoctorQuestion = z.infer<typeof DoctorQuestionSchema>;

export const AppointmentSchema = z.object({
  id: UUIDSchema,
  userId: z.string(),
  title: z.string().min(1).max(160),
  specialty: z.string().min(1).max(120),
  doctorName: z.string().min(1).max(120),
  clinicName: z.string().max(160).nullable(),
  location: z.string().max(160).nullable(),
  scheduledAt: z.string(),
  durationMinutes: z.number().int().min(5).max(480),
  status: AppointmentStatusSchema,
  reminderAt: z.string().nullable(),
  notes: z.string().max(2000).nullable(),
  consultationId: UUIDSchema.nullable(),
  prepTasks: z.array(PrepTaskSchema).optional(),
  doctorQuestions: z.array(DoctorQuestionSchema).optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Appointment = z.infer<typeof AppointmentSchema>;

export const CreateAppointmentSchema = z.object({
  title: z.string().min(1).max(160).optional(),
  specialty: z.string().min(1).max(120),
  doctorName: z.string().min(1).max(120),
  clinicName: z.string().max(160).nullable().optional(),
  location: z.string().max(160).nullable().optional(),
  scheduledAt: ISODateTimeStringSchema,
  durationMinutes: z.number().int().min(5).max(480).default(30),
  reminderAt: ISODateTimeStringSchema.nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
  autoGeneratePrep: z.boolean().default(true),
});
export type CreateAppointmentInput = z.infer<typeof CreateAppointmentSchema>;

export const UpdateAppointmentSchema = CreateAppointmentSchema.omit({
  autoGeneratePrep: true,
})
  .partial()
  .extend({
    status: AppointmentStatusSchema.optional(),
  });
export type UpdateAppointmentInput = z.infer<typeof UpdateAppointmentSchema>;

export const CreatePrepTaskSchema = z.object({
  title: z.string().min(1).max(200),
  sortOrder: z.number().int().optional(),
  source: DataSourceSchema.default("patient_reported"),
});
export type CreatePrepTaskInput = z.infer<typeof CreatePrepTaskSchema>;

export const UpdatePrepTaskSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  completed: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
});
export type UpdatePrepTaskInput = z.infer<typeof UpdatePrepTaskSchema>;

export const CreateDoctorQuestionSchema = z.object({
  question: z.string().min(1).max(500),
  rationale: z.string().max(500).nullable().optional(),
  sourceAgentId: AgentIdSchema.nullable().optional(),
  sourceMemoryId: UUIDSchema.nullable().optional(),
  dataSource: DataSourceSchema.default("patient_reported"),
  confirmationStatus: ConfirmationStatusSchema.default("confirmed_by_patient"),
});
export type CreateDoctorQuestionInput = z.infer<typeof CreateDoctorQuestionSchema>;

export const UpdateDoctorQuestionSchema = z.object({
  question: z.string().min(1).max(500).optional(),
  rationale: z.string().max(500).nullable().optional(),
  confirmationStatus: ConfirmationStatusSchema.optional(),
  asked: z.boolean().optional(),
  answerNotes: z.string().max(1000).nullable().optional(),
});
export type UpdateDoctorQuestionInput = z.infer<typeof UpdateDoctorQuestionSchema>;

export const MiloDashboardSchema = z.object({
  nextAppointment: AppointmentSchema.nullable(),
  upcomingAppointments: z.array(AppointmentSchema),
  pastAppointments: z.array(AppointmentSchema),
  checklistProgress: z.object({
    completed: z.number().int().nonnegative(),
    total: z.number().int().nonnegative(),
  }),
  suggestedQuestionsFromNori: z.array(DoctorQuestionSchema),
});
export type MiloDashboard = z.infer<typeof MiloDashboardSchema>;
