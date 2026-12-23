import { NextResponse } from "next/server";
import { ZodError, type z } from "zod";
import type { ApiMeta } from "@/contracts/common";

export type ErrorCode =
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "VALIDATION_ERROR"
  | "NOT_FOUND"
  | "CONFLICT"
  | "PROVIDER_UNAVAILABLE"
  | "BAD_REQUEST"
  | "INTERNAL_ERROR";

export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly status: number;
  public readonly details?: unknown;

  constructor(code: ErrorCode, message: string, status: number, details?: unknown) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Authentication required") {
    super("UNAUTHORIZED", message, 401);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "You do not have permission to access this resource") {
    super("FORBIDDEN", message, 403);
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Resource not found") {
    super("NOT_FOUND", message, 404);
  }
}

export class ConflictError extends AppError {
  constructor(message: string, details?: unknown) {
    super("CONFLICT", message, 409, details);
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: unknown) {
    super("VALIDATION_ERROR", message, 400, details);
  }
}

export class ProviderUnavailableError extends AppError {
  constructor(message: string, details?: unknown) {
    super("PROVIDER_UNAVAILABLE", message, 503, details);
  }
}

export function jsonOk<T>(
  data: T,
  options?: { status?: number; meta?: Partial<ApiMeta>; headers?: HeadersInit }
) {
  const body = {
    data,
    meta: {
      updatedAt: new Date().toISOString(),
      ...(options?.meta ?? {}),
    },
  };
  return NextResponse.json(body, {
    status: options?.status ?? 200,
    headers: options?.headers,
  });
}

export function jsonError(
  code: ErrorCode,
  message: string,
  status: number,
  details?: unknown
) {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...(details !== undefined ? { details } : {}),
      },
    },
    { status }
  );
}

export async function parseJsonBody<TSchema extends z.ZodTypeAny>(
  request: Request,
  schema: TSchema
): Promise<z.infer<TSchema>> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new ValidationError("Request body must be valid JSON");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new ValidationError("Request validation failed", parsed.error.flatten());
  }
  return parsed.data;
}

export function parseSearchParams<TSchema extends z.ZodTypeAny>(
  request: Request,
  schema: TSchema
): z.infer<TSchema> {
  const url = new URL(request.url);
  const record: Record<string, string> = {};
  url.searchParams.forEach((value, key) => {
    record[key] = value;
  });
  const parsed = schema.safeParse(record);
  if (!parsed.success) {
    throw new ValidationError("Query parameters validation failed", parsed.error.flatten());
  }
  return parsed.data;
}

export function handleRouteError(error: unknown): NextResponse {
  if (error instanceof AppError) {
    return jsonError(error.code, error.message, error.status, error.details);
  }
  if (error instanceof ZodError) {
    return jsonError("VALIDATION_ERROR", "Validation failed", 400, error.flatten());
  }
  // PostgreSQL unique constraint violation (23505)
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "23505"
  ) {
    return jsonError(
      "CONFLICT",
      "A conflicting record already exists",
      409
    );
  }
  console.error("[Kinwell API Error]", error);
  return jsonError("INTERNAL_ERROR", "An unexpected server error occurred", 500);
}

export async function withRouteHandler<T extends Response>(
  fn: () => Promise<T>
): Promise<Response> {
  try {
    return await fn();
  } catch (error) {
    return handleRouteError(error);
  }
}

export function assertUuid(value: string, label = "id"): string {
  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(value)) {
    throw new ValidationError(`Invalid UUID for ${label}`);
  }
  return value;
}
