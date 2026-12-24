import { jsonError, jsonOk, withRouteHandler } from "@/server/http";
import { interpretVoice } from "@/server/voice-interpret";
import { readRecording } from "@/server/voice-interpret-input";

// Bound public attempts per client on this instance. Store no recording or transcript.
const attempts = new Map<string, number>();
let resetAt = 0;

function allowDemo(request: Request) {
  const now = Date.now();
  if (now >= resetAt) {
    attempts.clear();
    resetAt = now + 60_000;
  }
  const client = request.headers.get("x-vercel-forwarded-for") ?? "local";
  const count = attempts.get(client) ?? 0;
  if (count >= 6 || (!count && attempts.size >= 4096)) return false;
  attempts.set(client, count + 1);
  return true;
}

export async function POST(request: Request) {
  return withRouteHandler(async () => {
    if (request.headers.get("origin") !== new URL(request.url).origin) {
      return jsonError("FORBIDDEN", "Please record directly in Kinavi.", 403);
    }
    if (!allowDemo(request)) {
      return jsonError("BAD_REQUEST", "Please wait a minute before recording again.", 429);
    }
    const recording = await readRecording(request, "demo");
    const draft = await interpretVoice(recording, request.signal);
    return jsonOk(draft, { headers: { "Cache-Control": "no-store" } });
  });
}
