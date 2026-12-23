import { requireAuthenticatedUser } from "@/server/auth";
import { assertUuid, withRouteHandler } from "@/server/http";
import { openPrivateAudioStream } from "@/server/voice-storage";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const { id } = await context.params;
    assertUuid(id, "recordingId");

    const { recording, stream, contentType } = await openPrivateAudioStream(
      user.id,
      id
    );

    return new Response(stream, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(recording.sizeBytes),
        "Cache-Control": "private, no-store, max-age=0",
        "Content-Disposition": `inline; filename="${recording.fileName}"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
}
