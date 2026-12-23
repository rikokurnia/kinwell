import { z } from "zod";
import { ChartRangeSchema } from "@/contracts/nori";
import { requireAuthenticatedUser } from "@/server/auth";
import { jsonOk, parseSearchParams, withRouteHandler } from "@/server/http";
import { getHealthCharts } from "@/server/nori-service";

const ChartsQuerySchema = z.object({
  range: ChartRangeSchema.optional(),
});

export async function GET(request: Request) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const query = parseSearchParams(request, ChartsQuerySchema);
    const charts = await getHealthCharts(user.id, query.range ?? "7d");
    return jsonOk(charts, { meta: { pollingIntervalMs: 30000 } });
  });
}
