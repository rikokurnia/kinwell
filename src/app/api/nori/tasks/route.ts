import { z } from "zod";
import { ISODateStringSchema } from "@/contracts/common";
import { CreateRoutineTaskSchema } from "@/contracts/nori";
import { requireAuthenticatedUser } from "@/server/auth";
import {
  jsonOk,
  parseJsonBody,
  parseSearchParams,
  withRouteHandler,
} from "@/server/http";
import { createRoutineTask, listRoutineTasks } from "@/server/nori-service";

const TasksQuerySchema = z.object({
  date: ISODateStringSchema.optional(),
});

export async function GET(request: Request) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const query = parseSearchParams(request, TasksQuerySchema);
    const tasks = await listRoutineTasks(user.id, query.date);
    return jsonOk(tasks);
  });
}

export async function POST(request: Request) {
  return withRouteHandler(async () => {
    const user = await requireAuthenticatedUser(request);
    const body = await parseJsonBody(request, CreateRoutineTaskSchema);
    const created = await createRoutineTask(user.id, body);
    return jsonOk(created, { status: 201 });
  });
}
