import { CreateDailyCheckInSchema } from "@/contracts/nori";
import { requireAuthenticatedUser } from "@/server/auth";
import { jsonOk, parseJsonBody, withRouteHandler } from "@/server/http";
import { createDailyCheckIn, listDailyCheckIns } from "@/server/nori-service";

export async function GET(request: Request) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const items = await listDailyCheckIns(user.id);
    return jsonOk(items);
  });
}

export async function POST(request: Request) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const body = await parseJsonBody(request, CreateDailyCheckInSchema);
    const result = await createDailyCheckIn(user.id, body);
    return jsonOk(result, { status: 201 });
  });
}
