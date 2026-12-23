import { CreateConsultationSchema } from "@/contracts/luna";
import { requireAuthenticatedUser } from "@/server/auth";
import { jsonOk, parseJsonBody, withRouteHandler } from "@/server/http";
import {
  createConsultation,
  listConsultations,
} from "@/server/luna-service";

export async function GET(request: Request) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const items = await listConsultations(user.id);
    return jsonOk(items);
  });
}

export async function POST(request: Request) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const body = await parseJsonBody(request, CreateConsultationSchema);
    const created = await createConsultation(user.id, body);
    return jsonOk(created, { status: 201 });
  });
}
