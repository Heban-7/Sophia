import { Link } from "react-router";
import { WHOLE, WHOLE_QUESTION, WHOLE_QUESTIONS } from "../../../shared/foundation.ts";
import { AnswerBox, Begin, LightLine, progressOf } from "../components/Journey.tsx";
import { useFields } from "../components/Scene.tsx";
import { PageBar } from "../components/ui.tsx";
import { useBoot } from "../lib.ts";

/** The whole journey on one page, and the question behind it. */
export function Journey() {
  const fields = useFields(), boot = useBoot();
  if (!fields || !boot) return null;
  const name = boot.collections.find((c) => c.name === "The Human Foundation");
  return (
    <>
      <PageBar home="/today" />
      {fields.length ? (
        <>
          <h1>{name?.name ?? "The journey"}</h1>
          <p className="lede" style={{ marginTop: 10 }}>{name?.description ?? "One question at a time."} Each field grows lighter as you read its books, and is only fully lit once you have answered it yourself.</p>
          <ol className="field-list">{fields.map((f) => (
            <li key={f.field.id}>
              <Link to={`/journey/${f.field.id}`}>
                <span className="numeral" aria-hidden="true">{f.numeral}</span>
                <span><strong>{f.field.question}</strong><span className="soft">{f.field.name}</span><LightLine field={f} /><span className="visually-hidden">{progressOf(f)}</span></span>
              </Link>
            </li>
          ))}</ol>
          <section className="section whole">
            <p className="soft">{WHOLE_QUESTIONS.join(" ")} And:</p>
            <h2>{WHOLE_QUESTION}</h2>
            <AnswerBox field={WHOLE} question={WHOLE_QUESTION} />
          </section>
          <p className="soft" style={{ marginTop: 34 }}>This is not a fixed list. <Link to="/settings/shelves">Change the fields, or add one of your own</Link>.</p>
        </>
      ) : <Begin />}
    </>
  );
}
