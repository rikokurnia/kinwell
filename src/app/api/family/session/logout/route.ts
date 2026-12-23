import { buildClearFamilySessionCookieHeader } from "@/server/family-service";
import { jsonOk, withRouteHandler } from "@/server/http";

export async function POST() {
  return withRouteHandler(async () => {
    return jsonOk(
      { cleared: true },
      {
        headers: {
          "Set-Cookie": buildClearFamilySessionCookieHeader(),
        },
      }
    );
  });
}
