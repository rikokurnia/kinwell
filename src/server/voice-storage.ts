import crypto from "node:crypto";
import { del, get, put } from "@vercel/blob";
import { and, eq } from "drizzle-orm";
import type { AudioPurpose, AudioRecording } from "@/contracts/voice";
import { getDb, schema } from "@/db";
import {
  NotFoundError,
  ProviderUnavailableError,
  ValidationError,
} from "./http";

const ALLOWED_AUDIO_MIME_TYPES = new Set([
  "audio/mpeg",
  "audio/mp3",
  "audio/mp4",
  "audio/m4a",
  "audio/x-m4a",
  "audio/wav",
  "audio/x-wav",
  "audio/webm",
  "audio/ogg",
  "audio/flac",
]);

const MAX_AUDIO_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

export function buildAuthorizedPlaybackUrl(recordingId: string): string {
  return `/api/voice/recordings/${recordingId}/playback`;
}

export function serializeAudioRecording(
  row: typeof schema.audioRecordings.$inferSelect
): AudioRecording {
  return {
    id: row.id,
    userId: row.userId,
    purpose: row.purpose as AudioPurpose,
    fileName: row.fileName,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    durationSeconds: row.durationSeconds,
    playbackUrl: buildAuthorizedPlaybackUrl(row.id),
    createdAt: row.createdAt.toISOString(),
  };
}

function requireBlobToken(): string {
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim();
  if (!token) {
    throw new ProviderUnavailableError(
      "Private Vercel Blob storage is not configured (missing BLOB_READ_WRITE_TOKEN)."
    );
  }
  return token;
}

function sanitizeFileName(fileName: string): string {
  const base = fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
  return base || "recording.webm";
}

export async function uploadPrivateAudio(params: {
  userId: string;
  purpose: AudioPurpose;
  fileName: string;
  mimeType: string;
  buffer: Buffer;
  durationSeconds?: number | null;
}): Promise<AudioRecording> {
  const normalizedMime = params.mimeType.split(";")[0].trim().toLowerCase();
  if (!ALLOWED_AUDIO_MIME_TYPES.has(normalizedMime)) {
    throw new ValidationError(
      `Unsupported audio MIME type: ${params.mimeType}. Supported formats: mp3, m4a, wav, webm, ogg, flac.`
    );
  }
  if (params.buffer.byteLength === 0) {
    throw new ValidationError("Audio file cannot be empty");
  }
  if (params.buffer.byteLength > MAX_AUDIO_SIZE_BYTES) {
    throw new ValidationError("Audio file exceeds the 25 MB size limit");
  }

  const token = requireBlobToken();
  const safeName = sanitizeFileName(params.fileName);
  const randomId = crypto.randomBytes(12).toString("hex");
  const pathname = `kinwell/private/${params.userId}/${params.purpose}/${randomId}-${safeName}`;

  const blob = await put(pathname, params.buffer, {
    access: "private",
    contentType: normalizedMime,
    addRandomSuffix: false,
    token,
  });

  const db = getDb();
  const [created] = await db
    .insert(schema.audioRecordings)
    .values({
      userId: params.userId,
      purpose: params.purpose,
      blobPathname: blob.pathname,
      blobUrl: blob.url,
      fileName: safeName,
      mimeType: normalizedMime,
      sizeBytes: params.buffer.byteLength,
      durationSeconds: params.durationSeconds ?? null,
    })
    .returning();

  return serializeAudioRecording(created);
}

export async function getOwnedAudioRecording(
  userId: string,
  recordingId: string
): Promise<typeof schema.audioRecordings.$inferSelect> {
  const db = getDb();
  const [row] = await db
    .select()
    .from(schema.audioRecordings)
    .where(
      and(
        eq(schema.audioRecordings.id, recordingId),
        eq(schema.audioRecordings.userId, userId)
      )
    )
    .limit(1);

  if (!row) {
    throw new NotFoundError("Audio recording not found");
  }
  return row;
}

export async function openPrivateAudioStream(
  userId: string,
  recordingId: string
): Promise<{
  recording: typeof schema.audioRecordings.$inferSelect;
  stream: ReadableStream<Uint8Array>;
  contentType: string;
}> {
  const recording = await getOwnedAudioRecording(userId, recordingId);
  const token = requireBlobToken();

  const result = await get(recording.blobPathname, {
    access: "private",
    token,
    useCache: false,
  });

  if (!result || result.statusCode !== 200 || !result.stream) {
    throw new NotFoundError("Private audio blob is unavailable");
  }

  return {
    recording,
    stream: result.stream,
    contentType: result.blob.contentType || recording.mimeType,
  };
}

export async function readPrivateAudioBuffer(
  userId: string,
  recordingId: string
): Promise<{
  recording: typeof schema.audioRecordings.$inferSelect;
  buffer: Buffer;
}> {
  const { recording, stream } = await openPrivateAudioStream(userId, recordingId);
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) chunks.push(value);
  }

  return {
    recording,
    buffer: Buffer.concat(chunks),
  };
}

export async function deleteOwnedAudioRecording(
  userId: string,
  recordingId: string
): Promise<void> {
  const recording = await getOwnedAudioRecording(userId, recordingId);
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim();
  if (token) {
    await del(recording.blobUrl, { token }).catch(() => {});
  }
  const db = getDb();
  await db
    .delete(schema.audioRecordings)
    .where(
      and(
        eq(schema.audioRecordings.id, recordingId),
        eq(schema.audioRecordings.userId, userId)
      )
    );
}
