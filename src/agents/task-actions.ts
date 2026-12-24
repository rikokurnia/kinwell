import { z } from "zod";

export const taskTitle = z.string().trim().min(1).max(200);
export const taskAction = z.enum(["add", "rename", "complete", "reopen", "remove"]);

export type TaskOutcome = { saved: boolean; message: string };
export const saved = (message: string): TaskOutcome => ({ saved: true, message });
export const blocked = (message: string): TaskOutcome => ({ saved: false, message });

function words(value: string) {
  return value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function sameTitle(a: string, b: string) {
  return words(a) === words(b);
}

export function canRemove(request: string, title: string) {
  const text = words(request.replaceAll("’", "'"));
  if (/\b(no|never|not|don t|dont|do nt|shouldn t|shouldnt|can t|cant|avoid|without|instead of|keep|how|what if|if i)\b/.test(text)) {
    return false;
  }
  if (!/\b(remove|delete|erase|discard|cancel|drop|take off)\b/.test(text)) return false;
  // A model's proposed task ID alone is never permission to delete it.
  const target = words(title);
  return target.length > 0 && (" " + text + " ").includes(" " + target + " ");
}

export const clarifyRemoval = blocked(
  "Please say “remove” followed by the full name of the task you want to remove."
);

export const taskInstructions = [
  "For a change, call the matching tool now. Supply the current title exactly. If needed, first look it up with the list tool.",
  "If there are multiple matches, ask which one. Never guess a target. Do not remove an item unless explicitly asked.",
  "Use the returned message. If saved is false, ask the patient to clarify and do not retry automatically.",
].join(" ");

// A model may issue parallel calls or repeat the same call on a later step.
// Serialize edits within a turn and return the first result on duplicate calls.
export function taskQueue() {
  const pending = new Map<string, Promise<TaskOutcome>>();
  let tail = Promise.resolve();
  return (input: object, run: () => Promise<TaskOutcome>) => {
    const key = JSON.stringify(input);
    const existing = pending.get(key);
    if (existing) return existing;
    const result = tail.then(run).catch(() =>
      blocked("I couldn't verify that change. Please check the list before trying again.")
    );
    pending.set(key, result);
    tail = result.then(() => undefined);
    return result;
  };
}
