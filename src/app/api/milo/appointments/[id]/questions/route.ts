import { CreateDoctorQuestionSchema } from "@/contracts/milo";
import { requireAuthenticatedUser } from "@/server/auth";
import {
  assertUuid,
  jsonOk,
  parseJsonBody,
  withRouteHandler,
} from "@/server/http";
import { createDoctorQuestion } from "@/server/milo-service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const { id } = await context.params;
    assertUuid(id, "appointmentId");
    const body = await parseJsonBody(request, CreateDoctorQuestionSchema);
    const created = await createDoctorQuestion(user.id, id, body);
    return jsonOk(created, { status: 201 });
  });
}
