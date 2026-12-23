import { RedeemFamilyInviteSchema } from "@/contracts/family";
import {
  FAMILY_POLLING_INTERVAL_MS,
  redeemFamilyInvite,
} from "@/server/family-service";
import { jsonOk, parseJsonBody, withRouteHandler } from "@/server/http";

export async function POST(request: Request) {
  return withRouteHandler(async () => {
    const body = await parseJsonBody(request, RedeemFamilyInviteSchema);
    const { dashboard, setCookieHeader } = await redeemFamilyInvite(
      request,
      body
    );

    const headers: HeadersInit = {
      "Cache-Control": "private, no-store",
      ...(setCookieHeader ? { "Set-Cookie": setCookieHeader } : {}),
    };

    return jsonOk(dashboard, {
      status: 200,
      meta: { pollingIntervalMs: FAMILY_POLLING_INTERVAL_MS },
      headers,
    });
  });
}
