import { checklistReceipt, newItems } from "./checklist";
import { tool } from "ai";
import { z } from "zod";
import { listConsultations, updateMedicationReview } from "@/server/luna-service";
import {
  blocked, canRemove, clarifyRemoval, sameTitle, saved, taskAction,
  taskInstructions, taskQueue, taskTitle,
} from "./task-actions";

export function reviewTools(userId: string, request: string) {
  const enqueue = taskQueue();
  return {
    listReviewTasks: tool({
      description: "List medicine checklist items by consultation, medicine and review ID.",
      inputSchema: z.object({}),
      execute: async () => {
        const visits = await listConsultations(userId);
        return visits.flatMap(visit => (visit.medicationReviews ?? []).map(review => ({
          visit: visit.title,
          date: visit.recordedAt,
          active: visit.isActiveCarePlanSource,
          medicine: review.extractedMedicationName,
          reviewId: review.id,
          items: review.checklist.map(({ label, completed }) => ({ title: label, completed })),
        })));
      },
    }),
    addReviewChecklist: tool({
      description: "When asked to make a checklist for a medicine review, add practical follow-up tasks or questions to ask the clinician or pharmacist. Never invent a medicine, dose, safety result or clinical instruction. Select the matching review from listReviewTasks, and ask if the target is ambiguous.",
      inputSchema: z.object({
        reviewId: z.string().uuid().optional(),
        items: z.array(taskTitle).min(1).max(8),
      }),
      execute: async input => enqueue(input, async () => {
        const visits = await listConsultations(userId);
        const reviews = visits.flatMap(visit => visit.medicationReviews ?? [])
          .filter(review => !input.reviewId || input.reviewId === review.id);
        if (reviews.length !== 1) return blocked(reviews.length
          ? "Which medicine and visit is this checklist for?"
          : "I couldn't find a medicine review for that list. Open or record a consultation first.");
        const [review] = reviews;
        const items = newItems(input.items, title => title, review.checklist.map(item => item.label));
        if (items.length) {
          await updateMedicationReview(userId, review.id, {
            checklist: [...review.checklist, ...items.map(label => ({
              id: crypto.randomUUID(), label, completed: false,
            }))],
          });
        }
        return checklistReceipt(review.extractedMedicationName + " review checklist", items);
      }),
    }),
    changeReviewTask: tool({
      description: "Edit a personal medicine review checklist item only. Never alter findings, prescriptions, safety warnings or clinical instructions. Use listReviewTasks if needed. " + taskInstructions,
      inputSchema: z.object({
        reviewId: z.string().uuid().optional().describe("Supply when more than one review matches the request."),
        action: taskAction,
        title: taskTitle,
        newTitle: taskTitle.optional(),
      }),
      execute: async input => enqueue(input, async () => {
        const { action, reviewId, title, newTitle } = input;
        const visits = await listConsultations(userId);
        const reviews = visits.flatMap(visit => visit.medicationReviews ?? [])
          .filter(review => !reviewId || reviewId === review.id);
        if (!reviews.length) return blocked("There is no matching medicine review yet.");
        const candidates = reviews.filter(review =>
          action === "add" || review.checklist.some(item => sameTitle(item.label, title))
        );
        if (!candidates.length) return blocked("I couldn't find that item on a medicine checklist.");
        if (candidates.length > 1) return blocked("Which medicine and visit did you mean?");
        const [review] = candidates;
        const { checklist } = review;
        const matches = checklist.filter(item => sameTitle(item.label, title));
        if (action === "add") {
          if (matches.length) return blocked("That item is already on your medicine checklist.");
          await updateMedicationReview(userId, review.id, {
            checklist: [...checklist, { id: crypto.randomUUID(), label: title, completed: false }],
          });
          return saved('Added “' + title + '” to the ' + review.extractedMedicationName + ' checklist.');
        }
        if (matches.length !== 1) return blocked("Several checklist items share that name. Which one?");
        const [target] = matches;
        if (action === "remove") {
          if (!canRemove(request, target.label)) return clarifyRemoval;
          await updateMedicationReview(userId, review.id, {
            checklist: checklist.filter(item => item.id !== target.id),
          });
          return saved('Removed “' + target.label + '” from the medicine checklist.');
        }
        if (action === "rename" && !newTitle) return blocked("How should I rename that item?");
        const changed = action === "rename"
          ? { ...target, label: newTitle! }
          : { ...target, completed: action === "complete" };
        await updateMedicationReview(userId, review.id, {
          checklist: checklist.map(item => item.id === target.id ? changed : item),
        });
        if (action === "rename") return saved('Changed the checklist item to “' + changed.label + '”.');
        return saved('Marked “' + target.label + '” ' + (changed.completed ? "done." : "pending."));
      }),
    }),
  };
}
