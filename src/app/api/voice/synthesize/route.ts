import { SynthesizeSpeechRequestSchema } from "@/contracts/voice";
import { requireAuthenticatedUser } from "@/server/auth";
import { parseJsonBody, withRouteHandler } from "@/server/http";
import { synthesizeSpeechAudio } from "@/server/voice-ai";

export async function POST(request: Request) {
  return withRouteHandler(async () => {
    await requireAuthenticatedUser(request);
    const body = await parseJsonBody(request, SynthesizeSpeechRequestSchema);

    const audio = await synthesizeSpeechAudio({
      text: body.text,
      agentId: body.agentId,
      voice: body.voice,
      speed: body.speed,
    });

    return new Response(new Uint8Array(audio.buffer), {
      status: 200,
      headers: {
        "Content-Type": audio.contentType,
        "Cache-Control": "private, no-store",
        "X-TTS-Provider": audio.provider,
      },
    });
  });
}
