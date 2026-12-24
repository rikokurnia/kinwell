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
  const normalized = words(a);
  return normalized ? normalized === words(b) : a.trim() === b.trim();
}

export function canRemove(request: string, title: string) {
  const text = words(request.replaceAll("’", "'"));
  if (/\b(no|never|not|don t|dont|do nt|shouldn t|shouldnt|can t|cant|avoid|without|instead of|keep|how|what if|if i|why|did you|should i|can i|could i)\b/.test(text)) {
    return false;
  }
  // Match the named object of a direct request, not a different item mentioned
  // elsewhere in the conversation, or a longer title with the same prefix.
  const verb = /\b(remove|delete|erase|discard|cancel|drop|take off)\b/.exec(text);
  if (!verb) return false;
  const object = text.slice(verb.index + verb[0].length).trim();
  const target = words(title);
  if (!target) return false;
  const start = (" " + object + " ").indexOf(" " + target + " ");
  if (start === -1) return false;
  const prefix = object.slice(0, start).trim();
  const suffix = object.slice(start + target.length).trim();
  if (prefix && !/^(the|my|a|prep|visit|medicine|review|checklist|daily|routine|task|item|question|reminder|called|named|for|to| )+$/.test(prefix)) return false;
  return !suffix || /^(from|on|off|at|please|today|task|reminder|item|question|for|now)\b/.test(suffix);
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
