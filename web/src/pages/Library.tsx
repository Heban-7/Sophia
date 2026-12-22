import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router";
import { STATUS_LABEL, type Book, type BookStatus, type Settings } from "../../../shared/types.ts";
import { BookTile, pageText, Shelf, shelfName, spineWidth } from "../components/Books.tsx";
import { AddBook } from "../components/BookForms.tsx";
import { Choice, Order } from "../components/ui.tsx";
import { cloth, clothOf, fraction, percent, plural, useBooks, useBoot, useChange, useReorder, useSettings } from "../lib.ts";

const SORTS: Record<Settings["library_sort"], [string, (a: Book, b: Book) => number]> = {
  plan: ["My order", (a, b) => a.position - b.position],
  title: ["Title", (a, b) => a.title.localeCompare(b.title)],
  author: ["Author", (a, b) => shelfName(a.author).localeCompare(shelfName(b.author))],
  added: ["Newest first", (a, b) => b.added_at.localeCompare(a.added_at)],
  progress: ["Progress", (a, b) => fraction(b) - fraction(a)],
  rating: ["Rating", (a, b) => (b.rating ?? 0) - (a.rating ?? 0)],
  pages: ["Length", (a, b) => (b.total_pages ?? 0) - (a.total_pages ?? 0)],
};
const GROUPS: [Settings["library_group"], string][] = [["category", "Category"], ["status", "Status"], ["author", "Author"], ["collection", "Collection"], ["topic", "Topic"], ["none", "No grouping"]];

export function Library() {
  const books = useBooks();
  const boot = useBoot();
  const s = useSettings();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<BookStatus | "">("");
  const [adding, setAdding] = useState<{ category?: string } | null>(null);
  const change = useChange();
  const reorder = useReorder();
  const mine = s.library_sort === "plan";

  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return (books ?? [])
      .filter((b) => !status || b.status === status)
      .filter((b) => {
        const hay = [b.title, b.subtitle, b.author, b.genre, ...b.topics, ...(boot?.categories.filter((c) => b.category_ids.includes(c.id)).map((c) => c.name) ?? [])].join(" ").toLowerCase();
        return words.every((w) => hay.includes(w));
      })
      .sort(SORTS[s.library_sort][1]);
  }, [books, boot, q, status, s.library_sort]);

  const groups = useMemo((): { key: string; name: string; note?: string; color?: string; books: Book[]; category?: string }[] => {
    if (!boot) return [];
    const by = (names: { id: string; name: string; description?: string; color?: string }[], pick: (b: Book) => string[], rest: string) => {
      const out = names.map((n) => ({ key: n.id, name: n.name, note: n.description, color: n.color, books: shown.filter((b) => pick(b).includes(n.id)) }));
      const left = shown.filter((b) => !pick(b).some((id) => names.some((n) => n.id === id)));
      return left.length ? [...out, { key: "rest", name: rest, books: left }] : out;
    };
    const distinct = (list: string[]) => [...new Set(list)].sort((a, b) => a.localeCompare(b)).map((name) => ({ id: name, name }));
    switch (s.library_group) {
      case "category": return by(boot.categories, (b) => b.category_ids, "No category").map((g) => ({ ...g, category: g.key }));
      case "collection": return by(boot.collections, (b) => b.collection_ids, "In no collection");
      case "status": return (["reading", "want", "paused", "finished", "set_aside"] as const).map((k) => ({ key: k, name: STATUS_LABEL[k], books: shown.filter((b) => b.status === k) })).filter((g) => g.books.length);
      case "author": return by(distinct(shown.map((b) => b.author).filter(Boolean)), (b) => [b.author], "Unknown author");
      case "topic": return by(distinct(shown.flatMap((b) => b.topics)), (b) => b.topics, "No topic yet");
      default: return [{ key: "all", name: "", books: shown }];
    }
  }, [boot, shown, s.library_group]);

  if (!books || !boot) return null;
  const full = groups.filter((g) => g.books.length);
  const bare = q || status ? [] : groups.filter((g) => !g.books.length);
  const head = (g: (typeof groups)[number]): ReactNode =>
    g.name && (
      <div className="bay-label">
        {g.color && <span className="swatch" style={cloth(g.color)} />}
        <h2>{g.name}</h2>
        <p>{plural(g.books.length, "book")}</p>
      </div>
    );

  return (
    <>
      <header className="page-head">
        <h1>Library</h1>
        <button className="btn main" onClick={() => setAdding({})}>Add books</button>
      </header>
      <div className="bar">
        <input className="input search" type="search" placeholder="Title, author, topic" aria-label="Search the library" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input" aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value as BookStatus | "")}>
          <option value="">Any status</option>
          {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select className="input" aria-label="Group by" value={s.library_group} onChange={(e) => change({ library_group: e.target.value as Settings["library_group"] })}>
          {GROUPS.map(([k, v]) => <option key={k} value={k}>{k === "none" ? v : `By ${v.toLowerCase()}`}</option>)}
        </select>
        <select className="input" aria-label="Sort by" value={s.library_sort} onChange={(e) => change({ library_sort: e.target.value as Settings["library_sort"] })}>
          {Object.entries(SORTS).map(([k, [v]]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <Choice label="View" value={s.library_view} onChange={(library_view) => change({ library_view })} options={[["shelves", "Shelves"], ["covers", "Covers"], ["list", "List"]]} />
      </div>

      {!books.length && (
        <div className="empty">
          <h2>The shelves are empty</h2>
          <p>Search for a book, add one by hand, or paste a whole reading list at once.</p>
          <button className="btn main" onClick={() => setAdding({})}>Add books</button>
        </div>
      )}
      {books.length > 0 && !shown.length && <p>No book matches. <button className="quiet" onClick={() => { setQ(""); setStatus(""); }}>Show all books</button></p>}

      {s.library_view === "shelves" && (
        <div className="bays">
          {full.map((g) => {
            const width = Math.min(1080, 40 + g.books.reduce((n, b) => n + spineWidth(b) + 3, 0));
            return (
              <section className="bay" key={g.key} aria-label={g.name || "All books"} style={{ "--n": g.books.length, "--basis": `${Math.max(236, width)}px` } as CSSProperties}>
                <Shelf books={g.books} onMove={mine ? reorder : undefined} />
                {head(g)}
              </section>
            );
          })}
        </div>
      )}
      {s.library_view === "covers" && full.map((g) => (
        <section key={g.key} style={{ marginBottom: 44 }} aria-label={g.name || "All books"}>
          <div style={{ marginBottom: 16 }}>{g.name && <div className="row" style={{ gap: 9 }}>{g.color && <span className="swatch" style={cloth(g.color)} />}<h2>{g.name}</h2></div>}</div>
          <div className="covers">{g.books.map((b) => <BookTile key={b.id} book={b} />)}</div>
        </section>
      ))}
      {s.library_view === "list" && shown.length > 0 && (
        <div className="scroll-x">
          <table className="table">
            <thead><tr><th>Title</th><th>Author</th><th>Category</th><th>Status</th><th className="right">Read</th><th className="right">Pages</th><th className="right">Notes</th>{mine && <th>Order</th>}</tr></thead>
            {full.map((g) => (
              <tbody key={g.key}>
                {g.name && <tr className="group"><th colSpan={mine ? 8 : 7} scope="rowgroup">{g.name}</th></tr>}
                {g.books.map((b, i) => (
                  <tr key={b.id}>
                    <td><Link to={`/library/${b.id}`} className="serif strong"><span className="swatch" style={cloth(clothOf(b, boot.categories))} /> {b.title}</Link></td>
                    <td>{b.author}</td>
                    <td>{boot.categories.filter((c) => b.category_ids.includes(c.id)).map((c) => c.name).join(", ")}</td>
                    <td>{STATUS_LABEL[b.status]}</td>
                    <td className="right num" title={pageText(b)}>{percent(b)}%</td>
                    <td className="right num">{b.total_pages}</td>
                    <td className="right num">{b.note_count || ""}</td>
                    {mine && <td><Order index={i} count={g.books.length} name={b.title} onMove={(by) => reorder(b.id, g.books[i + by].id, by > 0)} /></td>}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      )}

      {bare.length > 0 && (s.library_group === "category" || s.library_group === "collection") && (
        <section className="section">
          <h2>{s.library_group === "category" ? "Waiting for a first book" : "Empty collections"}</h2>
          <ul className="waiting">
            {bare.map((g) => (
              <li key={g.key}>
                {g.color && <span className="swatch" style={cloth(g.color)} />}
                <div><strong className="serif">{g.name}</strong><p className="soft small">{g.note}</p></div>
                {g.category && <button className="quiet small" onClick={() => setAdding({ category: g.category })}>Add books<span className="visually-hidden"> to {g.name}</span></button>}
              </li>
            ))}
          </ul>
          <p className="small soft" style={{ marginTop: 18 }}><Link to="/settings/shelves">Rename, reorder or add {s.library_group === "category" ? "categories" : "collections"}</Link></p>
        </section>
      )}
      {adding && <AddBook category={adding.category} onClose={() => setAdding(null)} />}
    </>
  );
}
