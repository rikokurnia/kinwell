import { UpsertPatientProfileSchema } from "@/contracts/profile";
import { requireAuthenticatedUser } from "@/server/auth";
import { jsonOk, parseJsonBody, withRouteHandler } from "@/server/http";
import {
  getFullProfileBundle,
  updatePatientProfile,
} from "@/server/profile-service";

export async function GET(request: Request) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const bundle = await getFullProfileBundle(user.id, user.name);
    return jsonOk(bundle);
  });
}

export async function PATCH(request: Request) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const body = await parseJsonBody(request, UpsertPatientProfileSchema);
    const profile = await updatePatientProfile(user.id, body, user.name);
    return jsonOk(profile);
  });
}
