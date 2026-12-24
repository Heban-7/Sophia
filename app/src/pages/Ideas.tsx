import { lazy, Suspense, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { inNotebook } from "../../../shared/journey.ts";
import type { Category, Graph, Idea, IdeaKind } from "../../../shared/types.ts";
import { IdeaSlip, QuickIdea } from "../components/Slips.tsx";
import { NotebookHead } from "./Notebook.tsx";
import { cloth, plural, useApi, useBooks, useBoot } from "../lib.ts";

const MapView = lazy(() => import("./MapView.tsx"));
type View = "questions" | "all" | "map";

/**
 * Two fields are bridged when a connection crosses between them, either directly
 * or through a question that gathers ideas from both.
 */
export function bridges(graph: Graph, cats: Category[]): { a: Category; b: Category; count: number }[] {
  const byKey = new Map(graph.nodes.map((n) => [n.key, n]));
  const near = new Map<string, Set<string>>();
  const count = new Map<string, number>();
  const cross = (x: string[], y: string[]) => {
    for (const i of x) for (const j of y) if (i !== j) { const k = [i, j].sort().join("|"); count.set(k, (count.get(k) ?? 0) + 1); }
  };
  for (const e of graph.edges) {
    if (e.relation === "from") continue;
    const [s, t] = [byKey.get(e.source)!, byKey.get(e.target)!];
    cross(s.category_ids, t.category_ids);
    for (const [hub, other] of [[s, t], [t, s]]) if (!hub.category_ids.length) for (const c of other.category_ids) near.set(hub.key, (near.get(hub.key) ?? new Set()).add(c));
  }
  for (const set of near.values()) { const l = [...set]; l.forEach((x, i) => cross([x], l.slice(i + 1))); }
  const find = (id: string) => cats.find((c) => c.id === id)!;
  return [...count].map(([k, n]) => { const [a, b] = k.split("|"); return { a: find(a), b: find(b), count: n }; }).filter((x) => x.a && x.b).sort((x, y) => y.count - x.count);
}

/** Everything of one field, with what it is connected to outside it. */
function around(graph: Graph, field: string): Graph {
  const mine = new Set(graph.nodes.filter((n) => n.category_ids.includes(field)).map((n) => n.key));
  const edges = graph.edges.filter((e) => mine.has(e.source) || mine.has(e.target)), near = new Set([...mine, ...edges.flatMap((e) => [e.source, e.target])]);
  return { nodes: graph.nodes.filter((n) => near.has(n.key)), edges };
}

/** Questions, ideas and the map: of the whole library, or of one field's notebook. */
export function Ideas({ field: of = "all" }: { field?: string }) {
  const [params] = useSearchParams();
  const view = (params.get("view") as View) ?? "questions";
  const every = useApi<Idea[]>("/ideas").data;
  const whole = useApi<Graph>("/graph").data;
  const boot = useBoot();
  const books = useBooks();
  const [adding, setAdding] = useState<IdeaKind | null>(null);
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<IdeaKind | "any">("any");
  const [field, setField] = useState("");
  const graph = useMemo(() => (whole && of !== "all" ? around(whole, of) : whole), [whole, of]);
  const pairs = useMemo(() => (graph && boot ? bridges(graph, boot.categories).filter(({ a, b }) => of === "all" || a.id === of || b.id === of) : []), [graph, boot, of]);
  const ideas = useMemo(() => (every && books ? every.filter((i) => inNotebook(i, of, books)) : undefined), [every, books, of]);
  if (!ideas || !graph || !boot || !books) return null;

  const questions = ideas.filter((i) => i.kind === "question");
  const inField = (i: Idea) => !field || inNotebook(i, field, books);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = ideas.filter((i) => (kind === "any" || i.kind === kind) && inField(i) && words.every((w) => `${i.text} ${i.detail} ${i.topics.join(" ")}`.toLowerCase().includes(w)));
  const list = (title: string, items: Idea[]) => items.length > 0 && (
    <section className="question-group">
      <h2>{title}</h2>
      <ul>{items.map((i) => (
        <li key={i.id}><Link to={`/ideas/${i.id}`}>{i.text}<span className="soft small">{i.link_count ? plural(i.link_count, "connection") : "Nothing gathered yet"}</span></Link></li>
      ))}</ul>
    </section>
  );

  return (
    <>
      <NotebookHead field={of} />

      {view === "questions" && (
        <div className="questions">
          <div>
            {questions.length ? (
              <>{list("Exploring now", questions.filter((i) => i.status === "exploring"))}{list("Open", questions.filter((i) => i.status === "open"))}{list("Settled for now", questions.filter((i) => i.status === "settled"))}</>
            ) : <div className="empty"><h2>What do you want to find out?</h2><p>A question is a place to gather ideas from different books. Ask one, then add to it as you read.</p></div>}
          </div>
          <button className="btn main" onClick={() => setAdding("question")}>Ask a question</button>
          <aside>
            <h2>Bridges between fields</h2>
            {pairs.length ? (
              <ul className="lines">{pairs.slice(0, 12).map(({ a, b, count }) => <li key={a.id + b.id}><span className="swatch" style={cloth(a.color)} /><span className="swatch" style={cloth(b.color)} /><span className="grow">{a.name} and {b.name}</span><span className="soft small">{count}</span></li>)}</ul>
            ) : <p className="soft">When you connect ideas from two categories, the bridge between those fields appears here.</p>}
          </aside>
        </div>
      )}
      {view === "all" && (
        <>
          <div className="bar">
            <input className="input" type="search" enterKeyHint="search" placeholder="Search ideas" aria-label="Search ideas" value={q} onChange={(e) => setQ(e.target.value)} />
            <select className="input" aria-label="Kind" value={kind} onChange={(e) => setKind(e.target.value as IdeaKind | "any")}><option value="any">Every kind</option><option value="idea">Ideas</option><option value="question">Questions</option><option value="quote">Quotes</option></select>
            {of === "all" && <select className="input" aria-label="Field" value={field} onChange={(e) => setField(e.target.value)}><option value="">Every field</option>{boot.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}
          </div>
          {shown.length ? <div className="slips">{shown.map((i) => <IdeaSlip key={i.id} idea={i} />)}</div> : <p>{ideas.length ? "Nothing matches." : "Nothing kept yet. A thought, a question or a line from a book can go here."}</p>}
          <div className="page-foot"><button className="btn main" onClick={() => setAdding("idea")}>Keep a thought</button></div>
        </>
      )}
      {view === "map" && <Suspense fallback={null}><MapView graph={graph} cats={boot.categories} books={books} /></Suspense>}
      {adding && <QuickIdea kind={adding} field={of === "all" ? null : of} onClose={() => setAdding(null)} />}
    </>
  );
}
