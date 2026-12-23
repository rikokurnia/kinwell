import { ProcessConsultationSchema } from "@/contracts/luna";
import { requireAuthenticatedUser } from "@/server/auth";
import {
  assertUuid,
  jsonOk,
  parseJsonBody,
  withRouteHandler,
} from "@/server/http";
import { processConsultation } from "@/server/luna-service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const { id } = await context.params;
    assertUuid(id, "consultationId");
    const body = await parseJsonBody(request, ProcessConsultationSchema);
    const processed = await processConsultation(user.id, id, body);
    return jsonOk(processed);
  });
}
