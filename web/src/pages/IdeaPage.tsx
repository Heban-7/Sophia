import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import type { Idea, LinkedItem, QuestionStatus, RelationId } from "../../../shared/types.ts";
import { ConnectDialog, Connections, KIND_LABEL } from "../components/Connect.tsx";
import { BookSelect } from "../components/Sessions.tsx";
import { Choice, Topics, Write } from "../components/ui.tsx";
import { api, intOrNull, useAct, useApi, useAutosave, useBoot, useRemove } from "../lib.ts";
import { useQueryClient } from "@tanstack/react-query";

export function IdeaPage() {
  const { id = "" } = useParams();
  const { data, error } = useApi<{ idea: Idea; links: LinkedItem[] }>(`/ideas/${id}`);
  if (error) return <div className="empty"><h1>That idea is not here</h1><p>If it was deleted, you can restore it in <Link to="/settings/data">Settings</Link>.</p><Link className="btn" to="/ideas">Back to ideas</Link></div>;
  if (!data || data.idea.id !== id) return null;
  return <Editor key={id} idea={data.idea} links={data.links} />;
}

const SIDES: [string, RelationId[]][] = [["Helps answer it", ["answers", "example", "builds"]], ["Agrees", ["supports"]], ["Disagrees", ["challenges"]], ["Related", ["relates"]]];

function Editor({ idea, links }: { idea: Idea; links: LinkedItem[] }) {
  const [f, setF] = useState({ text: idea.text, detail: idea.detail });
  const [adding, setAdding] = useState(false);
  const [state, setState] = useState("");
  const qc = useQueryClient();
  const act = useAct();
  const remove = useRemove();
  const go = useNavigate();
  const boot = useBoot();
  const isQuestion = idea.kind === "question";
  const save = (p: object) => void act("PATCH", `/ideas/${idea.id}`, p).catch(() => {});
  const flush = useAutosave(f, async (v, closing) => {
    if (!v.text.trim()) return setState("An idea cannot be empty. Delete it instead.");
    await api("PATCH", `/ideas/${idea.id}`, v, { keepalive: closing }).then(() => setState("Saved"), (e: Error) => { setState(e.message); throw e; });
    void qc.invalidateQueries({ refetchType: "none" });
  });
  const self = { type: "idea" as const, id: idea.id, label: f.text, kind: idea.kind };

  return (
    <article className="note">
      <h1 className="visually-hidden">{f.text}</h1>
      <div className="note-bar"><Link className="soft" to="/ideas">Ideas</Link><span className="soft small" role="status">{state}</span></div>
      <Write className={`note-title ${idea.kind}`} value={f.text} onChange={(text) => setF({ ...f, text })} onBlur={() => void flush()} aria-label={KIND_LABEL[idea.kind]} />
      <div className="note-meta">
        {isQuestion && <Choice<QuestionStatus> label="Where this question stands" value={idea.status} onChange={(status) => save({ status })} options={[["open", "Open"], ["exploring", "Exploring"], ["settled", "Settled for now"]]} />}
        <label>Book <BookSelect value={idea.book_id} onChange={(book_id) => save({ book_id })} none="No book" /></label>
        {idea.book_id && <label className="pages-from">Page <input className="input" inputMode="numeric" defaultValue={idea.page ?? ""} onBlur={(e) => intOrNull(e.target.value) !== idea.page && save({ page: intOrNull(e.target.value) })} /></label>}
      </div>
      <section className="prompt">
        <h2>{isQuestion ? "What I think so far" : idea.kind === "quote" ? "Why I kept it" : "More about it"}</h2>
        <Write value={f.detail} onChange={(detail) => setF({ ...f, detail })} onBlur={() => void flush()} minRows={3} placeholder={isQuestion ? "Your working answer. Change it as you learn." : "Optional"} aria-label={isQuestion ? "What I think so far" : "More about it"} />
      </section>
      <section className="prompt">
        {isQuestion ? (
          <>
            <div className="section-head" style={{ marginBottom: 6 }}><h2>Gathered so far</h2><button className="btn small" onClick={() => setAdding(true)}>Add to this question</button></div>
            {links.length ? SIDES.map(([title, rel]) => {
              const side = links.filter((l) => rel.includes(l.relation));
              return side.length > 0 && <div key={title} className="side"><h3>{title}</h3><Connections links={side} showRelation={false} /></div>;
            }) : <p className="soft">Add ideas, quotes and books that speak to this question, including the ones that disagree with each other.</p>}
          </>
        ) : <><h2>Connections</h2><Connections links={links} from={self} /></>}
      </section>
      <section className="prompt"><h2>Topics</h2><Topics value={idea.topics} onChange={(topics) => save({ topics })} all={boot?.topics ?? []} /></section>
      <footer className="row wide note-foot">
        {idea.note_id && <Link to={`/notebook/${idea.note_id}`} className="quiet soft">Open the note it came from</Link>}
        <button className="quiet soft" onClick={() => void remove("ideas", idea.id, `${KIND_LABEL[idea.kind]} deleted`).then(() => go("/ideas"), () => {})}>Delete</button>
      </footer>
      {adding && <ConnectDialog incoming from={self} onClose={() => setAdding(false)} />}
    </article>
  );
}
