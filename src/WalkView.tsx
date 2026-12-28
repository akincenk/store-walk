import { useEffect, useRef, useState, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { Reading } from "./Reading";
import { ScreenHeading } from "./ScreenHeading";
import { m } from "./i18n";
import { getWalk, updateWalk } from "./db";
import {
  answerOf,
  finish,
  problems,
  sameAnswers,
  progress,
  setAnswer,
  setReading,
  type Answer,
  shortTime,
  type Problem,
  type Walk,
} from "./model";

const CHOICES: Answer[] = ["yes", "no", "na"];

export function WalkView({ id, onBack }: { id: string; onBack: () => void }) {
  const [walk, setWalk] = useState<Walk | null | undefined>(undefined);
  const [shown, setShown] = useState<Problem[]>([]);
  // Counts reads from storage, so a half-typed reading on screen is replaced by the stored one.
  const [reads, setReads] = useState(0);
  const [notSaved, setNotSaved] = useState(false);

  const onScreen = useRef<Walk | null>(null);
  const changes = useRef(0);

  function show(w: Walk | null) {
    onScreen.current = w;
    setWalk(w);
  }

  useEffect(() => {
    async function load() {
      const before = changes.current;
      const w = (await getWalk(id)) ?? null;
      if (changes.current !== before) return load(); // answered while reading: this copy is already old
      // Nothing new: leave the screen alone, with its focus and any half-typed text.
      if (w && onScreen.current && sameAnswers(w, onScreen.current)) return;
      show(w);
      setReads((n) => n + 1);
    }
    const onVisible = () => document.visibilityState === "visible" && void load();
    void load();
    document.addEventListener("visibilitychange", onVisible); // another tab may have changed the walk
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [id]);

  if (walk === undefined)
    return (
      <main>
        <p>{m().loading}</p>
      </main>
    );
  if (walk === null) {
    return (
      <main>
        <p role="alert">{m().walkMissing}</p>
        <button onClick={onBack}>{m().backToList}</button>
      </main>
    );
  }
  const current = walk;
  const locked = Boolean(current.finishedAt);

  /** Shows the change at once, then stores it; when it cannot be stored the screen goes back to what is. */
  async function update(change: (w: Walk) => Walk): Promise<boolean> {
    const next = change(current);
    changes.current++;
    show(next);
    if (shown.length) setShown(problems(next));
    try {
      await updateWalk(current, change);
      setNotSaved(false);
      return true;
    } catch {
      setNotSaved(true);
      show((await getWalk(id)) ?? null);
      setReads((n) => n + 1);
      return false;
    }
  }

  async function tryFinish() {
    // Text that is not a number has no answer behind it; finishing would drop it without a word.
    const unreadable = document.querySelector<HTMLInputElement>("fieldset input:invalid");
    if (unreadable) {
      unreadable.reportValidity();
      return;
    }
    const blocking = problems(current);
    flushSync(() => setShown(blocking)); // the list has to be on the page before it can take focus
    if (blocking.length) {
      document.getElementById("problems")?.focus();
      return;
    }
    if (await update((w) => finish(w))) onBack();
  }

  // Move focus, not only the scroll position, so keyboard and screen reader users land on the item.
  // Also keeps the URL on #walk/<id>; a plain hash jump would close the walk.
  function goTo(e: MouseEvent, itemId: string) {
    e.preventDefault();
    const field = document.getElementById(`item-${itemId}`);
    const target = field?.querySelector<HTMLElement>(answerOf(current, itemId) ? "textarea" : "input");
    target?.focus();
    field?.scrollIntoView?.({ block: "center" });
  }

  const p = progress(current);
  return (
    <main>
      <button className="secondary" onClick={onBack}>
        {m().backToList}
      </button>
      <ScreenHeading>{current.templateName}</ScreenHeading>
      <p>
        {m().walkLine(
          current.store,
          current.by,
          shortTime(current.startedAt),
          current.finishedAt ? shortTime(current.finishedAt) : null,
        )}
      </p>
      <p aria-live="polite">{m().answered(p.answered, p.total)}</p>

      {notSaved ? (
        <p role="alert" className="problems">
          {m().answerNotSaved}
        </p>
      ) : null}
      {shown.length > 0 ? (
        <div id="problems" role="alert" tabIndex={-1} className="problems">
          <p>{m().beforeFinishing}</p>
          <ul>
            {shown.map((pr) => (
              <li key={pr.itemId + pr.message}>
                <a href={`#item-${pr.itemId}`} onClick={(e) => goTo(e, pr.itemId)}>
                  {pr.message}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {current.sections.map((section, index) => (
        <section key={index}>
          <h2>{section.title}</h2>
          {section.items.map((item) => {
            const a = answerOf(current, item.id);
            const flagged = shown.some((pr) => pr.itemId === item.id);
            return (
              <fieldset
                key={item.id}
                id={`item-${item.id}`}
                className={flagged ? "flagged" : undefined}
                disabled={locked}
              >
                <legend>
                  {item.text}
                  {item.required ? <span className="req"> {m().requiredMark}</span> : null}
                </legend>
                {item.number ? (
                  <Reading
                    key={reads}
                    range={item.number}
                    answer={a}
                    onReading={(reading, note) => update((w) => setReading(w, item.id, reading, note))}
                    onNotApplicable={(note) => update((w) => setAnswer(w, item.id, "na", note))}
                  />
                ) : (
                  <div className="choices">
                    {CHOICES.map((value) => (
                      <label key={value}>
                        <input
                          type="radio"
                          name={item.id}
                          value={value}
                          checked={a?.value === value}
                          onChange={() => update((w) => setAnswer(w, item.id, value, a?.note ?? ""))}
                        />
                        {m()[value]}
                      </label>
                    ))}
                  </div>
                )}
                {a ? (
                  <label className="note">
                    {a.value !== "no" ? m().note : item.number ? m().noteNeededReading : m().noteNeededNo}
                    <textarea
                      value={a.note}
                      rows={2}
                      onChange={(e) => {
                        const note = e.target.value;
                        void update((w) =>
                          a.reading === undefined
                            ? setAnswer(w, item.id, a.value, note)
                            : setReading(w, item.id, a.reading, note),
                        );
                      }}
                    />
                  </label>
                ) : null}
              </fieldset>
            );
          })}
        </section>
      ))}

      {locked ? null : <button onClick={tryFinish}>{m().finish}</button>}
    </main>
  );
}
