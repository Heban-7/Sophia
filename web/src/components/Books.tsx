import { useState, type CSSProperties, type DragEvent, type ReactNode } from "react";
import { Link } from "react-router";
import { STATUS_LABEL, type Book, type Category } from "../../../shared/types.ts";
import { cloth, clothOf, fraction, hash, motifOf, percent, useBoot } from "../lib.ts";

export const MOTIFS = ["arcs", "circles", "flutes", "waves", "stars", "strata", "window", "weave", "grid", "rays"] as const;
export const CLOTHS: [string, string][] = [
  ["Verdigris", "#2F7F78"], ["Indigo", "#2E4A86"], ["Madder", "#A63A3A"], ["Weld", "#C1962B"], ["Walnut", "#6E4A31"], ["Heather", "#7D5A8C"],
  ["Moss", "#5F7539"], ["Rust", "#B5602F"], ["Woad", "#3E6A8F"], ["Slate", "#54606B"], ["Rose", "#B0607A"], ["Pine", "#1F5646"],
];

/** Ten line drawings, varied a little by the title so two books in a field are not twins. */
function Motif({ name, seed }: { name: string; seed: number }) {
  const r = (i: number) => ((seed >>> (i * 3)) % 7) / 7;
  const range = (n: number) => Array.from({ length: n }, (_, i) => i);
  const draw: Record<string, () => ReactNode> = {
    arcs: () => range(8).map((i) => <circle key={i} cx={35 + r(1) * 50} cy="80" r={8 + i * 8.5} />),
    circles: () => range(4).map((i) => <circle key={i} cx={24 + i * 17.5} cy={40 + (i % 2 ? 10 : -4) * (0.6 + r(2))} r={15 + r(i) * 9} />),
    flutes: () => range(9).map((i) => <path key={i} d={`M${14 + i * 9} 80V${22 + Math.abs(i - 4) * (2 + r(1) * 3)}a3 3 0 0 1 6 0V80`} />),
    waves: () => range(7).map((i) => <path key={i} d={`M-10 ${14 + i * 10}q15 ${-9 - r(1) * 8} 30 0t30 0 30 0 30 0`} />),
    stars: () => {
      const p = range(9).map((i) => [10 + ((seed >>> i) % 80), 6 + ((seed >>> (i + 5)) % 66)] as const).sort((a, b) => a[0] - b[0]);
      return <><polyline points={p.map((q) => q.join(",")).join(" ")} strokeWidth="0.6" />{p.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={1.2 + r(i) * 2} fill="currentColor" />)}</>;
    },
    strata: () => range(8).map((i) => <path key={i} strokeWidth={0.8 + r(i) * 3} d={`M0 ${12 + i * 9}l${28 + r(i) * 20} ${r(1) * 5 - 2} 14 ${3 + r(2) * 4} 70 -2`} />),
    window: () => range(5).map((i) => <path key={i} d={`M${22 + i * 5.5} 80V${36 + i * 4}Q${24 + i * 5} ${12 + i * 7} 50 ${4 + i * 8}Q${76 - i * 5} ${12 + i * 7} ${78 - i * 5.5} ${36 + i * 4}V80`} />),
    weave: () => range(40).map((i) => {
      const [x, y] = [6 + (i % 8) * 11.5, 6 + Math.floor(i / 8) * 14];
      return (i + Math.floor(i / 8)) % 2 ? <path key={i} d={`M${x} ${y + 2}h9M${x} ${y + 6}h9`} /> : <path key={i} d={`M${x + 2.5} ${y - 1}v10M${x + 6.5} ${y - 1}v10`} />;
    }),
    grid: () => range(54).map((i) => <circle key={i} cx={10 + (i % 9) * 10} cy={10 + Math.floor(i / 9) * 12} r={(seed >>> (i % 29)) % 4 === 0 ? 3.4 : 1.1} fill="currentColor" stroke="none" />),
    rays: () => range(13).map((i) => {
      const a = (Math.PI * (i + 0.5)) / 13;
      const long = 58 + (i % 2) * 14 + r(i) * 6;
      return <path key={i} d={`M${50 - Math.cos(a) * 15} ${80 - Math.sin(a) * 15}L${50 - Math.cos(a) * long} ${80 - Math.sin(a) * long}`} />;
    }),
  };
  return <svg viewBox="0 0 100 80" preserveAspectRatio="xMidYMax slice" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true">{(draw[name] ?? draw.grid)()}</svg>;
}

/** As large as the longest word and the number of lines allow. */
const titleSize = (title: string): number => {
  const longest = Math.max(...title.split(/\s+/).map((w) => w.length));
  return Math.max(5.5, Math.min(13.5, 78 / (longest * 0.56), title.length > 60 ? 8 : title.length > 34 ? 10 : 13.5));
};

export type CoverBook = Pick<Book, "title" | "author" | "cover_id" | "cover_color" | "cover_motif" | "category_ids">;
export function Cover({ book, cats }: { book: CoverBook; cats?: Category[] }) {
  const boot = useBoot();
  const list = cats ?? boot?.categories;
  if (book.cover_id) return <div className="cover" style={cloth(clothOf(book, list))}><img src={`/api/covers/${book.cover_id}`} alt="" loading="lazy" /></div>;
  return (
    <div className="cover" style={cloth(clothOf(book, list))} aria-hidden="true">
      <Motif name={motifOf(book, list)} seed={hash(book.title)} />
      <div className="face">
        <span className="cover-title" style={{ "--size": titleSize(book.title) } as CSSProperties}>{book.title}</span>
        <span className="cover-author">{book.author}</span>
      </div>
    </div>
  );
}

const describe = (b: Book) => `${b.title}${b.author ? ` by ${b.author}` : ""}, ${STATUS_LABEL[b.status].toLowerCase()}${b.status === "reading" || b.status === "paused" ? `, ${percent(b)}% read` : ""}`;

/** The name a book is shelved under: Aurelius, Le Guin, and Augustine rather than Hippo. */
export function shelfName(author: string): string {
  const words = author.split(/[,;&]| and /)[0].split(/ (?:of|the) /)[0].trim().split(/\s+/).filter((w) => !/^(?:jr|sr|ii|iii|phd|md)\.?$/i.test(w));
  const last = words.at(-1) ?? "";
  const before = words.at(-2) ?? "";
  return words.length > 2 && /^(?:le|la|du|van|von|al)$/i.test(before) ? `${before} ${last}` : last;
}

export const spineWidth = (b: Book): number => Math.round(Math.min(82, Math.max(34, 26 + (b.total_pages ?? 220) / 12)));

export function Spine({ book, cats, leans, mark = "", drag }: { book: Book; cats: Category[]; leans?: boolean; mark?: string; drag?: object }) {
  const h = hash(book.title + book.author);
  const width = spineWidth(book);
  const height = 226 + (h % 6) * 8;
  const title = book.title.split(/:\s/)[0];
  const author = shelfName(book.author);
  // Largest lettering that fits the length of the spine, on two lines when one would be too small.
  const room = height - 50 - Math.min(author.length * 6.4, height * 0.42);
  const one = room / (title.length * 0.49);
  const two = one < 16 && width >= 40;
  const size = Math.max(13, Math.min(two ? Math.min(18, (width - 8) / 2.15) : width > 58 ? 22 : 19, two ? room / (title.length * 0.6 * 0.49) : one));
  const label = <><b>{title}</b><i>{author}</i></>;
  return (
    <Link
      to={`/library/${book.id}`} {...drag} className={`spine ${leans ? "leans" : ""} ${two ? "two" : ""} ${mark}`} title={describe(book)}
      style={{ ...cloth(clothOf(book, cats)), "--w": `${width}px`, "--h": `${height}px`, "--fs": `${size.toFixed(1)}px`, "--read": `${fraction(book) * 100}%` } as CSSProperties}
    >
      <span className="visually-hidden">{describe(book)}</span>
      <span className="layer" aria-hidden="true">{label}</span>
      <span className="layer dyed" aria-hidden="true">{label}</span>
      {book.status === "reading" && <span className="ribbon" />}
    </Link>
  );
}

/** With `onMove`, spines can be dragged along the shelf. List view has arrows that do the same from the keyboard. */
export function Shelf({ books, empty, onMove }: { books: Book[]; empty?: ReactNode; onMove?: (id: string, target: string, after: boolean) => void }) {
  const cats = useBoot()?.categories ?? [];
  const [held, setHeld] = useState<string | null>(null);
  const [over, setOver] = useState<{ id: string; after: boolean } | null>(null);
  const clear = () => { setHeld(null); setOver(null); };
  const dragging = (id: string) => onMove && {
    draggable: true,
    onDragStart: (e: DragEvent) => { e.dataTransfer.effectAllowed = "move"; setHeld(id); },
    onDragOver: (e: DragEvent) => {
      if (!held || held === id) return;
      e.preventDefault();
      const box = e.currentTarget.getBoundingClientRect();
      const after = e.clientX > box.left + box.width / 2;
      if (over?.id !== id || over.after !== after) setOver({ id, after });
    },
    onDrop: (e: DragEvent) => { e.preventDefault(); if (held && over) onMove(held, over.id, over.after); clear(); },
    onDragEnd: clear,
  };
  if (!books.length) return <div className="shelf bare">{empty}</div>;
  return (
    <div className="shelf">
      {books.map((b, i) => <Spine key={b.id} book={b} cats={cats} leans={books.length > 2 && books.length < 12 && i === books.length - 1} drag={dragging(b.id)} mark={over?.id === b.id ? (over.after ? "drop-after" : "drop-before") : held === b.id ? "held" : ""} />)}
    </div>
  );
}

export function PageLine({ book, cats }: { book: Book; cats?: Category[] }) {
  const boot = useBoot();
  const p = fraction(book) * 100;
  return (
    <div className="pages" style={cloth(clothOf(book, cats ?? boot?.categories))} role="img" aria-label={`${percent(book)}% read`}>
      <span style={{ width: `${p}%` }} />
      {book.status !== "finished" && <i style={{ left: `${p}%` }} />}
    </div>
  );
}

export const pageText = (b: Book): string =>
  b.status === "finished" ? `Finished${b.total_pages ? `, ${b.total_pages} pages` : ""}` : !b.current_page ? `Not started${b.total_pages ? `, ${b.total_pages} pages` : ""}` : `Page ${b.current_page}${b.total_pages ? ` of ${b.total_pages}` : ""}`;

export function BookTile({ book }: { book: Book }) {
  return (
    <Link className="book-tile" to={`/library/${book.id}`}>
      <Cover book={book} />
      <div>
        <strong>{book.title}</strong>
        <span className="soft small">{book.author}</span>
        {book.status !== "want" && <div className="soft small">{book.status === "reading" ? `${percent(book)}% read` : STATUS_LABEL[book.status]}</div>}
      </div>
    </Link>
  );
}
