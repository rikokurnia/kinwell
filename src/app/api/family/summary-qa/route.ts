import { FamilySummaryQuestionSchema } from "@/contracts/family";
import { answerFamilySummaryQuestion } from "@/server/family-service";
import { jsonOk, parseJsonBody, withRouteHandler } from "@/server/http";

export async function POST(request: Request) {
  return withRouteHandler(async () => {
    const body = await parseJsonBody(request, FamilySummaryQuestionSchema);
    const result = await answerFamilySummaryQuestion(
      request,
      body.membershipId,
      body.question
    );
    return jsonOk(result, {
      headers: { "Cache-Control": "private, no-store" },
    });
  });
}
