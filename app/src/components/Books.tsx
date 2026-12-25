import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router";
import { STATUS_LABEL, type Book, type Category } from "../../../shared/types.ts";
import { cloth, clothOf, fraction, hash, motifOf, percent, useBoot, useCover, useSettings } from "../lib.ts";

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
  const picture = useCover(book.cover_id);
  if (book.cover_id) return <div className="cover" style={cloth(clothOf(book, list))}>{picture && <img src={picture} alt="" />}</div>;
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

export const spineWidth = (b: Book): number => Math.round(Math.min(74, Math.max(44, 32 + (b.total_pages ?? 220) / 14)));

export function Spine({ book, cats, leans }: { book: Book; cats: Category[]; leans?: boolean }) {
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
      to={`/library/${book.id}`} className={`spine ${leans ? "leans" : ""} ${two ? "two" : ""}`}
      style={{ ...cloth(clothOf(book, cats)), "--w": `${width}px`, "--h": `${height}px`, "--fs": `${size.toFixed(1)}px`, "--read": `${fraction(book) * 100}%` } as CSSProperties}
    >
      <span className="visually-hidden">{describe(book)}</span>
      <span className="layer" aria-hidden="true">{label}</span>
      <span className="layer dyed" aria-hidden="true">{label}</span>
      {book.status === "reading" && <span className="ribbon" />}
    </Link>
  );
}

/** A book as a moon: as large as it is long, and lit as far as you have read. */
export function Phase({ book, cats }: { book: CoverBook & Pick<Book, "current_page" | "total_pages" | "status">; cats?: Category[] }) {
  const k = fraction(book), r = 50 * Math.abs(1 - 2 * k), id = `m${hash(book.title + book.author)}`;
  return (
    <svg className="phase" viewBox="0 0 100 100" style={cloth(clothOf(book, cats))} aria-hidden="true">
      <defs><clipPath id={id}><path d={k >= 1 ? "M0 50a50 50 0 1 0 100 0a50 50 0 1 0 -100 0" : `M50 0A50 50 0 0 1 50 100A${r} 50 0 0 ${k < 0.5 ? 0 : 1} 50 0`} /></clipPath></defs>
      <circle className="dark" cx="50" cy="50" r="49" />
      {k > 0 && <circle className="lit" cx="50" cy="50" r="50" clipPath={`url(#${id})`} />}
      <svg x="0" y="14" width="100" height="80" clipPath="none"><Motif name={motifOf(book, cats)} seed={hash(book.title)} /></svg>
      <circle className="edge" cx="50" cy="50" r="49.2" />
    </svg>
  );
}
export const moonWidth = (b: Book): number => Math.round(Math.min(92, Math.max(56, 44 + (b.total_pages ?? 220) / 10)));

export function Shelf({ books, empty }: { books: Book[]; empty?: ReactNode }) {
  const cats = useBoot()?.categories ?? [], { world } = useSettings();
  if (!books.length) return <div className="shelf bare">{empty}</div>;
  if (world === "sky") {
    return (
      <div className="orbit">{books.map((b) => (
        <Link key={b.id} to={`/library/${b.id}`} className={`moon ${b.status}`} style={{ "--w": `${moonWidth(b)}px` } as CSSProperties}>
          <span className="visually-hidden">{describe(b)}</span>
          <span className="disc"><Phase book={b} cats={cats} /></span><b aria-hidden="true">{b.title.split(/:\s/)[0]}</b>
        </Link>
      ))}</div>
    );
  }
  return <div className="shelf">{books.map((b, i) => <Spine key={b.id} book={b} cats={cats} leans={books.length > 2 && books.length < 12 && i === books.length - 1} />)}</div>;
}

export const LEAN = 20;
/** Fills a shelf as far as the screen is wide and goes on with another below it, so that no book stands out of sight. */
export function Shelves({ books }: { books: Book[] }) {
  const { world } = useSettings(), sky = world === "sky";
  const box = useRef<HTMLDivElement>(null), [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const measure = () => setWidth(Math.floor(box.current!.clientWidth));
    measure();
    const o = new ResizeObserver(measure);
    o.observe(box.current!);
    return () => o.disconnect();
  }, []);
  const across = Math.max(2, Math.floor((width - 4) / 102)), rows: Book[][] = [];
  if (width) {
    let left = 0;
    for (const b of books) {
      const w = sky ? 1 : spineWidth(b) + 3;
      // On a shelf of three or more the last book leans, and needs a little room for that.
      if (!rows.length || left < w + (!sky && rows.at(-1)!.length > 1 ? LEAN : 0)) { rows.push([]); left = sky ? across : width - 28; }
      rows.at(-1)!.push(b); left -= w;
    }
  }
  return <div ref={box} className="shelves" style={{ "--moon": `${Math.min(108, Math.floor((width - 4) / across) - 4)}px` } as CSSProperties}>{rows.map((r) => <Shelf key={r[0].id} books={r} />)}</div>;
}

/** Brings books into view and lets them glow for a moment, so that nobody has to look for what they have just added. */
export function pointOut(ids: string[]): void {
  const find = () => ids.map((id) => document.querySelector<HTMLElement>(`main a[href="/library/${id}"]`)).filter((e) => e !== null);
  let tries = 0;
  const look = () => {
    const found = find();
    if (!found.length) return void (tries++ < 40 && setTimeout(look, 50));
    found[0].scrollIntoView({ block: "center", inline: "center" });
    for (const e of found) { e.classList.add("fresh"); setTimeout(() => e.classList.remove("fresh"), 5000); }
  };
  // After the page has opened at its top, and the form has gone.
  setTimeout(look, 90);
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
