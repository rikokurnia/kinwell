import { requireAuthenticatedUser } from "@/server/auth";
import { jsonOk, withRouteHandler } from "@/server/http";
import {
  DEFAULT_POLLING_INTERVAL_MS,
  getSyncStatus,
} from "@/server/overview-service";

export async function GET(request: Request) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const sync = await getSyncStatus(user.id);
    return jsonOk(sync, {
      meta: { pollingIntervalMs: DEFAULT_POLLING_INTERVAL_MS },
    });
  });
}
