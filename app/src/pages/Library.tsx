import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { STATUS_LABEL, type Book, type BookStatus, type Settings } from "../../../shared/types.ts";
import { BookTile, Cover, LEAN, pointOut, shelfName, Shelves, spineWidth } from "../components/Books.tsx";
import { AddBook, NewCategory } from "../components/BookForms.tsx";
import { Icon } from "../components/Icon.tsx";
import { Choice, Field, Order, Sheet } from "../components/ui.tsx";
import { cloth, fraction, percent, plural, useAct, useBooks, useBoot, useChange, useReorder, useRest, useSettings } from "../lib.ts";
import { ShelfSheet } from "./Settings.tsx";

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
  const [arranging, setArranging] = useState(false), [sorting, setSorting] = useState(false), [making, setMaking] = useState(false);
  const go = useNavigate(), added = (useLocation().state as { added?: string[] } | null)?.added;
  // What has just been added is shown whatever the page was looking for before.
  useEffect(() => {
    if (!added?.length) return;
    setQ(""); setStatus("");
    pointOut(added);
    void go("/library", { replace: true, state: null });
  }, [added, go]);
  const change = useChange(), rest = useRest();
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
    const by = (names: { id: string; name: string; description?: string; color?: string }[], pick: (b: Book) => string[], rest: string, first = false) => {
      const out = names.map((n) => ({ key: n.id, name: n.name, note: n.description, color: n.color, books: shown.filter((b) => pick(b).includes(n.id)) }));
      const left = shown.filter((b) => !pick(b).some((id) => names.some((n) => n.id === id)));
      const loose = { key: "rest", name: rest, books: left };
      return !left.length ? out : first ? [loose, ...out] : [...out, loose];
    };
    const distinct = (list: string[]) => [...new Set(list)].sort((a, b) => a.localeCompare(b)).map((name) => ({ id: name, name }));
    switch (s.library_group) {
      case "category": return by(boot.categories, (b) => b.category_ids, "No category yet", true).map((g) => ({ ...g, category: g.key }));
      case "collection": return by(boot.collections, (b) => b.collection_ids, "In no collection");
      case "status": return (["reading", "want", "paused", "finished", "set_aside"] as const).map((k) => ({ key: k, name: STATUS_LABEL[k], books: shown.filter((b) => b.status === k) })).filter((g) => g.books.length);
      case "author": return by(distinct(shown.map((b) => b.author).filter(Boolean)), (b) => [b.author], "Unknown author");
      case "topic": return by(distinct(shown.flatMap((b) => b.topics)), (b) => b.topics, "No topic yet");
      default: return [{ key: "all", name: "", books: shown }];
    }
  }, [boot, shown, s.library_group]);

  if (!books || !boot) return null;
  const all = groups.filter((g) => g.books.length), full = rest ? all : all.slice(0, 5);
  const bare = q || status || !rest ? [] : groups.filter((g) => !g.books.length);
  const head = (g: (typeof groups)[number]) => g.name && <div className="bay-label">{g.color && <span className="swatch" style={cloth(g.color)} />}<h2>{g.name}</h2><p>{g.books.length}<span className="visually-hidden"> {g.books.length === 1 ? "book" : "books"}</span></p>{g.category === "rest" && <button className="quiet" onClick={() => setSorting(true)}>Choose a category</button>}</div>;
  const used = new Set(books.map((b) => b.status));

  return (
    <>
      <header className="place-head">
        <h1>Library</h1>
        <div className="tools">
          <button className="tool" onClick={() => setArranging(true)} aria-label="Arrange the library"><Icon name="arrange" /></button>
          <button className="tool" onClick={() => setAdding({})} aria-label="Add books"><Icon name="plus" /></button>
        </div>
      </header>
      {books.length > 0 && (
        <>
          <input className="input" type="search" enterKeyHint="search" placeholder="Title, author, topic" aria-label="Search the library" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="chips" role="group" aria-label="Status">
            <button aria-pressed={!status} onClick={() => setStatus("")}>All</button>
            {(["reading", "want", "paused", "finished", "set_aside"] as const).filter((k) => used.has(k) || k === status).map((k) => <button key={k} aria-pressed={status === k} onClick={() => setStatus(status === k ? "" : k)}>{STATUS_LABEL[k]}</button>)}
          </div>
        </>
      )}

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
            const width = s.world === "sky" ? g.books.length * 116 : 30 + (g.books.length > 2 ? LEAN : 0) + g.books.reduce((n, b) => n + spineWidth(b) + 3, 0);
            return (
              <section className="bay" key={g.key} aria-label={g.name || "All books"} style={{ "--n": g.books.length, "--basis": `${Math.max(158, width)}px` } as CSSProperties}>
                <Shelves books={g.books} />
                {head(g)}
              </section>
            );
          })}
        </div>
      )}
      {s.library_view === "covers" && full.map((g) => (
        <section key={g.key} className="group" aria-label={g.name || "All books"}>
          {head(g)}
          <div className="covers">{g.books.map((b) => <BookTile key={b.id} book={b} />)}</div>
        </section>
      ))}
      {s.library_view === "list" && full.map((g) => (
        <section key={g.key} className="group" aria-label={g.name || "All books"}>
          {head(g)}
          <ul className="rows">
            {g.books.map((b, i) => (
              <li key={b.id}>
                <Link to={`/library/${b.id}`}>
                  <span className="row-cover"><Cover book={b} cats={boot.categories} /></span>
                  <span><strong>{b.title}</strong><span className="soft small">{[b.author, b.status === "reading" || b.status === "paused" ? `${percent(b)}% read` : STATUS_LABEL[b.status], b.total_pages && `${b.total_pages} pages`].filter(Boolean).join(", ")}</span></span>
                </Link>
                {mine && g.books.length > 1 && <Order index={i} count={g.books.length} name={b.title} onMove={(by) => reorder(b.id, g.books[i + by].id, by > 0)} />}
              </li>
            ))}
          </ul>
        </section>
      ))}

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
        </section>
      )}
      {(s.library_group === "category" || s.library_group === "collection") && !q && !status && (
        <div className="page-foot"><button className="btn" onClick={() => setMaking(true)}>New {s.library_group}</button><Link className="btn" to="/settings/shelves">Rename or reorder</Link></div>
      )}
      {making && <ShelfSheet table={s.library_group === "collection" ? "collections" : "categories"} onClose={() => setMaking(false)} />}
      {sorting && <Sort onClose={() => setSorting(false)} />}
      {arranging && (
        <Sheet title="Arrange the library" onClose={() => setArranging(false)}>
          <div className="sheet-body">
            <div className="field"><span>Show as</span><Choice label="View" value={s.library_view} onChange={(library_view) => change({ library_view })} options={[["shelves", "Shelves"], ["covers", "Covers"], ["list", "List"]]} /></div>
            <Field label="Group by">
              <select className="input" value={s.library_group} onChange={(e) => change({ library_group: e.target.value as Settings["library_group"] })}>{GROUPS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            </Field>
            <Field label="Sort by" hint={mine ? "Your own order. Show as a list to move books up and down." : undefined}>
              <select className="input" value={s.library_sort} onChange={(e) => change({ library_sort: e.target.value as Settings["library_sort"] })}>{Object.entries(SORTS).map(([k, [v]]) => <option key={k} value={k}>{v}</option>)}</select>
            </Field>
          </div>
        </Sheet>
      )}
      {adding && <AddBook category={adding.category} onClose={() => setAdding(null)} />}
    </>
  );
}

/** Gives the books that have no category one each. They stay on the list while it is open, so that a slip is easily put right. */
function Sort({ onClose }: { onClose: () => void }) {
  const books = useBooks() ?? [], cats = useBoot()?.categories ?? [], act = useAct();
  const [ids] = useState(() => books.filter((b) => !b.category_ids.some((id) => cats.some((c) => c.id === id))).map((b) => b.id));
  const mine = ids.flatMap((id) => books.find((b) => b.id === id) ?? []), left = mine.filter((b) => !b.category_ids.length).length;
  return (
    <Sheet title="Where do they belong?" onClose={onClose}>
      <div className="sheet-body">
        <p className="soft">{left ? `${plural(left, "book")} without a category.` : "Every book has its place."}</p>
        {mine.map((b) => (
          <Field key={b.id} label={b.title}>
            <select className="input" value={b.category_ids[0] ?? ""} onChange={(e) => void act("PATCH", `/books/${b.id}`, { category_ids: e.target.value ? [e.target.value] : [] }).catch(() => {})}>
              <option value="">No category yet</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
        ))}
        <NewCategory onMade={() => {}} />
        <div className="sheet-foot stays"><button className="btn main" onClick={onClose}>Done</button></div>
      </div>
    </Sheet>
  );
}
