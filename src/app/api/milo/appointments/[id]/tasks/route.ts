import { CreatePrepTaskSchema } from "@/contracts/milo";
import { requireAuthenticatedUser } from "@/server/auth";
import {
  assertUuid,
  jsonOk,
  parseJsonBody,
  withRouteHandler,
} from "@/server/http";
import { createPrepTask } from "@/server/milo-service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const { id } = await context.params;
    assertUuid(id, "appointmentId");
    const body = await parseJsonBody(request, CreatePrepTaskSchema);
    const task = await createPrepTask(user.id, id, body);
    return jsonOk(task, { status: 201 });
  });
}
