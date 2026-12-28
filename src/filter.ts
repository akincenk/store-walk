import type { Walk } from "./model";

/** Empty fields match everything. Dates are YYYY-MM-DD, both ends included. */
export const NO_FILTER = { store: "", checklist: "", from: "", to: "" };

/** Dates compare against the finish day on the walker's own clock, the same day the list shows. */
export function filterWalks(finished: Walk[], f: typeof NO_FILTER): Walk[] {
  return finished.filter((w) => {
    const day = w.finishedAt!.slice(0, 10);
    return (
      (!f.store || w.store === f.store) &&
      (!f.checklist || w.templateName === f.checklist) &&
      (!f.from || day >= f.from) &&
      (!f.to || day <= f.to)
    );
  });
}

/** Finished walks whose finish time is more than this many days ago; none for a number that makes no sense. */
export function olderThan(finished: Walk[], days: number, now = new Date()): Walk[] {
  if (!Number.isInteger(days) || days < 1) return [];
  return finished.filter((w) => Date.parse(w.finishedAt!) < now.getTime() - days * 24 * 60 * 60 * 1000);
}
