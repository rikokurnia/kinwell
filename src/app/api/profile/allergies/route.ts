import { CreateAllergySchema } from "@/contracts/profile";
import { requireAuthenticatedUser } from "@/server/auth";
import { jsonOk, parseJsonBody, withRouteHandler } from "@/server/http";
import { createAllergy, listAllergies } from "@/server/profile-service";

export async function GET(request: Request) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const items = await listAllergies(user.id);
    return jsonOk(items);
  });
}

export async function POST(request: Request) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const body = await parseJsonBody(request, CreateAllergySchema);
    const created = await createAllergy(user.id, body);
    return jsonOk(created, { status: 201 });
  });
}
