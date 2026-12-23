import type { AgentId } from "@/contracts/common";
import type {
  TranscribeAudioResponse,
  TranscriptChunk,
} from "@/contracts/voice";
import { getSttProvider, getTtsProvider, getTtsVoiceForAgent } from "./env";
import { ProviderUnavailableError } from "./http";

export async function transcribeAudioBuffer(params: {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  audioRecordingId?: string | null;
}): Promise<TranscribeAudioResponse> {
  const provider = getSttProvider();

  if (provider === "deepgram") {
    const apiKey = process.env.DEEPGRAM_API_KEY?.trim();
    if (!apiKey) {
      throw new ProviderUnavailableError(
        "STT provider is set to Deepgram, but DEEPGRAM_API_KEY is not configured."
      );
    }

    const response = await fetch(
      "https://api.deepgram.com/v1/listen?model=nova-2&smart_format=true&utterances=true&diarize=true",
      {
        method: "POST",
        headers: {
          Authorization: `Token ${apiKey}`,
          "Content-Type": params.mimeType,
        },
        body: new Uint8Array(params.buffer),
      }
    );

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      throw new ProviderUnavailableError(
        `Deepgram transcription failed (${response.status}): ${errorText.slice(0, 200)}`
      );
    }

    const payload = (await response.json()) as {
      metadata?: { duration?: number };
      results?: {
        channels?: Array<{ alternatives?: Array<{ transcript?: string }> }>;
        utterances?: Array<{
          start: number;
          end: number;
          transcript: string;
          speaker?: number;
        }>;
      };
    };

    const utterances = payload.results?.utterances ?? [];
    const text =
      payload.results?.channels?.[0]?.alternatives?.[0]?.transcript ??
      utterances.map((u) => u.transcript).join(" ");

    const segments: TranscriptChunk[] = utterances.map((u) => ({
      startSeconds: Math.max(0, Number(u.start ?? 0)),
      endSeconds: Math.max(0, Number(u.end ?? 0)),
      text: u.transcript,
      speaker: u.speaker !== undefined ? `Speaker ${u.speaker + 1}` : "Speaker",
    }));

    return {
      audioRecordingId: params.audioRecordingId ?? null,
      text,
      segments,
      durationSeconds: payload.metadata?.duration ?? null,
      provider: "deepgram",
    };
  }

  // Default: OpenAI Whisper / Audio Transcription API
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new ProviderUnavailableError(
      "Speech-to-text requires OPENAI_API_KEY (or switch STT_PROVIDER=deepgram with DEEPGRAM_API_KEY)."
    );
  }

  const formData = new FormData();
  const blob = new Blob([new Uint8Array(params.buffer)], { type: params.mimeType });
  formData.append("file", blob, params.fileName);
  formData.append("model", process.env.STT_MODEL?.trim() || "whisper-1");
  formData.append("response_format", "verbose_json");
  formData.append("timestamp_granularities[]", "segment");

  const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
    body: formData,
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    throw new ProviderUnavailableError(
      `OpenAI transcription failed (${response.status}): ${errorText.slice(0, 200)}`
    );
  }

  const payload = (await response.json()) as {
    text?: string;
    duration?: number;
    segments?: Array<{ start: number; end: number; text: string }>;
  };

  const segments: TranscriptChunk[] = (payload.segments ?? []).map((seg) => ({
    startSeconds: Math.max(0, Number(seg.start ?? 0)),
    endSeconds: Math.max(0, Number(seg.end ?? 0)),
    text: (seg.text ?? "").trim(),
    speaker: "Speaker",
  }));

  return {
    audioRecordingId: params.audioRecordingId ?? null,
    text: (payload.text ?? "").trim(),
    segments,
    durationSeconds:
      typeof payload.duration === "number" ? Math.round(payload.duration) : null,
    provider: "openai",
  };
}

export async function synthesizeSpeechAudio(params: {
  text: string;
  agentId: AgentId;
  voice?: string;
  speed?: number;
}): Promise<{ buffer: Buffer; contentType: string; provider: string }> {
  const provider = getTtsProvider();
  const selectedVoice = params.voice ?? getTtsVoiceForAgent(params.agentId);

  if (provider === "elevenlabs") {
    const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
    if (!apiKey) {
      throw new ProviderUnavailableError(
        "TTS provider is set to ElevenLabs, but ELEVENLABS_API_KEY is not configured."
      );
    }

    const response = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(selectedVoice)}`,
      {
        method: "POST",
        headers: {
          "xi-api-key": apiKey,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text: params.text,
          model_id: "eleven_multilingual_v2",
        }),
      }
    );

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      throw new ProviderUnavailableError(
        `ElevenLabs speech synthesis failed (${response.status}): ${errorText.slice(0, 200)}`
      );
    }

    const arrayBuffer = await response.arrayBuffer();
    return {
      buffer: Buffer.from(arrayBuffer),
      contentType: "audio/mpeg",
      provider: "elevenlabs",
    };
  }

  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new ProviderUnavailableError(
      "Text-to-speech requires OPENAI_API_KEY (or switch TTS_PROVIDER=elevenlabs with ELEVENLABS_API_KEY)."
    );
  }

  const response = await fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.TTS_MODEL?.trim() || "gpt-4o-mini-tts",
      voice: selectedVoice,
      input: params.text,
      speed: params.speed ?? 0.95,
      response_format: "mp3",
    }),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    throw new ProviderUnavailableError(
      `OpenAI speech synthesis failed (${response.status}): ${errorText.slice(0, 200)}`
    );
  }

  const arrayBuffer = await response.arrayBuffer();
  return {
    buffer: Buffer.from(arrayBuffer),
    contentType: "audio/mpeg",
    provider: "openai",
  };
}
