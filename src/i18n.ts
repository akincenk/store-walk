import { en, type Messages } from "./messages/en";
import { fr } from "./messages/fr";

export const LANGUAGES = { en: "English", fr: "Français" } as const;
export type Lang = keyof typeof LANGUAGES;
const MESSAGES: Record<Lang, Messages> = { en, fr };
const KEY = "store-walk:lang";

/** The manual choice, else the first browser language the app has, else English. */
export function detectLang(saved: string | null, preferred: readonly string[]): Lang {
  const known = (l: string): l is Lang => Object.hasOwn(LANGUAGES, l);
  if (saved && known(saved)) return saved;
  return preferred.map((l) => l.slice(0, 2).toLowerCase()).find(known) ?? "en";
}

let current: Lang = detectLang(localStorage.getItem(KEY), navigator.languages);
const listeners = new Set<() => void>();
document.documentElement.lang = current;

export const lang = (): Lang => current;
/** The texts in the current language. */
export const m = (): Messages => MESSAGES[current];

export function setLang(next: Lang): void {
  current = next;
  localStorage.setItem(KEY, next);
  document.documentElement.lang = next;
  listeners.forEach((l) => l());
}

export function onLangChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
