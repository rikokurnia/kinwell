import type { AgentId } from "@/contracts/common";

export type SupportedAiProvider = "openai" | "google" | "anthropic";
export type SupportedSttProvider = "openai" | "deepgram";
export type SupportedTtsProvider = "openai" | "elevenlabs";

export function getAppUrl(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL ??
    process.env.BETTER_AUTH_URL ??
    "http://localhost:3000"
  ).replace(/\/$/, "");
}

export function getAiProvider(): SupportedAiProvider {
  const raw = (process.env.AI_PROVIDER ?? "openai").toLowerCase();
  if (raw === "google" || raw === "anthropic" || raw === "openai") {
    return raw;
  }
  return "openai";
}

export function getAgentModelName(agentId: AgentId, provider: SupportedAiProvider): string {
  const envKey = `AI_MODEL_${agentId.toUpperCase()}` as
    | "AI_MODEL_MILO"
    | "AI_MODEL_LUNA"
    | "AI_MODEL_NORI";
  const override = process.env[envKey]?.trim();
  if (override) return override;

  switch (provider) {
    case "google":
      return "gemini-2.5-flash";
    case "anthropic":
      return "claude-sonnet-4-20250514";
    case "openai":
    default:
      return "gpt-4o-mini";
  }
}

export function isAiProviderConfigured(provider: SupportedAiProvider = getAiProvider()): boolean {
  switch (provider) {
    case "google":
      return Boolean(process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim());
    case "anthropic":
      return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
    case "openai":
    default:
      return Boolean(process.env.OPENAI_API_KEY?.trim());
  }
}

export function getSttProvider(): SupportedSttProvider {
  const raw = (process.env.STT_PROVIDER ?? "openai").toLowerCase();
  return raw === "deepgram" ? "deepgram" : "openai";
}

export function getTtsProvider(): SupportedTtsProvider {
  const raw = (process.env.TTS_PROVIDER ?? "openai").toLowerCase();
  return raw === "elevenlabs" ? "elevenlabs" : "openai";
}

export function getTtsVoiceForAgent(agentId: AgentId): string {
  switch (agentId) {
    case "milo":
      return process.env.TTS_VOICE_MILO?.trim() || "alloy";
    case "luna":
      return process.env.TTS_VOICE_LUNA?.trim() || "nova";
    case "nori":
    default:
      return process.env.TTS_VOICE_NORI?.trim() || "shimmer";
  }
}

export function getFamilySessionSecret(): string {
  const secret =
    process.env.FAMILY_SESSION_SECRET?.trim() ||
    process.env.BETTER_AUTH_SECRET?.trim();
  if (!secret || secret.length < 16) {
    throw new Error(
      "FAMILY_SESSION_SECRET (or BETTER_AUTH_SECRET) must be configured with at least 16 characters."
    );
  }
  return secret;
}

export function getOpenFdaConfig(): { baseUrl: string; apiKey?: string } {
  return {
    baseUrl:
      process.env.OPENFDA_BASE_URL?.trim() || "https://api.fda.gov/drug/label.json",
    apiKey: process.env.OPENFDA_API_KEY?.trim() || undefined,
  };
}
