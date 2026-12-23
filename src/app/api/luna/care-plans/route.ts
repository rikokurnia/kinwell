import { requireAuthenticatedUser } from "@/server/auth";
import { jsonOk, withRouteHandler } from "@/server/http";
import { listCarePlans } from "@/server/luna-service";

export async function GET(request: Request) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const plans = await listCarePlans(user.id);
    return jsonOk(plans);
  });
}
