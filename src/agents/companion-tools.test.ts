import type { ToolSet } from "ai";
import { expect, it, vi } from "vitest";
import { visitTools } from "./visit-tools";
import { reviewTools } from "./review-tools";
import { routineTools } from "./routine-tools";
import { demoTaskTools } from "./demo-task";

const services = vi.hoisted(() => ({
  listAppointments: vi.fn(),
  updatePrepTask: vi.fn(),
  deletePrepTask: vi.fn(),
  listConsultations: vi.fn(),
  updateMedicationReview: vi.fn(),
  listRoutineTasks: vi.fn(),
  updateRoutineTask: vi.fn(),
  deleteRoutineTask: vi.fn(),
}));

vi.mock("@/server/milo-service", () => services);
vi.mock("@/server/luna-service", () => services);
vi.mock("@/server/nori-service", () => services);

function call(tools: ToolSet, name: string, input: object) {
  return tools[name].execute!(input, { toolCallId: "sample-turn", messages: [], context: {} });
}

const owner = "patient-one";
const task = { id: "task-one", title: "Bring notebook", completed: false };
const visit = { id: "visit-one", status: "upcoming", prepTasks: [task] };

it("Milo edits the named task only in the patient's upcoming visit", async () => {
  services.listAppointments.mockResolvedValue([visit, { ...visit, id: "old", status: "completed" }]);
  const tools = visitTools(owner, "Mark Bring notebook done");
  await call(tools, "changeVisitItem", { action: "complete", kind: "task", title: task.title });
  expect(services.listAppointments).toHaveBeenCalledWith(owner);
  expect(services.updatePrepTask).toHaveBeenCalledWith(owner, visit.id, task.id, { completed: true });
});

it("Milo refuses to guess between similar visits or act on unrelated appointments", async () => {
  services.listAppointments.mockResolvedValue([visit, { ...visit, id: "second" }]);
  const tools = visitTools(owner, "Remove Bring notebook");
  const input = { action: "remove", kind: "task", title: task.title };
  for (const appointmentId of [undefined, "another-patient"]) {
    expect(await call(tools, "changeVisitItem", { ...input, appointmentId })).toMatchObject({ saved: false });
  }
  expect(services.deletePrepTask).not.toHaveBeenCalled();
});

it("Luna edits just the checklist and keeps the other steps and medicine findings intact", async () => {
  const item = { id: task.id, label: task.title, completed: false };
  const second = { id: "second", label: "Ask pharmacist", completed: true };
  const review = { id: "review", checklist: [item, second], reviewStatus: "pending" };
  services.listConsultations.mockResolvedValue([{ medicationReviews: [review] }]);
  const tools = reviewTools(owner, "Rename Bring notebook to Bring notes");
  await call(tools, "changeReviewTask", { action: "rename", title: task.title, newTitle: "Bring notes" });
  expect(services.listConsultations).toHaveBeenCalledWith(owner);
  expect(services.updateMedicationReview).toHaveBeenCalledWith(owner, review.id, {
    checklist: [{ ...item, label: "Bring notes" }, second],
  });
});

it("Nori disambiguates by original reminder time and refuses unrequested deletion", async () => {
  const morning = { ...task, scheduledTime: "09:00" };
  const afternoon = { ...task, id: "afternoon", scheduledTime: "15:00" };
  services.listRoutineTasks.mockResolvedValue([morning, afternoon]);
  services.updateRoutineTask.mockResolvedValue({ ...afternoon, scheduledLabel: "6 PM" });
  const tools = routineTools(owner, "Move the 3 PM Bring notebook task to 6 PM");
  const input = { action: "reschedule", title: task.title, scheduledTime: "18:00" };
  expect(await call(tools, "changeRoutineTask", input)).toMatchObject({ saved: false });
  await call(tools, "changeRoutineTask", { ...input, currentTime: "15:00" });
  expect(services.updateRoutineTask).toHaveBeenCalledWith(owner, afternoon.id, { scheduledTime: "18:00" });
  await call(tools, "changeRoutineTask", { ...input, action: "remove", currentTime: "15:00" });
  expect(services.deleteRoutineTask).not.toHaveBeenCalled();
});

it("demo changes can only target the supplied sample list", async () => {
  const tools = demoTaskTools("milo", JSON.stringify({ tasks: [task] }), "Remove Bring notebook")!;
  const result = await call(tools, "changeSampleTask", { op: "remove", title: task.title });
  expect(result).toMatchObject({ action: { op: "remove", id: task.id } });
  expect(services.listAppointments).not.toHaveBeenCalled();
  expect(services.deletePrepTask).not.toHaveBeenCalled();
  expect(demoTaskTools("milo", "{}", "remove everything")).toBeUndefined();
});
