import { z } from "zod";
import { AgentIdSchema } from "@/contracts/common";
import { SharedMemoryCategorySchema } from "@/contracts/agents";
import { requireAuthenticatedUser } from "@/server/auth";
import { listSharedMemories } from "@/server/context-hub";
import { jsonOk, parseSearchParams, withRouteHandler } from "@/server/http";

const MemoryQuerySchema = z.object({
  targetAgentId: AgentIdSchema.optional(),
  category: SharedMemoryCategorySchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

export async function GET(request: Request) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const query = parseSearchParams(request, MemoryQuerySchema);
    const items = await listSharedMemories(user.id, {
      targetAgentId: query.targetAgentId,
      category: query.category,
      limit: query.limit,
    });
    return jsonOk(items);
  });
}
