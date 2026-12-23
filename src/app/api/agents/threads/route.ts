import { requireAuthenticatedUser } from "@/server/auth";
import { listAgentThreadSummaries } from "@/agents/chat-service";
import { jsonOk, withRouteHandler } from "@/server/http";

export async function GET(request: Request) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const threads = await listAgentThreadSummaries(user.id);
    return jsonOk(threads, { meta: { pollingIntervalMs: 15000 } });
  });
}
