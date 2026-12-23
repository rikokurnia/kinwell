import { UpdateMedicationReviewSchema } from "@/contracts/luna";
import { requireAuthenticatedUser } from "@/server/auth";
import {
  assertUuid,
  jsonOk,
  parseJsonBody,
  withRouteHandler,
} from "@/server/http";
import { updateMedicationReview } from "@/server/luna-service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ reviewId: string }> }
) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const { reviewId } = await context.params;
    assertUuid(reviewId, "reviewId");
    const body = await parseJsonBody(request, UpdateMedicationReviewSchema);
    const updated = await updateMedicationReview(user.id, reviewId, body);
    return jsonOk(updated);
  });
}
