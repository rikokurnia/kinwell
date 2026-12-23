import { AudioPurposeSchema } from "@/contracts/voice";
import { requireAuthenticatedUser } from "@/server/auth";
import { jsonOk, ValidationError, withRouteHandler } from "@/server/http";
import { uploadPrivateAudio } from "@/server/voice-storage";

export async function POST(request: Request) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const formData = await request.formData();

    const file = formData.get("file");
    if (!(file instanceof File)) {
      throw new ValidationError("Multipart form field 'file' is required");
    }

    const rawPurpose = String(formData.get("purpose") ?? "consultation");
    const parsedPurpose = AudioPurposeSchema.safeParse(rawPurpose);
    if (!parsedPurpose.success) {
      throw new ValidationError("Invalid audio purpose");
    }

    const rawDuration = formData.get("durationSeconds");
    const durationSeconds =
      rawDuration !== null && String(rawDuration).trim() !== ""
        ? Math.max(0, Math.round(Number(rawDuration)))
        : null;

    const arrayBuffer = await file.arrayBuffer();
    const recording = await uploadPrivateAudio({
      userId: user.id,
      purpose: parsedPurpose.data,
      fileName: file.name || "recording.webm",
      mimeType: file.type || "audio/webm",
      buffer: Buffer.from(arrayBuffer),
      durationSeconds: Number.isFinite(durationSeconds) ? durationSeconds : null,
    });

    return jsonOk(recording, { status: 201 });
  });
}
