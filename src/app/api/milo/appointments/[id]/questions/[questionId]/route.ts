import { UpdateDoctorQuestionSchema } from "@/contracts/milo";
import { requireAuthenticatedUser } from "@/server/auth";
import {
  assertUuid,
  jsonOk,
  parseJsonBody,
  withRouteHandler,
} from "@/server/http";
import {
  deleteDoctorQuestion,
  updateDoctorQuestion,
} from "@/server/milo-service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; questionId: string }> }
) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const { id, questionId } = await context.params;
    assertUuid(id, "appointmentId");
    assertUuid(questionId, "questionId");
    const body = await parseJsonBody(request, UpdateDoctorQuestionSchema);
    const updated = await updateDoctorQuestion(user.id, id, questionId, body);
    return jsonOk(updated);
  });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; questionId: string }> }
) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const { id, questionId } = await context.params;
    assertUuid(id, "appointmentId");
    assertUuid(questionId, "questionId");
    await deleteDoctorQuestion(user.id, id, questionId);
    return jsonOk({ deleted: true });
  });
}
