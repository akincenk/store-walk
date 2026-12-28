import { allItems, answerOf, type AnswerRecord, type Walk } from "./model";

/**
 * Answers on their way to IndexedDB, kept in localStorage because that write is done before the tap returns.
 * If the page goes away before the database has them, the next start puts them in.
 * Each tab has its own keys, so a tab that stays open never clears what a closed one left.
 */
type Pending = Record<string, { answer: AnswerRecord | null; at: number }>;
const PREFIX = "store-walk:pending:";
const TAB = crypto.randomUUID();
const running = new Map<string, number>();

function read(key: string): Pending {
  return JSON.parse(localStorage.getItem(key) ?? "{}") as Pending;
}

/** Notes what a change does to the answers on screen. Call the result once the database has it or refused it. */
export function notePending(before: Walk, after: Walk): () => void {
  const key = `${PREFIX}${TAB}:${before.id}`;
  const changed = allItems(after).filter((i) => answerOf(after, i.id) !== answerOf(before, i.id));
  try {
    const entries = changed.map((i) => [i.id, { answer: answerOf(after, i.id) ?? null, at: Date.now() }]);
    if (entries.length) localStorage.setItem(key, JSON.stringify({ ...read(key), ...Object.fromEntries(entries) }));
  } catch {
    // Storage is full: the database write that follows reports it if it fails too.
  }
  running.set(key, (running.get(key) ?? 0) + 1);
  return () => {
    const left = running.get(key)! - 1;
    running.set(key, left);
    if (left === 0) localStorage.removeItem(key);
  };
}

export function pendingWalks(): { key: string; id: string }[] {
  return Object.keys(localStorage)
    .filter((key) => key.startsWith(PREFIX))
    .map((key) => ({ key, id: key.slice(PREFIX.length + TAB.length + 1) }));
}

/** Puts the noted answers in, except where the walk has a newer one. */
export function applyPending(walk: Walk, key: string): Walk {
  if (walk.finishedAt) return walk;
  const answers = new Map(Object.entries(walk.answers));
  for (const [itemId, { answer, at }] of Object.entries(read(key))) {
    const stored = answers.get(itemId);
    if (stored && Date.parse(stored.at) > at) continue;
    if (answer) answers.set(itemId, answer);
    else answers.delete(itemId);
  }
  return { ...walk, answers: Object.fromEntries(answers) };
}

export function forgetPending(key: string): void {
  localStorage.removeItem(key);
}
