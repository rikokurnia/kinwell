import { z } from "zod";
import { ChartRangeSchema } from "@/contracts/nori";
import { requireAuthenticatedUser } from "@/server/auth";
import { jsonOk, parseSearchParams, withRouteHandler } from "@/server/http";
import { getNoriDashboard } from "@/server/nori-service";

const DashboardQuerySchema = z.object({
  range: ChartRangeSchema.optional(),
});

export async function GET(request: Request) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const query = parseSearchParams(request, DashboardQuerySchema);
    const dashboard = await getNoriDashboard(user.id, query.range ?? "7d");
    return jsonOk(dashboard, { meta: { pollingIntervalMs: 15000 } });
  });
}
