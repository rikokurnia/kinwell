import { UpdateConsultationSchema } from "@/contracts/luna";
import { requireAuthenticatedUser } from "@/server/auth";
import {
  assertUuid,
  jsonOk,
  parseJsonBody,
  withRouteHandler,
} from "@/server/http";
import {
  getConsultationById,
  updateConsultation,
} from "@/server/luna-service";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const { id } = await context.params;
    assertUuid(id, "consultationId");
    const item = await getConsultationById(user.id, id);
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
    assertUuid(id, "consultationId");
    const body = await parseJsonBody(request, UpdateConsultationSchema);
    const updated = await updateConsultation(user.id, id, body);
    return jsonOk(updated);
  });
}
