import { ActivateCarePlanSchema } from "@/contracts/luna";
import { requireAuthenticatedUser } from "@/server/auth";
import { jsonOk, parseJsonBody, withRouteHandler } from "@/server/http";
import { activateCarePlan } from "@/server/luna-service";

export async function POST(request: Request) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const body = await parseJsonBody(request, ActivateCarePlanSchema);
    const result = await activateCarePlan(user.id, body);
    return jsonOk(result, { status: 201 });
  });
}
