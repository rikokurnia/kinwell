import { previewFamilyInvite } from "@/server/family-service";
import { jsonOk, withRouteHandler } from "@/server/http";

/**
 * Safe GET preview for WhatsApp/browser link previews.
 * Strictly read-only — NEVER redeems or consumes the invite.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> }
) {
  return withRouteHandler(async () => {
    const { token } = await context.params;
    const preview = await previewFamilyInvite(token);
    return jsonOk(preview, {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    });
  });
}
