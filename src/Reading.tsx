import { useState } from "react";
import { NUMBER, parseNumber } from "./form";
import { m } from "./i18n";
import { rangeText, type AnswerRecord, type NumberRange } from "./model";

interface Props {
  range: NumberRange;
  answer: AnswerRecord | undefined;
  onReading: (reading: number | null, note: string) => void;
  onNotApplicable: (note: string) => void;
}

export function Reading({ range, answer, onReading, onNotApplicable }: Props) {
  // A half-typed number such as "-" has no value yet, so the typed text is kept apart from the saved reading.
  const [text, setText] = useState(answer?.reading === undefined ? "" : String(answer.reading));
  // Emptying the field to retype it removes the answer; the note must come back with the next digit.
  const [keptNote, setKeptNote] = useState("");
  const note = answer?.note ?? keptNote;
  const na = answer?.value === "na";

  function type(next: string) {
    setText(next);
    const n = parseNumber(next);
    if (n !== null) onReading(n, note);
    else if (answer) clear();
  }

  function clear() {
    setKeptNote(note);
    onReading(null, "");
  }

  return (
    <>
      <div className="choices">
        <label className="reading">
          {m().reading(range.unit)}
          <input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            pattern={NUMBER}
            title={m().notNumber}
            value={text}
            onChange={(e) => type(e.target.value)}
          />
        </label>
        <button
          type="button"
          className="secondary"
          aria-label={m().changeSign}
          disabled={na}
          onClick={() => type(/^\s*[-\u2212]/.test(text) ? text.replace(/[-\u2212]/, "") : `-${text}`)}
        >
          +/−
        </button>
        <label>
          <input
            type="checkbox"
            checked={na}
            onChange={() => {
              setText("");
              if (na) clear();
              else onNotApplicable(note);
            }}
          />
          {m().na}
        </label>
      </div>
      <p role="status">
        {m().allowed(rangeText(range))}
        {answer?.value === "no" ? ` ${m().outOfRange}` : ""}
        {text && !na && parseNumber(text) === null ? ` ${m().notNumber}` : ""}
      </p>
    </>
  );
}
