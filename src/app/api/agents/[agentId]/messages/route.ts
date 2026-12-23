import { AgentIdSchema } from "@/contracts/common";
import { SendAgentMessageSchema } from "@/contracts/agents";
import { listAgentMessages, runAgentTurn } from "@/agents/chat-service";
import { requireAuthenticatedUser } from "@/server/auth";
import {
  jsonOk,
  parseJsonBody,
  ValidationError,
  withRouteHandler,
} from "@/server/http";

function parseAgentIdParam(raw: string) {
  const parsed = AgentIdSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ValidationError(
      `Invalid agentId "${raw}". Expected one of: milo, luna, nori.`
    );
  }
  return parsed.data;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ agentId: string }> }
) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const { agentId: rawAgent } = await context.params;
    const agentId = parseAgentIdParam(rawAgent);

    const url = new URL(request.url);
    const conversationId = url.searchParams.get("conversationId") ?? undefined;

    const result = await listAgentMessages(user.id, agentId, conversationId);
    return jsonOk(result.messages, {
      meta: { pollingIntervalMs: 15000 },
      headers: {
        "X-Conversation-Id": result.conversation.id,
      },
    });
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ agentId: string }> }
) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const { agentId: rawAgent } = await context.params;
    const agentId = parseAgentIdParam(rawAgent);

    const body = await parseJsonBody(request, SendAgentMessageSchema);
    const turn = await runAgentTurn(user.id, agentId, body);

    if (turn.mode === "stream") {
      return turn.response;
    }

    return jsonOk(
      {
        conversationId: turn.conversationId,
        userMessage: turn.userMessage,
        assistantMessage: turn.assistantMessage,
        toolResults: turn.toolResults,
      },
      { status: 201 }
    );
  });
}
