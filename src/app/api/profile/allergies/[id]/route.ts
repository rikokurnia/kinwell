import { UpdateAllergySchema } from "@/contracts/profile";
import { requireAuthenticatedUser } from "@/server/auth";
import {
  assertUuid,
  jsonOk,
  parseJsonBody,
  withRouteHandler,
} from "@/server/http";
import { deleteAllergy, updateAllergy } from "@/server/profile-service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const { id } = await context.params;
    assertUuid(id, "allergyId");
    const body = await parseJsonBody(request, UpdateAllergySchema);
    const updated = await updateAllergy(user.id, id, body);
    return jsonOk(updated);
  });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const { id } = await context.params;
    assertUuid(id, "allergyId");
    await deleteAllergy(user.id, id);
    return jsonOk({ deleted: true });
  });
}
