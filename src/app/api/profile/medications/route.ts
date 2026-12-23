import { CreateMedicationSchema } from "@/contracts/profile";
import { requireAuthenticatedUser } from "@/server/auth";
import { jsonOk, parseJsonBody, withRouteHandler } from "@/server/http";
import { createMedication, listMedications } from "@/server/profile-service";

export async function GET(request: Request) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const items = await listMedications(user.id);
    return jsonOk(items);
  });
}

export async function POST(request: Request) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const body = await parseJsonBody(request, CreateMedicationSchema);
    const created = await createMedication(user.id, body);
    return jsonOk(created, { status: 201 });
  });
}
