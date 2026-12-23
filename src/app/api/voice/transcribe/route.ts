import { z } from "zod";
import { UUIDSchema } from "@/contracts/common";
import { requireAuthenticatedUser } from "@/server/auth";
import {
  jsonOk,
  parseJsonBody,
  ValidationError,
  withRouteHandler,
} from "@/server/http";
import { transcribeAudioBuffer } from "@/server/voice-ai";
import { readPrivateAudioBuffer } from "@/server/voice-storage";

const TranscribeByRecordingIdSchema = z.object({
  audioRecordingId: UUIDSchema,
});

export async function POST(request: Request) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const contentType = request.headers.get("content-type") ?? "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file");
      if (!(file instanceof File)) {
        throw new ValidationError("Multipart form field 'file' is required");
      }
      const buffer = Buffer.from(await file.arrayBuffer());
      const transcript = await transcribeAudioBuffer({
        buffer,
        fileName: file.name || "audio.webm",
        mimeType: file.type || "audio/webm",
        audioRecordingId: null,
      });
      return jsonOk(transcript);
    }

    const body = await parseJsonBody(request, TranscribeByRecordingIdSchema);
    const { recording, buffer } = await readPrivateAudioBuffer(
      user.id,
      body.audioRecordingId
    );
    const transcript = await transcribeAudioBuffer({
      buffer,
      fileName: recording.fileName,
      mimeType: recording.mimeType,
      audioRecordingId: recording.id,
    });
    return jsonOk(transcript);
  });
}
