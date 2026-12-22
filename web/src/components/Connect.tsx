import { useEffect, useState } from "react";
import { Link } from "react-router";
import { RELATIONS, type Idea, type ItemType, type LinkedItem, type RelationId, type SearchHit } from "../../../shared/types.ts";
import { useAct, useApi, useBooks } from "../lib.ts";
import { Dialog, Field } from "./ui.tsx";

export const KIND_LABEL: Record<string, string> = { book: "Book", idea: "Idea", question: "Question", quote: "Quote", reading: "Reading note", free: "Note", review: "Review" };
export const pathOf = (type: ItemType, id: string) => ({ book: `/library/${id}`, note: `/notebook/${id}`, idea: `/ideas/${id}` })[type];
export const relationText = (r: RelationId, dir: "out" | "in") => (RELATIONS.find((x) => x.id === r) ?? RELATIONS[0])[dir];

interface Target { type: ItemType; id: string; label: string; kind: string }

/** `incoming` adds evidence to a question: the chosen item points at it. */
export function ConnectDialog({ from, incoming, onClose }: { from: Target; incoming?: boolean; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [picked, setPicked] = useState<Target | null>(null);
  const [relation, setRelation] = useState<RelationId>(incoming ? "answers" : "relates");
  const [why, setWhy] = useState("");
  const [fresh, setFresh] = useState(false);
  const act = useAct();
  const ideas = useApi<Idea[]>("/ideas").data ?? [];
  const books = useBooks() ?? [];
  useEffect(() => {
    const t = setTimeout(() => setTerm(q.trim()), 150);
    return () => clearTimeout(t);
  }, [q]);
  const hits = useApi<SearchHit[]>(term ? `/search?q=${encodeURIComponent(term)}` : null).data;
  const start: Target[] = [
    ...ideas.slice(0, 12).map((i) => ({ type: "idea" as const, id: i.id, label: i.text, kind: i.kind })),
    ...books.slice(0, 8).map((b) => ({ type: "book" as const, id: b.id, label: b.title, kind: "book" })),
  ];
  const list = (term ? (hits ?? []) : start).filter((t) => !(t.type === from.type && t.id === from.id));
  const save = async () => {
    try {
      let target = picked!;
      if (fresh) {
        const idea = await act<Idea>("POST", "/ideas", { kind: "idea", text: q });
        target = { type: "idea", id: idea.id, label: idea.text, kind: "idea" };
      }
      const [a, b] = incoming ? [target, from] : [from, target];
      await act("POST", "/links", { from_type: a.type, from_id: a.id, to_type: b.type, to_id: b.id, relation, why: why.trim() }, "Connected");
      onClose();
    } catch { /* The toast already says what went wrong. */ }
  };
  return (
    <Dialog title={incoming ? "Add to this question" : "Connect"} onClose={onClose}>
      <div className="dialog-body">
        {!picked && !fresh ? (
          <>
            <input className="input" autoFocus placeholder="Find a book, idea, question or note" aria-label="Find a book, idea, question or note" value={q} onChange={(e) => setQ(e.target.value)} />
            <ul className="pick-list">
              {list.map((t) => <li key={`${t.type}${t.id}`}><button type="button" onClick={() => setPicked(t)}><span className="kind">{KIND_LABEL[t.kind]}</span><span className="serif">{t.label}</span></button></li>)}
              {q.trim() && <li><button type="button" onClick={() => setFresh(true)}><span className="kind">New idea</span><span className="serif">{q}</span></button></li>}
            </ul>
          </>
        ) : (
          <form className="stack" style={{ gap: 16 }} onSubmit={(e) => { e.preventDefault(); void save(); }}>
            <p className="words-line">{incoming ? (picked?.label ?? q) : from.label}</p>
            <Field label="How they connect">
              <select className="input" value={relation} onChange={(e) => setRelation(e.target.value as RelationId)} autoFocus>
                {RELATIONS.map((r) => <option key={r.id} value={r.id}>{r.out}</option>)}
              </select>
            </Field>
            <p className="words-line">{incoming ? from.label : (picked?.label ?? q)}</p>
            <Field label="Why?" hint="One sentence now saves you guessing in a year.">
              <textarea className="input" value={why} onChange={(e) => setWhy(e.target.value)} />
            </Field>
            <div className="dialog-foot">
              <button type="button" className="btn" onClick={() => { setPicked(null); setFresh(false); }}>Back</button>
              <button className="btn main">Connect</button>
            </div>
          </form>
        )}
      </div>
    </Dialog>
  );
}

function EditLink({ item, onClose }: { item: LinkedItem; onClose: () => void }) {
  const [why, setWhy] = useState(item.why);
  const [relation, setRelation] = useState(item.relation);
  const act = useAct();
  return (
    <Dialog title="Edit connection" onClose={onClose}>
      <form className="dialog-body" onSubmit={(e) => { e.preventDefault(); void act("PATCH", `/links/${item.link_id}`, { why, relation }, "Saved").then(onClose, () => {}); }}>
        <p className="words-line">{item.label}</p>
        <Field label="How they connect">
          <select className="input" value={relation} onChange={(e) => setRelation(e.target.value as RelationId)}>{RELATIONS.map((r) => <option key={r.id} value={r.id}>{r[item.direction]}</option>)}</select>
        </Field>
        <Field label="Why?"><textarea className="input" value={why} onChange={(e) => setWhy(e.target.value)} /></Field>
        <div className="dialog-foot">
          <button type="button" className="quiet soft left" onClick={() => void act("DELETE", `/links/${item.link_id}`, undefined, "Connection removed").then(onClose, () => {})}>Remove connection</button>
          <button className="btn main">Save changes</button>
        </div>
      </form>
    </Dialog>
  );
}

export function Connections({ links, from, showRelation = true }: { links: LinkedItem[]; from?: Target; showRelation?: boolean }) {
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<LinkedItem | null>(null);
  const books = useBooks() ?? [];
  return (
    <div className="stack">
      <ul className="connections">
        {links.map((l) => {
          const source = l.type !== "book" && l.book_id ? books.find((b) => b.id === l.book_id)?.title : null;
          return (
            <li key={l.link_id}>
              {showRelation && <span className="soft small">{relationText(l.relation, l.direction)}</span>}
              <Link className="serif" to={pathOf(l.type, l.id)}>{l.label}</Link>
              <span className="soft small">{KIND_LABEL[l.kind]}{source && ` from ${source}`}</span>
              {l.why && <p>{l.why}</p>}
              <button className="quiet soft small" onClick={() => setEditing(l)}>Edit<span className="visually-hidden"> connection to {l.label}</span></button>
            </li>
          );
        })}
      </ul>
      {from && <div><button className="btn small" onClick={() => setAdding(true)}>Connect to something</button></div>}
      {adding && from && <ConnectDialog from={from} onClose={() => setAdding(false)} />}
      {editing && <EditLink item={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
