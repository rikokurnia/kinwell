import { z } from "zod";
import {
  ChartRangeSchema,
  CreateHealthMeasurementSchema,
  MeasurementTypeSchema,
} from "@/contracts/nori";
import { requireAuthenticatedUser } from "@/server/auth";
import {
  jsonOk,
  parseJsonBody,
  parseSearchParams,
  withRouteHandler,
} from "@/server/http";
import {
  createHealthMeasurement,
  listHealthMeasurements,
} from "@/server/nori-service";

const ListMeasurementsQuerySchema = z.object({
  type: MeasurementTypeSchema.optional(),
  range: ChartRangeSchema.optional(),
});

export async function GET(request: Request) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const query = parseSearchParams(request, ListMeasurementsQuerySchema);
    const items = await listHealthMeasurements(user.id, {
      type: query.type,
      range: query.range ?? "7d",
    });
    return jsonOk(items);
  });
}

export async function POST(request: Request) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const body = await parseJsonBody(request, CreateHealthMeasurementSchema);
    const created = await createHealthMeasurement(user.id, body);
    return jsonOk(created, { status: 201 });
  });
}
