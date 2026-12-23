import {
  FAMILY_POLLING_INTERVAL_MS,
  getFamilyDashboardFromRequest,
} from "@/server/family-service";
import { jsonOk, withRouteHandler } from "@/server/http";

export async function GET(request: Request) {
  return withRouteHandler(async () => {
    const dashboard = await getFamilyDashboardFromRequest(request);
    return jsonOk(dashboard, {
      meta: { pollingIntervalMs: FAMILY_POLLING_INTERVAL_MS },
      headers: {
        "Cache-Control": "private, no-store",
      },
    });
  });
}
