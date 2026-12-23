import { UpdateAppointmentSchema } from "@/contracts/milo";
import { requireAuthenticatedUser } from "@/server/auth";
import {
  assertUuid,
  jsonOk,
  parseJsonBody,
  withRouteHandler,
} from "@/server/http";
import {
  deleteAppointment,
  getAppointmentById,
  updateAppointment,
} from "@/server/milo-service";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const { id } = await context.params;
    assertUuid(id, "appointmentId");
    const item = await getAppointmentById(user.id, id);
    return jsonOk(item);
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const { id } = await context.params;
    assertUuid(id, "appointmentId");
    const body = await parseJsonBody(request, UpdateAppointmentSchema);
    const updated = await updateAppointment(user.id, id, body);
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
    assertUuid(id, "appointmentId");
    await deleteAppointment(user.id, id);
    return jsonOk({ deleted: true });
  });
}
