import type { ToolSet } from "ai";
import { expect, it, vi } from "vitest";
import { visitTools } from "./visit-tools";
import { reviewTools } from "./review-tools";
import { routineTools } from "./routine-tools";
import { demoTaskTools } from "./demo-task";

const services = vi.hoisted(() => ({
  listAppointments: vi.fn(),
  createPrepTask: vi.fn(),
  createDoctorQuestion: vi.fn(),
  createRoutineTask: vi.fn(),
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

it("adds distinct generated Milo tasks and questions only to the intended visit", async () => {
  services.listAppointments.mockResolvedValue([{ ...visit, specialty: "Cardiology" }, {
    ...visit, id: "other", specialty: "Dentist",
  }]);
  const tools = visitTools(owner, "Make a Cardiology checklist");
  const items = [
    { kind: "task", title: "Bring notebook" },
    { kind: "task", title: "Pack reading glasses" },
    { kind: "question", title: "What should I bring next time?" },
  ];
  const name = "addVisitChecklist";
  expect(await call(tools, name, { items })).toMatchObject({ saved: false });
  await call(tools, name, { appointmentId: visit.id, items });
  expect(services.createPrepTask).toHaveBeenCalledExactlyOnceWith(owner, visit.id, {
    title: "Pack reading glasses", source: "ai_suggestion",
  });
  expect(services.createDoctorQuestion).toHaveBeenCalledExactlyOnceWith(owner, visit.id, expect.objectContaining({
    question: "What should I bring next time?", confirmationStatus: "unconfirmed",
  }));
});

it("reports only the saved portion of a generated routine when a write fails", async () => {
  services.listRoutineTasks.mockResolvedValue([task]);
  services.createRoutineTask
    .mockResolvedValueOnce({ title: "Read the mail", scheduledLabel: "4 PM" })
    .mockRejectedValueOnce(new Error("database unavailable"));
  const tools = routineTools(owner, "Make a to-do list");
  const result = await call(tools, "addRoutineChecklist", { items: [
    { title: "Bring notebook", scheduledTime: "15:00" },
    { title: "Read the mail", scheduledTime: "16:00" },
    { title: "Set out tomorrow's clothes", scheduledTime: "17:00" },
  ] });
  expect(result).toMatchObject({ saved: true, message: expect.stringContaining("Read the mail at 4 PM") });
  expect(result).toMatchObject({ message: expect.stringContaining("couldn't verify the remaining items") });
  expect(result).not.toMatchObject({ message: expect.stringContaining("Set out tomorrow's clothes") });
  expect(services.createRoutineTask).toHaveBeenCalledTimes(2);
});

it("adds new Demo items in one reply and drops duplicates", async () => {
  const tools = demoTaskTools("milo", JSON.stringify({ tasks: [task] }), "Make a checklist")!;
  expect(await call(tools, "addSampleChecklist", { items: [
    { title: "bring notebook!" },
    { title: "Pack glasses" },
    { title: "Pack glasses" },
    { title: "What should I bring next time?", kind: "question" },
  ] })).toMatchObject({ actions: [
    { op: "add", title: "Pack glasses" },
    { op: "add", title: "What should I bring next time?", kind: "question" },
  ] });
  expect(services.createPrepTask).not.toHaveBeenCalled();
});
