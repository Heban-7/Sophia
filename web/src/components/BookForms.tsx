import { useState } from "react";
import { useNavigate } from "react-router";
import { parseBookList } from "../../../shared/booklist.ts";
import { STATUS_LABEL, type Book, type BookStatus, type LookupResult } from "../../../shared/types.ts";
import { api, intOrNull, plural, toast, useAct, useBoot, useBooks } from "../lib.ts";
import { CLOTHS, Cover, MOTIFS } from "./Books.tsx";
import { Choice, Dialog, Field, Rating, Topics } from "./ui.tsx";

type Draft = Pick<Book, "title" | "subtitle" | "author" | "description" | "genre" | "isbn" | "publisher" | "link" | "cover_color" | "cover_motif" | "category_ids" | "collection_ids" | "topics" | "status" | "rating"> & {
  year: string; total_pages: string; started_on: string; finished_on: string;
};
const blank: Draft = {
  title: "", subtitle: "", author: "", description: "", genre: "", isbn: "", publisher: "", link: "", cover_color: null, cover_motif: null, category_ids: [], collection_ids: [],
  topics: [], status: "want", rating: null, year: "", total_pages: "", started_on: "", finished_on: "",
};
const toDraft = (b: Book): Draft => ({ ...b, year: b.year?.toString() ?? "", total_pages: b.total_pages?.toString() ?? "", started_on: b.started_on ?? "", finished_on: b.finished_on ?? "" });

/** Shrinks a picture before storing it, so hundreds of covers stay small. */
export async function shrink(file: Blob): Promise<Blob> {
  const image = await createImageBitmap(file).catch(() => null);
  if (!image) throw new Error("That file is not a picture Sophia can read. Try a JPEG or PNG.");
  const scale = Math.min(1, 640 / image.width);
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(image.width * scale), height: Math.round(image.height * scale) });
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("That picture could not be read."))), "image/jpeg", 0.86));
}

function Ticks({ label, items, value, onChange }: { label: string; items: { id: string; name: string }[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <fieldset className="field">
      <legend style={{ marginBottom: 6 }}>{label}</legend>
      <div className="row" style={{ gap: "6px 18px" }}>
        {items.map((c) => (
          <label className="check" key={c.id}>
            <input type="checkbox" checked={value.includes(c.id)} onChange={(e) => onChange(e.target.checked ? [...value, c.id] : value.filter((i) => i !== c.id))} />
            {c.name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function BookFields({ draft, set, full, isNew }: { draft: Draft; set: (p: Partial<Draft>) => void; full?: boolean; isNew?: boolean }) {
  const boot = useBoot();
  const input = (key: "title" | "subtitle" | "author" | "genre" | "isbn" | "publisher" | "year" | "total_pages" | "link", extra = {}) => (
    <input className="input" value={draft[key]} onChange={(e) => set({ [key]: e.target.value })} {...extra} />
  );
  return (
    <>
      <div className="fields">
        <Field label="Title">{input("title", { required: true })}</Field>
        <Field label="Author">{input("author")}</Field>
      </div>
      <div className="fields">
        <Field label="Pages">{input("total_pages", { inputMode: "numeric" })}</Field>
        {isNew && (
          <Field label="Status">
            <select className="input" value={draft.status} onChange={(e) => set({ status: e.target.value as BookStatus })}>
              {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
        )}
        {!isNew && <Field label="Started on"><input type="date" className="input" value={draft.started_on} onChange={(e) => set({ started_on: e.target.value })} /></Field>}
        {(!isNew || draft.status === "finished") && <Field label="Finished on"><input type="date" className="input" value={draft.finished_on} onChange={(e) => set({ finished_on: e.target.value })} /></Field>}
      </div>
      {boot && <Ticks label="Categories" items={boot.categories} value={draft.category_ids} onChange={(category_ids) => set({ category_ids })} />}
      {boot && boot.collections.length > 0 && <Ticks label="Collections" items={boot.collections} value={draft.collection_ids} onChange={(collection_ids) => set({ collection_ids })} />}
      {full && (
        <>
          <Field label="Subtitle">{input("subtitle")}</Field>
          <Field label="About this book"><textarea className="input" value={draft.description} onChange={(e) => set({ description: e.target.value })} /></Field>
          <div className="field"><span>Topics</span><Topics value={draft.topics} onChange={(topics) => set({ topics })} all={boot?.topics ?? []} /></div>
          <div className="fields">
            <Field label="Genre">{input("genre")}</Field>
            <Field label="Publisher">{input("publisher")}</Field>
            <Field label="Year">{input("year", { inputMode: "numeric" })}</Field>
            <Field label="ISBN">{input("isbn")}</Field>
          </div>
          <Field label="Where to find it" hint="A web link, a file path, or “second shelf”.">{input("link")}</Field>
        </>
      )}
    </>
  );
}

const payload = (d: Draft, isNew: boolean) => ({
  title: d.title, subtitle: d.subtitle, author: d.author, description: d.description, genre: d.genre, isbn: d.isbn, publisher: d.publisher, link: d.link,
  cover_color: d.cover_color, cover_motif: d.cover_motif, category_ids: d.category_ids, collection_ids: d.collection_ids, topics: d.topics, rating: d.rating,
  year: intOrNull(d.year), total_pages: intOrNull(d.total_pages) || null,
  ...(isNew ? { status: d.status, ...(d.finished_on ? { finished_on: d.finished_on } : {}) } : { started_on: d.started_on || null, finished_on: d.finished_on || null }),
});

export function AddBook({ onClose, category }: { onClose: () => void; category?: string }) {
  const [way, setWay] = useState<"find" | "hand" | "list">("find");
  const [draft, setDraft] = useState<Draft>({ ...blank, category_ids: category ? [category] : [] });
  const [coverRef, setCoverRef] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const act = useAct();
  const go = useNavigate();
  const set = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }));

  const save = async () => {
    setBusy(true);
    try {
      const book = await act<Book>("POST", "/books", payload(draft, true));
      if (coverRef) await act("POST", `/books/${book.id}/cover-from-library`, { ref: coverRef }).catch(() => {});
      toast(`Added ${book.title}`);
      onClose();
      void go(`/library/${book.id}`);
    } catch {
      setBusy(false);
    }
  };

  return (
    <Dialog title="Add to the library" onClose={onClose} wide>
      <div className="dialog-body">
        <div><Choice label="How to add" value={way} onChange={setWay} options={[["find", "Search"], ["hand", "By hand"], ["list", "Paste a list"]]} /></div>
        {way === "find" && (
          <Lookup
            onPick={(r) => {
              set({ title: r.title, subtitle: r.subtitle, author: r.author, year: r.year?.toString() ?? "", total_pages: r.pages?.toString() ?? "", isbn: r.isbn, publisher: r.publisher });
              setCoverRef(r.cover_ref);
              setWay("hand");
            }}
          />
        )}
        {way === "hand" && (
          <form className="stack" style={{ gap: 18 }} onSubmit={(e) => { e.preventDefault(); void save(); }}>
            <BookFields draft={draft} set={set} isNew />
            {coverRef && <label className="check"><input type="checkbox" checked onChange={() => setCoverRef(null)} /> Use the cover from Open Library</label>}
            <div className="dialog-foot">
              <button type="button" className="btn" onClick={onClose}>Cancel</button>
              <button className="btn main" disabled={busy || !draft.title.trim()}>{busy ? "Adding…" : "Add book"}</button>
            </div>
          </form>
        )}
        {way === "list" && <PasteList category={category} onClose={onClose} />}
      </div>
    </Dialog>
  );
}

function Lookup({ onPick }: { onPick: (r: LookupResult) => void }) {
  const [q, setQ] = useState("");
  const [state, setState] = useState<{ busy?: boolean; error?: string; list?: LookupResult[] }>({});
  const find = async () => {
    setState({ busy: true });
    try {
      setState({ list: await api<LookupResult[]>("GET", `/lookup?q=${encodeURIComponent(q)}`) });
    } catch (e) {
      setState({ error: (e as Error).message });
    }
  };
  return (
    <div className="stack">
      <form className="row" onSubmit={(e) => { e.preventDefault(); void find(); }}>
        <input className="input" style={{ flex: 1, minWidth: 200, width: "auto" }} placeholder="Title, author or ISBN" aria-label="Title, author or ISBN" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
        <button className="btn main" disabled={state.busy || q.trim().length < 2}>{state.busy ? "Searching…" : "Search"}</button>
      </form>
      {!state.list && !state.error && <p className="soft small">Searches Open Library, a free public catalogue. Only the words you type are sent.</p>}
      {state.error && <p className="problem" role="alert">{state.error}</p>}
      {state.list?.length === 0 && <p>No match. Try fewer words, or add the book by hand.</p>}
      <ul className="results">
        {state.list?.map((r, i) => (
          <li key={i}>
            <button type="button" onClick={() => onPick(r)}>
              {r.cover_ref ? <img src={`https://covers.openlibrary.org/b/id/${r.cover_ref}-S.jpg`} alt="" loading="lazy" /> : <span className="no-cover" />}
              <span><strong className="serif">{r.title}</strong><span className="soft small">{[r.author, r.year, r.pages && `${r.pages} pages`].filter(Boolean).join(", ")}</span></span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PasteList({ category, onClose }: { category?: string; onClose: () => void }) {
  const [text, setText] = useState("");
  const have = new Set((useBooks() ?? []).map((b) => b.title.toLowerCase()));
  const cats = useBoot()?.categories ?? [];
  const act = useAct();
  const parsed = parseBookList(text);
  const fresh = parsed.filter((b) => !have.has(b.title.toLowerCase()));
  const newCats = [...new Set(parsed.map((b) => b.category).filter((c): c is string => Boolean(c)))].filter((c) => !cats.some((k) => k.name.toLowerCase() === c.toLowerCase()));
  return (
    <div className="stack">
      <Field label="One book per line" hint="Start a line with # to name the category for the books below it. New categories are created.">
        <textarea className="input" rows={9} value={text} onChange={(e) => setText(e.target.value)} placeholder={"# Philosophy\nMeditations by Marcus Aurelius\nThe Republic by Plato\n\n# Neuroscience\nBehave by Robert Sapolsky"} autoFocus />
      </Field>
      {parsed.length > 0 && (
        <div className="small">
          <p><strong>{plural(fresh.length, "new book")}</strong>{parsed.length > fresh.length && `, ${parsed.length - fresh.length} already here`}{newCats.length > 0 && `. New categories: ${newCats.join(", ")}`}</p>
          <ul className="soft preview">{fresh.slice(0, 60).map((b, i) => <li key={i}>{b.title}{b.author && ` by ${b.author}`}{b.category && ` in ${b.category}`}</li>)}</ul>
        </div>
      )}
      <div className="dialog-foot">
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn main" disabled={!fresh.length} onClick={async () => {
          const r = await act<{ added: number }>("POST", "/books/list", { list: text, category_id: category ?? null });
          toast(`Added ${plural(r.added, "book")}`);
          onClose();
        }}>Add {fresh.length ? plural(fresh.length, "book") : "books"}</button>
      </div>
    </div>
  );
}

export function EditBook({ book, onClose }: { book: Book; onClose: () => void }) {
  const [draft, setDraft] = useState<Draft>(toDraft(book));
  const [finding, setFinding] = useState(false);
  const act = useAct();
  const cats = useBoot()?.categories;
  const set = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }));
  const upload = async (file?: Blob) => {
    if (!file) return;
    try {
      await act("PUT", `/books/${book.id}/cover`, await shrink(file), "Cover added");
    } catch (e) {
      if (!(e instanceof Error && e.name === "ApiError")) toast((e as Error).message, undefined, true);
    }
  };
  return (
    <Dialog title="Edit book" onClose={onClose} wide>
      <form className="dialog-body" onSubmit={(e) => { e.preventDefault(); void act("PATCH", `/books/${book.id}`, payload(draft, false), "Saved").then(onClose, () => {}); }}>
        <div className="cover-edit">
          <div style={{ width: 118 }}><Cover book={{ ...book, ...draft }} cats={cats} /></div>
          <div className="stack">
            <div className="row">
              <label className="btn small">Add a picture<input type="file" accept="image/*" className="visually-hidden" onChange={(e) => void upload(e.target.files?.[0])} /></label>
              <button type="button" className="btn small" onClick={() => setFinding(!finding)}>Find a cover</button>
              {book.cover_id && <button type="button" className="quiet" onClick={() => void act("PATCH", `/books/${book.id}`, { cover_id: null })}>Remove picture</button>}
            </div>
            {!book.cover_id && (
              <>
                <div className="cloths" role="group" aria-label="Cloth colour">
                  {CLOTHS.map(([name, hex]) => <button key={hex} type="button" style={{ background: hex }} aria-label={name} title={name} aria-pressed={draft.cover_color === hex} onClick={() => set({ cover_color: draft.cover_color === hex ? null : hex })} />)}
                </div>
                <Field label="Drawing">
                  <select className="input" value={draft.cover_motif ?? ""} onChange={(e) => set({ cover_motif: e.target.value || null })}>
                    <option value="">Same as its category</option>
                    {MOTIFS.map((m) => <option key={m} value={m}>{m[0].toUpperCase() + m.slice(1)}</option>)}
                  </select>
                </Field>
              </>
            )}
          </div>
        </div>
        {finding && <CoverFinder query={`${book.title} ${book.author}`} onPick={(ref) => void act("POST", `/books/${book.id}/cover-from-library`, { ref }, "Cover added").then(() => setFinding(false), () => {})} />}
        <BookFields draft={draft} set={set} full />
        <div className="field"><span>My rating</span><Rating label="My rating" value={draft.rating} onChange={(rating) => set({ rating })} /></div>
        <div className="dialog-foot">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn main" disabled={!draft.title.trim()}>Save changes</button>
        </div>
      </form>
    </Dialog>
  );
}

function CoverFinder({ query, onPick }: { query: string; onPick: (ref: number) => void }) {
  const [state, setState] = useState<{ error?: string; list?: LookupResult[]; busy?: boolean }>({});
  const find = async () => {
    setState({ busy: true });
    try {
      setState({ list: (await api<LookupResult[]>("GET", `/lookup?q=${encodeURIComponent(query)}`)).filter((r) => r.cover_ref) });
    } catch (e) {
      setState({ error: (e as Error).message });
    }
  };
  if (!state.list) {
    return (
      <div className="stack small">
        <p className="soft">This sends the title and author to Open Library, a free public catalogue. The picture you choose is saved in your library.</p>
        <div><button type="button" className="btn small" disabled={state.busy} onClick={() => void find()}>{state.busy ? "Looking…" : "Look for covers"}</button></div>
        {state.error && <p className="problem" role="alert">{state.error}</p>}
      </div>
    );
  }
  if (!state.list.length) return <p>No covers found. You can add a picture from your computer instead.</p>;
  return (
    <div className="row">
      {state.list.map((r) => (
        <button key={r.cover_ref} type="button" className="pick-cover" onClick={() => onPick(r.cover_ref!)} aria-label={`Use the cover of ${r.title}, ${r.year ?? "year unknown"}`}>
          <img src={`https://covers.openlibrary.org/b/id/${r.cover_ref}-M.jpg`} alt="" />
        </button>
      ))}
    </div>
  );
}
