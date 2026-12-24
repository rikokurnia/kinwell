import { requireAuthenticatedUser } from "@/server/auth";
import { ForbiddenError, jsonOk, withRouteHandler } from "@/server/http";
import { interpretVoice } from "@/server/voice-interpret";
import { readRecording } from "@/server/voice-interpret-input";

export async function POST(request: Request) {
  return withRouteHandler(async () => {
    await requireAuthenticatedUser(request);
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin) {
      throw new ForbiddenError("Please record directly in Kinavi.");
    }
    const recording = await readRecording(request);
    const draft = await interpretVoice(recording, request.signal);
    return jsonOk(draft, { headers: { "Cache-Control": "private, no-store" } });
  });
}
