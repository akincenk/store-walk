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
