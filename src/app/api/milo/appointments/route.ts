import { CreateAppointmentSchema } from "@/contracts/milo";
import { requireAuthenticatedUser } from "@/server/auth";
import { jsonOk, parseJsonBody, withRouteHandler } from "@/server/http";
import { createAppointment, listAppointments } from "@/server/milo-service";

export async function GET(request: Request) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const items = await listAppointments(user.id);
    return jsonOk(items);
  });
}

export async function POST(request: Request) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const body = await parseJsonBody(request, CreateAppointmentSchema);
    const created = await createAppointment(user.id, body);
    return jsonOk(created, { status: 201 });
  });
}
