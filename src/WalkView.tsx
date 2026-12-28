import { useEffect, useState, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { Reading } from "./Reading";
import { ScreenHeading } from "./ScreenHeading";
import { getWalk, saveWalk } from "./db";
import {
  finish,
  problems,
  progress,
  setAnswer,
  setReading,
  type Answer,
  shortTime,
  type Problem,
  type Walk,
} from "./model";

const CHOICES: [Answer, string][] = [
  ["yes", "Yes"],
  ["no", "No"],
  ["na", "N/A"],
];

export function WalkView({ id, onBack }: { id: string; onBack: () => void }) {
  const [walk, setWalk] = useState<Walk | null | undefined>(undefined);
  const [shown, setShown] = useState<Problem[]>([]);

  useEffect(() => {
    getWalk(id).then((w) => setWalk(w ?? null));
  }, [id]);

  if (walk === undefined)
    return (
      <main>
        <p>Loading...</p>
      </main>
    );
  if (walk === null) {
    return (
      <main>
        <p role="alert">This walk was not found. It may have been deleted.</p>
        <button onClick={onBack}>Back to list</button>
      </main>
    );
  }
  const current = walk;
  const locked = Boolean(current.finishedAt);

  async function update(next: Walk) {
    setWalk(next);
    if (shown.length) setShown(problems(next));
    await saveWalk(next);
  }

  async function tryFinish() {
    const blocking = problems(current);
    flushSync(() => setShown(blocking)); // the list has to be on the page before it can take focus
    if (blocking.length) {
      document.getElementById("problems")?.focus();
      return;
    }
    await saveWalk(finish(current));
    onBack();
  }

  // Move focus, not only the scroll position, so keyboard and screen reader users land on the item.
  // Also keeps the URL on #walk/<id>; a plain hash jump would close the walk.
  function goTo(e: MouseEvent, itemId: string) {
    e.preventDefault();
    const field = document.getElementById(`item-${itemId}`);
    const target = field?.querySelector<HTMLElement>(current.answers[itemId] ? "textarea" : "input");
    target?.focus();
    field?.scrollIntoView?.({ block: "center" });
  }

  const p = progress(current);
  return (
    <main>
      <button className="secondary" onClick={onBack}>
        Back to list
      </button>
      <ScreenHeading>{current.templateName}</ScreenHeading>
      <p>
        {current.store}, {current.by}, started {shortTime(current.startedAt)}
        {locked ? `, finished ${shortTime(current.finishedAt!)}` : ""}.
      </p>
      <p aria-live="polite">
        {p.answered} of {p.total} answered
      </p>

      {shown.length > 0 ? (
        <div id="problems" role="alert" tabIndex={-1} className="problems">
          <p>Before finishing:</p>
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
            const a = current.answers[item.id];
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
                  {item.required ? <span className="req"> (required)</span> : null}
                </legend>
                {item.number ? (
                  <Reading
                    range={item.number}
                    answer={a}
                    onReading={(reading, note) => update(setReading(current, item.id, reading, note))}
                    onNotApplicable={(note) => update(setAnswer(current, item.id, "na", note))}
                  />
                ) : (
                  <div className="choices">
                    {CHOICES.map(([value, label]) => (
                      <label key={value}>
                        <input
                          type="radio"
                          name={item.id}
                          value={value}
                          checked={a?.value === value}
                          onChange={() => update(setAnswer(current, item.id, value, a?.note ?? ""))}
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                )}
                {a ? (
                  <label className="note">
                    Note{a.value === "no" ? (item.number ? " (needed, out of range)" : " (needed for No)") : ""}
                    <textarea
                      value={a.note}
                      rows={2}
                      onChange={(e) =>
                        update(
                          a.reading === undefined
                            ? setAnswer(current, item.id, a.value, e.target.value)
                            : setReading(current, item.id, a.reading, e.target.value),
                        )
                      }
                    />
                  </label>
                ) : null}
              </fieldset>
            );
          })}
        </section>
      ))}

      {locked ? null : <button onClick={tryFinish}>Finish walk</button>}
    </main>
  );
}
