import { describe, expect, it, vi } from "vitest";
import { canRemove, saved, taskQueue } from "./task-actions";

describe("deletion of checklist items", () => {
  it.each([
    "Remove Call clinic from my checklist",
    "Please delete the task called Call clinic.",
    "Can you remove “Call clinic” now?",
    "Cancel my reminder to call clinic",
  ])("accepts a direct request: %s", request => {
    expect(canRemove(request, "Call clinic")).toBe(true);
  });

  it.each([
    "Please do not remove Call clinic.",
    "Don't delete Call clinic.",
    "Can I delete Call clinic?",
    "How do I remove Call clinic?",
    "Did you remove Call clinic?",
    "Mark Call clinic done",
    "Remove Walk outside and leave Call clinic",
    "Delete Call clinic manager",
    "Remove it",
  ])("rejects a missing or unclear request: %s", request => {
    expect(canRemove(request, "Call clinic")).toBe(false);
  });
});

it("deduplicates repeated model calls and serializes changes to the same checklist", async () => {
  const enqueue = taskQueue();
  const first = vi.fn(async () => saved("added"));
  const events: string[] = [];
  const add = () => enqueue({ action: "add" }, async () => {
    const result = await first();
    events.push("added");
    return result;
  });
  const finish = () => enqueue({ action: "finish" }, async () => {
    events.push("finished");
    return saved("done");
  });
  const [a,b] = await Promise.all([add(), add(), finish()]);
  expect(a).toEqual(b);
  expect(first).toHaveBeenCalledOnce();
  expect(events).toEqual(["added", "finished"]);
});
