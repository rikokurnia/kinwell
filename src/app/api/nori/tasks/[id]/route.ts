import { UpdateRoutineTaskSchema } from "@/contracts/nori";
import { requireAuthenticatedUser } from "@/server/auth";
import {
  assertUuid,
  jsonOk,
  parseJsonBody,
  withRouteHandler,
} from "@/server/http";
import { deleteRoutineTask, updateRoutineTask } from "@/server/nori-service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const { id } = await context.params;
    assertUuid(id, "taskId");
    const body = await parseJsonBody(request, UpdateRoutineTaskSchema);
    const updated = await updateRoutineTask(user.id, id, body);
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
    assertUuid(id, "taskId");
    await deleteRoutineTask(user.id, id);
    return jsonOk({ deleted: true });
  });
}
