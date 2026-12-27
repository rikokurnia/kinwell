import { appendChecklist, newItems } from "./checklist";
import { tool } from "ai";
import { z } from "zod";
import { CreateRoutineTaskSchema, RoutineTaskCategorySchema } from "@/contracts/nori";
import {
  createRoutineTask,
  deleteRoutineTask,
  listRoutineTasks,
  updateRoutineTask,
} from "@/server/nori-service";
import {
  blocked, canRemove, clarifyRemoval, sameTitle, saved, taskAction,
  taskInstructions, taskQueue, taskTitle,
} from "./task-actions";

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const routineInput = z.object({
  action: z.enum([...taskAction.options, "reschedule"]),
  title: taskTitle.describe("Exact existing title, or the title to add"),
  newTitle: taskTitle.optional(),
  currentTime: clock.optional().describe("Original HH:MM if multiple items have the same title"),
  scheduledTime: clock.optional().describe("New time, local 24-hour HH:MM"),
  category: RoutineTaskCategorySchema.optional(),
});

export function routineTools(userId: string, request: string) {
  const enqueue = taskQueue();
  return {
    getTodayRoutineTasks: tool({
      description: "List today's tasks and medication reminders with their local times and completion.",
      inputSchema: z.object({}),
      execute: async () => {
        const tasks = await listRoutineTasks(userId);
        return tasks.map(({ title, scheduledTime, scheduledLabel, completed }) => ({
          title, scheduledTime, scheduledLabel, completed,
        }));
      },
    }),
    addRoutineChecklist: tool({
      description: "Generate and save a to-do list to today's dashboard when the patient asks you to make one. Use practical non-clinical tasks or actions the patient already specified. Never propose a medicine dose or change a care instruction. Choose reasonable times if the patient leaves the timing to you. A list of ideas alone needs no tool.",
      inputSchema: z.object({
        items: z.array(z.object({ title: taskTitle, scheduledTime: clock })).min(1).max(8),
      }),
      execute: async input => enqueue(input, async () => {
        const current = await listRoutineTasks(userId);
        const items = newItems(input.items, item => item.title, current.map(item => item.title));
        return appendChecklist(items, "routine for today", async item => {
          const task = await createRoutineTask(userId, CreateRoutineTaskSchema.parse({
            ...item, dataSource: "ai_suggestion",
          }));
          return task.title + " at " + task.scheduledLabel;
        });
      }),
    }),
    changeRoutineTask: tool({
      description: "Add, complete, reopen, rename, reschedule or remove a task in today's routine. An untimed task defaults to 8 AM. Ask for a time for medication reminders. " + taskInstructions,
      inputSchema: routineInput,
      execute: async input => enqueue(input, async () => {
        const { action, title, newTitle, scheduledTime, currentTime, category } = input;
        const tasks = await listRoutineTasks(userId);
        const matches = tasks.filter(t => sameTitle(t.title, title));
        if (action === "add") {
          if (category === "medication" && !scheduledTime) {
            return blocked("What time would you like the medicine reminder?");
          }
          if (matches.some(t => !scheduledTime || t.scheduledTime === scheduledTime)) {
            return blocked("That task is already on today's list.");
          }
          const task = await createRoutineTask(userId, CreateRoutineTaskSchema.parse({
            title, category, scheduledTime,
          }));
          return saved('Added “' + task.title + '” for today at ' + task.scheduledLabel + '.');
        }

        const candidates = matches.filter(t => !currentTime || t.scheduledTime === currentTime);
        if (!candidates.length) return blocked("I couldn't find that task in today's routine.");
        if (candidates.length > 1) {
          return blocked("More than one task has that name. Which time did you mean?");
        }
        const [task] = candidates;
        if (action === "remove") {
          if (!canRemove(request, task.title)) return clarifyRemoval;
          await deleteRoutineTask(userId, task.id);
          return saved('Removed “' + task.title + '” from today’s routine.');
        }
        if (action === "reschedule" && !scheduledTime) return blocked("What time should I use?");
        if (action === "rename" && !newTitle) return blocked("What should I call this task?");
        const updated = await updateRoutineTask(userId, task.id, {
          title: newTitle,
          scheduledTime,
          completed: action === "complete" ? true : action === "reopen" ? false : undefined,
        });
        const state = updated.completed ? "complete" : "pending";
        return saved('“' + updated.title + '” is ' + state + ' for today at ' + updated.scheduledLabel + '.');
      }),
    }),
  };
}
