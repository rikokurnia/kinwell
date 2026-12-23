import { requireAuthenticatedUser } from "@/server/auth";
import { jsonOk, withRouteHandler } from "@/server/http";
import { getMiloDashboard } from "@/server/milo-service";

export async function GET(request: Request) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const dashboard = await getMiloDashboard(user.id);
    return jsonOk(dashboard, { meta: { pollingIntervalMs: 15000 } });
  });
}
