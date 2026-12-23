import { CompleteOnboardingSchema } from "@/contracts/profile";
import { requireAuthenticatedUser } from "@/server/auth";
import { jsonOk, parseJsonBody, withRouteHandler } from "@/server/http";
import { completeOnboarding } from "@/server/profile-service";

export async function POST(request: Request) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const body = await parseJsonBody(request, CompleteOnboardingSchema);
    const bundle = await completeOnboarding(user.id, body);
    return jsonOk(bundle, { status: 201 });
  });
}
