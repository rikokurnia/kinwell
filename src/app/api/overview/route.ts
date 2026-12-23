import { requireAuthenticatedUser } from "@/server/auth";
import { jsonOk, withRouteHandler } from "@/server/http";
import {
  DEFAULT_POLLING_INTERVAL_MS,
  getDashboardOverview,
} from "@/server/overview-service";

export async function GET(request: Request) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const overview = await getDashboardOverview(user.id, user.name);
    return jsonOk(overview, {
      meta: { pollingIntervalMs: DEFAULT_POLLING_INTERVAL_MS },
    });
  });
}
