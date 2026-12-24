import { tool } from "ai";
import { z } from "zod";
import type { AgentId } from "@/contracts/common";
import { canRemove, clarifyRemoval, sameTitle, taskTitle } from "./task-actions";

const sampleTask = z.object({
  id: z.string().min(1).max(100),
  title: taskTitle,
  completed: z.boolean(),
});
const sampleList = z.object({ tasks: z.array(sampleTask).max(30) });
const change = z.object({
  op: z.enum(["add", "edit", "complete", "reopen", "remove"]),
  title: taskTitle.describe("Current task title exactly as shown, or the title to add."),
  newTitle: taskTitle.optional().describe("Replacement title when editing."),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional().describe("New time, 24-hour HH:MM, for Nori only."),
});

export function demoTaskTools(agent: AgentId, context: string, request: string) {
  let tasks: z.infer<typeof sampleTask>[];
  try {
    tasks = sampleList.parse(JSON.parse(context)).tasks;
  } catch {
    return undefined;
  }
  return {
    changeSampleTask: tool({
      description: "Change a single item on the current demo checklist when explicitly asked. Never change clinical findings or prescriptions.",
      inputSchema: change,
      execute: async ({ op, title, newTitle, time }) => {
        const matches = tasks.filter(t => sameTitle(title, t.title));
        if (time && agent !== "nori") return { content: "Nori can set times for your daily routine." };
        if (op === "add") {
          if (matches.length) return { content: "That task is already on the list." };
          return { content: 'Added “' + title + '” to the demo checklist.', action: { op, title, time } };
        }
        if (!matches.length) return { content: "What is the exact name of the task on your list?" };
        if (matches.length > 1) return { content: "I see more than one task with that name. Which one did you mean?" };
        const [task] = matches;
        if (op === "remove" && !canRemove(request, task.title)) return { content: clarifyRemoval.message };
        if (op === "edit" && !newTitle && !time) return { content: "What would you like to change?" };
        const verb = { complete: "Checked off", reopen: "Reopened", remove: "Removed", edit: "Updated" };
        const action = op === "edit" ? { op, id: task.id, title: newTitle, time } : { op, id: task.id };
        return { content: verb[op] + ' “' + (newTitle ?? task.title) + '” on your demo checklist.', action };
      },
    }),
  };
}
