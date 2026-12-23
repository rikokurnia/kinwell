import { z } from "zod";

export const UUIDSchema = z.string().uuid();
export const ISODateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD date");
export const ISODateTimeStringSchema = z.string().datetime({ offset: true });

export const AgentIdSchema = z.enum(["milo", "luna", "nori"]);
export type AgentId = z.infer<typeof AgentIdSchema>;

export const DataSourceSchema = z.enum([
  "patient_reported",
  "doctor_confirmed",
  "ai_suggestion",
  "openfda_label",
  "device_measurement",
]);
export type DataSource = z.infer<typeof DataSourceSchema>;

export const ConfirmationStatusSchema = z.enum([
  "unconfirmed",
  "confirmed_by_patient",
  "confirmed_by_clinician",
  "dismissed",
]);
export type ConfirmationStatus = z.infer<typeof ConfirmationStatusSchema>;

export const ApiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;

export const ApiMetaSchema = z.object({
  updatedAt: z.string(),
  pollingIntervalMs: z.number().int().positive().optional(),
  total: z.number().int().nonnegative().optional(),
  nextCursor: z.string().nullable().optional(),
});
export type ApiMeta = z.infer<typeof ApiMetaSchema>;

export function createApiSuccessSchema<T extends z.ZodTypeAny>(dataSchema: T) {
  return z.object({
    data: dataSchema,
    meta: ApiMetaSchema.optional(),
  });
}

export const PaginationQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().optional(),
});
export type PaginationQuery = z.infer<typeof PaginationQuerySchema>;
