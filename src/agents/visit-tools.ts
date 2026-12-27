import { appendChecklist, newItems } from "./checklist";
import { tool } from "ai";
import { z } from "zod";
import {
  createDoctorQuestion, createPrepTask, deleteDoctorQuestion, deletePrepTask,
  listAppointments, updateAppointment, updateDoctorQuestion, updatePrepTask,
} from "@/server/milo-service";
import { ISODateTimeStringSchema } from "@/contracts/common";
import {
  blocked, canRemove, clarifyRemoval, sameTitle, saved, taskAction,
  taskInstructions, taskQueue,
} from "./task-actions";

const visitItem = z.object({
  appointmentId: z.string().uuid().optional().describe("Use the ID from listUpcomingAppointments when several visits match."),
  kind: z.enum(["task", "question"]).describe("Use task for a checklist item and question for a doctor question."),
  action: taskAction,
  title: z.string().trim().min(1).max(500),
  newTitle: z.string().trim().min(1).max(500).optional(),
});

export function visitTools(userId: string, request: string) {
  const enqueue = taskQueue();
  return {
    addVisitChecklist: tool({
      description: "Generate a visit preparation checklist or doctor questions and save them to the dashboard when asked. Add only, preserving all existing items and completions. Use practical preparation and clear questions. If several upcoming visits exist, identify the one the patient means first.",
      inputSchema: z.object({
        appointmentId: z.string().uuid().optional(),
        items: z.array(z.object({
          kind: z.enum(["task", "question"]),
          title: z.string().trim().min(1).max(200),
        })).min(1).max(8),
      }),
      execute: async input => enqueue(input, async () => {
        const visits = (await listAppointments(userId)).filter(visit =>
          visit.status === "upcoming" && (!input.appointmentId || input.appointmentId === visit.id)
        );
        if (visits.length !== 1) return blocked(visits.length
          ? "Which upcoming visit should I use?"
          : "Which visit is this for? Add an upcoming visit first if you haven't scheduled one yet.");
        const [visit] = visits;
        const items = newItems(input.items, item => item.title, [
          ...(visit.prepTasks ?? []).map(task => task.title),
          ...(visit.doctorQuestions ?? []).map(question => question.question),
        ]);
        return appendChecklist(items, visit.specialty + " visit", async ({ title, kind }) => {
          if (kind === "task") {
            await createPrepTask(userId, visit.id, { title, source: "ai_suggestion" });
          } else {
            await createDoctorQuestion(userId, visit.id, {
              question: title, sourceAgentId: "milo", dataSource: "ai_suggestion",
              confirmationStatus: "unconfirmed",
            });
          }
          return title;
        });
      }),
    }),
    changeVisitItem: tool({
      description: "Manage a visit checklist item or doctor question for an upcoming visit. Complete a question when asked. " + taskInstructions,
      inputSchema: visitItem,
      execute: async input => enqueue(input, async () => {
        const { appointmentId, kind, action, title, newTitle } = input;
        const visits = (await listAppointments(userId)).filter(visit =>
          visit.status === "upcoming" && (!appointmentId || appointmentId === visit.id)
        );
        if (!visits.length) return blocked("Which upcoming visit should this be for?");
        if (kind === "task" && (title.length > 200 || (newTitle?.length ?? 0) > 200)) {
          return blocked("Please shorten the task to 200 characters or fewer.");
        }
        const matches = visits.flatMap(visit => {
          const items = kind === "task"
            ? visit.prepTasks ?? []
            : (visit.doctorQuestions ?? []).map(q => ({ id: q.id, title: q.question }));
          return items.filter(item => sameTitle(item.title, title))
            .map(item => ({ visit, id: item.id, title: item.title }));
        });

        if (action === "add") {
          if (visits.length !== 1) return blocked("Which visit should I add that to?");
          if (matches.length) return blocked("That item is already on the visit list.");
          const [visit] = visits;
          if (kind === "task") {
            await createPrepTask(userId, visit.id, { title, source: "patient_reported" });
          } else {
            await createDoctorQuestion(userId, visit.id, {
              question: title,
              sourceAgentId: "milo",
              dataSource: "patient_reported",
              confirmationStatus: "confirmed_by_patient",
            });
          }
          return saved('Added “' + title + '” to your ' + visit.specialty + ' visit.');
        }

        if (!matches.length) return blocked("I couldn't find that item on the visit list.");
        if (matches.length !== 1) return blocked("Which visit or checklist item did you mean?");
        const [item] = matches;
        const visitId = item.visit.id;
        if (action === "remove") {
          if (!canRemove(request, item.title)) return clarifyRemoval;
          if (kind === "task") await deletePrepTask(userId, visitId, item.id);
          else await deleteDoctorQuestion(userId, visitId, item.id);
          return saved('Removed “' + item.title + '” from the visit list.');
        }

        if (action === "rename" && !newTitle) return blocked("What should the new wording be?");
        const done = action === "rename" ? undefined : action === "complete";
        if (kind === "task") {
          await updatePrepTask(userId, visitId, item.id, { title: newTitle, completed: done });
        } else {
          await updateDoctorQuestion(userId, visitId, item.id, { question: newTitle, asked: done });
        }
        if (action === "rename") return saved('Changed the visit item to “' + newTitle + '”.');
        return saved('Marked “' + item.title + '” ' + (done ? "done." : "pending."));
      }),
    }),
    rescheduleVisit: tool({
      description: "Move an existing Kinavi calendar visit to an explicitly requested new time. Only updates this app's calendar.",
      inputSchema: z.object({
        appointmentId: z.string().uuid(),
        scheduledAt: ISODateTimeStringSchema.describe("Full date and time including UTC offset."),
      }),
      execute: async input => enqueue(input, async () => {
        const visits = await listAppointments(userId);
        const visit = visits.find(v => v.id === input.appointmentId && v.status === "upcoming");
        if (!visit) return blocked("Which upcoming appointment did you mean?");
        const newTime = Date.parse(input.scheduledAt);
        if (newTime <= Date.now()) return blocked("What future date and time should I use?");
        const delta = newTime - Date.parse(visit.scheduledAt);
        const reminderAt = visit.reminderAt
          ? new Date(Date.parse(visit.reminderAt) + delta).toISOString() : null;
        await updateAppointment(userId, visit.id, { scheduledAt: input.scheduledAt, reminderAt });
        return saved("Updated the " + visit.specialty + " visit in Kinavi. Please confirm the change with the clinic.");
      }),
    }),
  };
}
