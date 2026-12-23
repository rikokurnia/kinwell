import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import type { LanguageModel } from "ai";
import type { AgentId } from "@/contracts/common";
import {
  getAgentModelName,
  getAiProvider,
  isAiProviderConfigured,
} from "@/server/env";
import { ProviderUnavailableError } from "@/server/http";

export function getLanguageModel(agentId: AgentId): LanguageModel {
  const provider = getAiProvider();
  if (!isAiProviderConfigured(provider)) {
    throw new ProviderUnavailableError(
      `AI provider "${provider}" is selected via AI_PROVIDER, but its API key is missing in environment variables.`
    );
  }

  const modelName = getAgentModelName(agentId, provider);

  switch (provider) {
    case "google": {
      const google = createGoogleGenerativeAI({
        apiKey: process.env.GOOGLE_GENERATIVE_AI_API_KEY,
      });
      return google(modelName);
    }
    case "anthropic": {
      const anthropic = createAnthropic({
        apiKey: process.env.ANTHROPIC_API_KEY,
      });
      return anthropic(modelName);
    }
    case "openai":
    default: {
      const openai = createOpenAI({
        apiKey: process.env.OPENAI_API_KEY,
      });
      return openai(modelName);
    }
  }
}
