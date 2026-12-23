import { UpdateMedicationSchema } from "@/contracts/profile";
import { requireAuthenticatedUser } from "@/server/auth";
import {
  assertUuid,
  jsonOk,
  parseJsonBody,
  withRouteHandler,
} from "@/server/http";
import { deleteMedication, updateMedication } from "@/server/profile-service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const { id } = await context.params;
    assertUuid(id, "medicationId");
    const body = await parseJsonBody(request, UpdateMedicationSchema);
    const updated = await updateMedication(user.id, id, body);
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
    assertUuid(id, "medicationId");
    await deleteMedication(user.id, id);
    return jsonOk({ deleted: true });
  });
}
