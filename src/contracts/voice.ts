import { z } from "zod";
import { AgentIdSchema, UUIDSchema } from "./common";

export const AudioPurposeSchema = z.enum([
  "consultation",
  "nori_checkin",
  "agent_voice",
  "tts_output",
]);
export type AudioPurpose = z.infer<typeof AudioPurposeSchema>;

export const AudioRecordingSchema = z.object({
  id: UUIDSchema,
  userId: z.string(),
  purpose: AudioPurposeSchema,
  fileName: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  durationSeconds: z.number().int().nonnegative().nullable(),
  playbackUrl: z.string(),
  createdAt: z.string(),
});
export type AudioRecording = z.infer<typeof AudioRecordingSchema>;

export const TranscriptChunkSchema = z.object({
  startSeconds: z.number().nonnegative(),
  endSeconds: z.number().nonnegative(),
  text: z.string(),
  speaker: z.string().optional(),
});
export type TranscriptChunk = z.infer<typeof TranscriptChunkSchema>;

export const TranscribeAudioResponseSchema = z.object({
  audioRecordingId: UUIDSchema.nullable(),
  text: z.string(),
  segments: z.array(TranscriptChunkSchema),
  durationSeconds: z.number().nonnegative().nullable(),
  provider: z.string(),
});
export type TranscribeAudioResponse = z.infer<typeof TranscribeAudioResponseSchema>;

export const SynthesizeSpeechRequestSchema = z.object({
  text: z.string().min(1).max(2000),
  agentId: AgentIdSchema.default("nori"),
  voice: z.string().max(64).optional(),
  speed: z.number().min(0.5).max(2.0).default(0.95),
});
export type SynthesizeSpeechRequest = z.infer<typeof SynthesizeSpeechRequestSchema>;
