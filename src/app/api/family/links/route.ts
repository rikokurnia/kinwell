import { CreateFamilyShareLinkSchema } from "@/contracts/family";
import { requireAuthenticatedUser } from "@/server/auth";
import {
  createPatientShareLink,
  listPatientShareLinks,
} from "@/server/family-service";
import { jsonOk, parseJsonBody, withRouteHandler } from "@/server/http";

export async function GET(request: Request) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const links = await listPatientShareLinks(user.id);
    return jsonOk(links);
  });
}

export async function POST(request: Request) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const body = await parseJsonBody(request, CreateFamilyShareLinkSchema);
    const created = await createPatientShareLink(user.id, body);
    return jsonOk(created, { status: 201 });
  });
}
