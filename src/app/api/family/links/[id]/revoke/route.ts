import { requireAuthenticatedUser } from "@/server/auth";
import { revokePatientShareLink } from "@/server/family-service";
import { assertUuid, jsonOk, withRouteHandler } from "@/server/http";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const { id } = await context.params;
    assertUuid(id, "shareLinkId");
    const revoked = await revokePatientShareLink(user.id, id);
    return jsonOk(revoked);
  });
}
