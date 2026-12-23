import { requireAuthenticatedUser } from "@/server/auth";
import { assertUuid, jsonOk, withRouteHandler } from "@/server/http";
import { generateAppointmentPrep } from "@/server/milo-service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const { id } = await context.params;
    assertUuid(id, "appointmentId");
    const generated = await generateAppointmentPrep(user.id, id);
    return jsonOk(generated, { status: 201 });
  });
}
