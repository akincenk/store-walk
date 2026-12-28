import { useEffect, useState, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { Reading } from "./Reading";
import { ScreenHeading } from "./ScreenHeading";
import { m } from "./i18n";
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

const CHOICES: Answer[] = ["yes", "no", "na"];

export function WalkView({ id, onBack }: { id: string; onBack: () => void }) {
  const [walk, setWalk] = useState<Walk | null | undefined>(undefined);
  const [shown, setShown] = useState<Problem[]>([]);

  useEffect(() => {
    getWalk(id).then((w) => setWalk(w ?? null));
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
                  {item.required ? <span className="req"> {m().requiredMark}</span> : null}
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
                    {CHOICES.map((value) => (
                      <label key={value}>
                        <input
                          type="radio"
                          name={item.id}
                          value={value}
                          checked={a?.value === value}
                          onChange={() => update(setAnswer(current, item.id, value, a?.note ?? ""))}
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

      {locked ? null : <button onClick={tryFinish}>{m().finish}</button>}
    </main>
  );
}
