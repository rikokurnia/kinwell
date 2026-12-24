import { z } from "zod";
import { AudioPurposeSchema } from "@/contracts/voice";
import { ValidationError } from "./http";

const recordingSchema = z.object({
  purpose: AudioPurposeSchema.exclude(["tts_output"]),
  durationSeconds: z.coerce.number().int().min(1).max(600),
});

export type VoicePurpose = z.infer<typeof recordingSchema>["purpose"];

function audioType(file: File, bytes: Buffer) {
  const type = file.type.split(";")[0].trim().toLowerCase();
  const signature = bytes.toString("ascii", 0, 4);
  if (type === "audio/webm" && bytes.toString("hex", 0, 4) === "1a45dfa3") return type;
  if (type === "audio/ogg" && signature === "OggS") return type;
  if (["audio/mp4", "audio/m4a", "audio/x-m4a"].includes(type)
    && bytes.toString("ascii", 4, 8) === "ftyp") return "audio/mp4";
  if (["audio/wav", "audio/x-wav"].includes(type)
    && signature === "RIFF" && bytes.toString("ascii", 8, 12) === "WAVE") return "audio/wav";
  throw new ValidationError("This recording could not be read. Record again or enter text.");
}

export async function readRecording(request: Request, mode: "real" | "demo" = "real") {
  const maxAudioBytes = mode === "demo" ? 1_200_000 : 4_000_000;
  const maxMultipartBytes = maxAudioBytes + 16_384;
  const contentType = request.headers.get("content-type") ?? "";
  if (!/^multipart\/form-data;/i.test(contentType) || !request.body) {
    throw new ValidationError("Attach a microphone recording.");
  }
  const tooLarge = new ValidationError("The recording is too large. Please try a shorter clip.");
  if (Number(request.headers.get("content-length")) > maxMultipartBytes) throw tooLarge;

  // Enforce the same limit on chunked requests before allocating multipart fields.
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxMultipartBytes) {
      await reader.cancel();
      throw tooLarge;
    }
    chunks.push(value);
  }

  const form = await new Response(Buffer.concat(chunks), {
    headers: { "Content-Type": contentType },
  }).formData().catch(() => {
    throw new ValidationError("Incomplete recording. Try again.");
  });
  const recording = recordingSchema.safeParse({
    purpose: form.get("purpose"),
    durationSeconds: form.get("durationSeconds"),
  });
  if (!recording.success) {
    throw new ValidationError("Choose a recording type and record between 1 second and 10 minutes.");
  }
  if (mode === "demo" && recording.data.durationSeconds > 60) {
    throw new ValidationError("Demo recordings can last up to one minute.");
  }
  const file = form.get("file");
  if (!(file instanceof File) || file.size < 32) throw new ValidationError("No audio was captured.");
  if (file.size > maxAudioBytes) throw tooLarge;
  const bytes = Buffer.from(await file.arrayBuffer());
  return { ...recording.data, bytes, mediaType: audioType(file, bytes) };
}
