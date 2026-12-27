import { blocked, sameTitle, saved } from "./task-actions";

export function newItems<T>(
  items: T[],
  title: (item: T) => string,
  existing: string[]
): T[] {
  const titles = [...existing];
  return items.filter(item => {
    const name = title(item);
    if (titles.some(other => sameTitle(other, name))) return false;
    titles.push(name);
    return true;
  });
}

export function checklistReceipt(destination: string, titles: string[], incomplete = false) {
  if (!titles.length) {
    return blocked(incomplete
      ? "I couldn't verify the save. Check your dashboard before trying again."
      : "Those items are already on your " + destination + ".");
  }
  const items = titles.map(title => "• " + title).join("\n");
  const note = incomplete ? "\nI couldn't verify the remaining items. Check your dashboard before trying again." : "";
  return saved("Added to your " + destination + ":\n" + items + note);
}

export async function appendChecklist<T>(
  items: T[],
  destination: string,
  add: (item: T) => Promise<string>
) {
  const titles: string[] = [];
  for (const item of items) {
    try {
      titles.push(await add(item));
    } catch {
      return checklistReceipt(destination, titles, true);
    }
  }
  return checklistReceipt(destination, titles);
}
