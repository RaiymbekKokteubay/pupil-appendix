import type { ReactNode } from "react";

export function Section({
  id,
  letter,
  title,
  question,
  children,
}: {
  id: string;
  letter: string;
  title: string;
  question: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="section" aria-labelledby={`${id}-title`}>
      <header className="view-head">
        <span className="disc" aria-hidden="true">
          {letter}
        </span>
        <div>
          <h2 id={`${id}-title`}>{title}</h2>
          <p className="question">{question}</p>
        </div>
      </header>
      {children}
    </section>
  );
}

/** Figure with a heading. A leading figure number ("A1. ...") is set apart from the rest of the title. */
export function ChartBlock({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  const m = /^([A-Z]\d+)\.\s+(.*)$/.exec(title);
  return (
    <figure className="chart-block">
      <figcaption>
        <h3>
          {m ? (
            <>
              <span className="fig-id">{m[1]}</span> {m[2]}
            </>
          ) : (
            title
          )}
        </h3>
        {note ? <p className="chart-note">{note}</p> : null}
      </figcaption>
      {children}
    </figure>
  );
}

/** Placeholder for the student's own 2-3 sentence interpretation. Do not fill in automatically. */
export function Takeaway({ id }: { id: string }) {
  return (
    <aside className="takeaway" data-takeaway={id} aria-label={`Takeaway ${id} placeholder`}>
      <strong>TAKEAWAY — to be written by student.</strong> 2–3 sentences, descriptive only.
    </aside>
  );
}

export function DoesNotShow({ children }: { children: ReactNode }) {
  return (
    <p className="does-not-show">
      <strong>What this does not show:</strong> {children}
    </p>
  );
}

export function Source({ children }: { children: ReactNode }) {
  return (
    <p className="source">
      Source: <span className="source-files">{children}</span>
    </p>
  );
}

export function Toggle<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="toggle" role="radiogroup" aria-label={label}>
      <span className="toggle-label">{label}</span>
      <span className="segmented">
        {options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={o.value === value}
            className={o.value === value ? "on" : ""}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </span>
    </div>
  );
}
