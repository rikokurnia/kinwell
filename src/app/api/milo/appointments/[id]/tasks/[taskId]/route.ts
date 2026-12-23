import { UpdatePrepTaskSchema } from "@/contracts/milo";
import { requireAuthenticatedUser } from "@/server/auth";
import {
  assertUuid,
  jsonOk,
  parseJsonBody,
  withRouteHandler,
} from "@/server/http";
import { deletePrepTask, updatePrepTask } from "@/server/milo-service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; taskId: string }> }
) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const { id, taskId } = await context.params;
    assertUuid(id, "appointmentId");
    assertUuid(taskId, "taskId");
    const body = await parseJsonBody(request, UpdatePrepTaskSchema);
    const updated = await updatePrepTask(user.id, id, taskId, body);
    return jsonOk(updated);
  });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; taskId: string }> }
) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const { id, taskId } = await context.params;
    assertUuid(id, "appointmentId");
    assertUuid(taskId, "taskId");
    await deletePrepTask(user.id, id, taskId);
    return jsonOk({ deleted: true });
  });
}
