import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router";
import { relativeDay, toDay } from "../../../shared/dates.ts";
import type { BackupFile, Category, Collection, HomeSection, Prompt, PromptKind, Template, TrashItem, World } from "../../../shared/types.ts";
import { CLOTHS, Cover, MOTIFS } from "../components/Books.tsx";
import { Icon, type IconName } from "../components/Icon.tsx";
import { FIGURE_NAMES, figureOf } from "../figures.tsx";
import { Choice, Confirm, Field, Order, PageBar, Sheet } from "../components/ui.tsx";
import { ask as request } from "../core.ts";
import { giveFile, mayRemind, onPhone, tap } from "../phone.ts";
import { api, cloth, plural, toast, useAct, useApi, useBooks, useBoot, useChange, useSettings } from "../lib.ts";

const PARTS: Record<string, { name: string; about: string; icon: IconName; page: () => ReactNode }> = {
  look: { name: "Appearance", about: "The hall, the sky, light and type", icon: "settings", page: () => <Look /> },
  reminders: { name: "Reminders", about: "A word before a planned session", icon: "plan", page: () => <Reminders /> },
  today: { name: "Today page", about: "What greets you, and in what order", icon: "today", page: () => <TodayLayout /> },
  shelves: { name: "Shelves", about: "Categories and collections", icon: "library", page: () => <Shelves /> },
  prompts: { name: "Note questions", about: "What a reading note and a review ask", icon: "notebook", page: () => <Prompts /> },
  data: { name: "Your data", about: "Copies, backups and deleted things", icon: "read", page: () => <Data /> },
};

export function Settings() {
  const { part } = useParams();
  const here = part ? PARTS[part] : undefined;
  if (!here) {
    return (
      <>
        <PageBar home="/today" />
        <h1>Settings</h1>
        <ul className="menu">{Object.entries(PARTS).map(([id, p]) => <li key={id}><Link to={`/settings/${id}`}><Icon name={p.icon} /><span><strong>{p.name}</strong><span className="soft small">{p.about}</span></span><Icon name="next" size={18} /></Link></li>)}
          <li><Link to="/maker"><Icon name="maker" /><span><strong>The Maker</strong><span className="soft small">Who made this, and how to reach me</span></span><Icon name="next" size={18} /></Link></li></ul>
      </>
    );
  }
  return <><PageBar home="/settings" /><h1 className="settings-title">{here.name}</h1>{here.page()}</>;
}

/** Whether the phone speaks up, and how long before. */
function Reminders() {
  const { reminders: r } = useSettings();
  const change = useChange();
  const [refused, setRefused] = useState(false);
  // The switch moves at once, and goes back if the phone says no.
  const [on, setOn] = useState(r.on);
  const turn = async (wish: boolean) => {
    setOn(wish);
    const ok = !wish || !onPhone || await mayRemind(true);
    setRefused(!ok);
    if (ok) change({ reminders: { ...r, on: wish } });
    else setOn(false);
  };
  return (
    <div className="stack settings" style={{ gap: 26 }}>
      <label className="switch"><span><strong>Remind me before a session</strong><span className="soft small">Skipped, moved and paused sessions are taken into account.</span></span><input type="checkbox" role="switch" checked={on} onChange={(e) => void turn(e.target.checked)} /></label>
      {refused && <p className="problem" role="alert">Your phone does not let Sophia send notifications. Turn them on in the phone's settings, under Apps, Sophia, Notifications. Then come back here.</p>}
      {on && (
        <Field label="When">
          <select className="input" value={r.before} onChange={(e) => change({ reminders: { ...r, before: Number(e.target.value) } })}>
            <option value={0}>When it starts</option>{[5, 10, 15, 30, 60].map((n) => <option key={n} value={n}>{n === 60 ? "One hour" : `${n} minutes`} before</option>)}
          </select>
        </Field>
      )}
      {on && !onPhone && <p className="soft">Reminders come from the phone app. This browser cannot send them.</p>}
      <p className="soft">Sophia sets the next thirty days each time you open it. It never reminds you about anything else.</p>
    </div>
  );
}

export const move = <T,>(list: T[], from: number, by: number): T[] => { const next = [...list]; const [x] = next.splice(from, 1); next.splice(from + by, 0, x); return next; };

function Rooms<T extends string>({ label, value, options, onChange, ribbon }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void; ribbon: string }) {
  return (
    <fieldset className="field"><legend style={{ marginBottom: 8 }}>{label}</legend>
      <div className="rooms">{options.map(([id, name]) => (
        <button key={id} type="button" data-theme={id} data-ribbon={ribbon} aria-pressed={value === id} onClick={() => onChange(id)}><span className="serif">Aa</span><i /><b /><span>{name}</span></button>
      ))}</div>
    </fieldset>
  );
}

const WORLDS: [World, string, string][] = [
  ["hall", "The library hall", "Statues in their niches, and a lamp for each book you finish"],
  ["sky", "The night sky", "A planet for each field, which grows full as you learn"],
  ["plain", "Simple", "Only the words, in colours you choose"],
];

function Look() {
  const s = useSettings();
  const change = useChange();
  const [name, setName] = useState(s.reader_name);
  return (
    <div className="stack settings" style={{ gap: 32 }}>
      <Field label="Your name" hint="Used only to greet you."><input className="input" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name !== s.reader_name && change({ reader_name: name.trim() })} /></Field>
      <fieldset className="field"><legend style={{ marginBottom: 8 }}>World</legend>
        <div className="worlds">{WORLDS.map(([id, title, about]) => (
          <button key={id} type="button" className={id} aria-pressed={s.world === id} onClick={() => { tap(); change({ world: id }); }}><span><strong>{title}</strong><span className="small">{about}</span></span></button>
        ))}</div>
      </fieldset>
      {s.world !== "sky" && <div className="field"><span>Light</span><div><Choice label="Light" value={s.mode} onChange={(mode) => change({ mode })} options={[["auto", "Follow my phone"], ["day", "Always day"], ["night", "Always night"]]} /></div></div>}
      {s.world === "plain" && <>
      <Rooms label="Day room" value={s.day_theme} onChange={(day_theme) => change({ day_theme })} ribbon={s.ribbon} options={[["morning", "Morning"], ["vellum", "Vellum"], ["plain", "Plain"]]} />
      <Rooms label="Night room" value={s.night_theme} onChange={(night_theme) => change({ night_theme })} ribbon={s.ribbon} options={[["lamplight", "Lamplight"], ["bluehour", "Blue hour"], ["ink", "Ink"]]} />
      <fieldset className="field"><legend style={{ marginBottom: 8 }}>Ribbon</legend>
        <div className="ribbons">{(["madder", "indigo", "saffron", "moss", "heather"] as const).map((r) => <button key={r} type="button" data-ribbon={r} aria-pressed={s.ribbon === r} onClick={() => change({ ribbon: r })}><i />{r[0].toUpperCase() + r.slice(1)}</button>)}</div>
      </fieldset>
      </>}
      <div className="field"><span>Reading and writing face</span><div><Choice label="Reading and writing face" value={s.reading_face} onChange={(reading_face) => change({ reading_face })} options={[["alegreya", "Alegreya"], ["literata", "Literata"], ["atkinson", "Atkinson Hyperlegible"]]} /></div></div>
      <div className="row" style={{ gap: 26, alignItems: "start" }}>
        <Field label={`Text size, ${s.text_size}`}><input type="range" min={15} max={25} value={s.text_size} onChange={(e) => change({ text_size: Number(e.target.value) })} /></Field>
        <div className="field"><span>Line length</span><Choice label="Line length" value={s.line_width} onChange={(line_width) => change({ line_width })} options={[["narrow", "Short"], ["medium", "Medium"], ["wide", "Long"]]} /></div>
      </div>
      <div className="slip"><p className="prose">This is how your notes will look. Reading is a conversation with someone who had longer to think about it than you did, and a note is your side of that conversation.</p></div>
      <div className="row" style={{ gap: 32 }}>
        <div className="field"><span>Week starts on</span><Choice label="Week starts on" value={String(s.week_start) as "0" | "1"} onChange={(v) => change({ week_start: Number(v) as 0 | 1 })} options={[["1", "Monday"], ["0", "Sunday"]]} /></div>
        <div className="field"><span>Clock</span><Choice label="Clock" value={s.clock} onChange={(clock) => change({ clock })} options={[["12", "5:30 PM"], ["24", "17:30"]]} /></div>
      </div>
      <label className="check"><input type="checkbox" checked={s.motion} onChange={(e) => change({ motion: e.target.checked })} /> Movement: turning, travelling between the worlds, flames and planets</label>
    </div>
  );
}

const SECTION: Record<HomeSection, string> = { journey: "The journey", current: "Current book and next session", shelf: "My shelf", week: "This week", line: "A line to remember", notes: "Recent notes", waiting: "Waiting to be read", questions: "Questions I am following", goals: "Goals", recent: "Recently added books" };

function TodayLayout() {
  const { home } = useSettings();
  const change = useChange();
  return (
    <ul className="lines settings">{home.map((h, i) => (
      <li key={h.id}><label className="check grow"><input type="checkbox" checked={h.on} onChange={(e) => change({ home: home.map((x) => (x.id === h.id ? { ...x, on: e.target.checked } : x)) })} />{SECTION[h.id]}</label><Order index={i} count={home.length} name={SECTION[h.id]} onMove={(by) => change({ home: move(home, i, by) })} /></li>
    ))}</ul>
  );
}

function Shelves() {
  const boot = useBoot();
  const books = useBooks() ?? [];
  const act = useAct();
  const [edit, setEdit] = useState<{ table: "categories" | "collections"; row?: Category | Collection } | null>(null);
  if (!boot) return null;
  const list = (table: "categories" | "collections", rows: (Category | Collection)[]) => (
    <ul className="lines">{rows.map((c, i) => (
      <li key={c.id}>
        {"color" in c && <span className="swatch" style={cloth(c.color)} />}
        <button className="grow as-row" onClick={() => setEdit({ table, row: c })}><span className="visually-hidden">Edit </span><span className="serif strong">{c.name}</span><span className="soft small">{plural(books.filter((b) => b[table === "categories" ? "category_ids" : "collection_ids"].includes(c.id)).length, "book")}</span></button>
        <Order index={i} count={rows.length} name={c.name} onMove={(by) => void act("POST", `/${table}/order`, { ids: move(rows, i, by).map((r) => r.id) }).catch(() => {})} />
      </li>
    ))}</ul>
  );
  return (
    <div className="settings">
      <div className="section-head"><h2>Categories</h2><button className="btn small" onClick={() => setEdit({ table: "categories" })}>New category</button></div>
      <p className="soft" style={{ marginBottom: 14 }}>Your fields, in the order of the journey. A book can be in several, and takes its cloth colour from the first.</p>
      {list("categories", boot.categories)}
      <div className="section-head" style={{ marginTop: 48 }}><h2>Collections</h2><button className="btn small" onClick={() => setEdit({ table: "collections" })}>New collection</button></div>
      <p className="soft" style={{ marginBottom: 14 }}>Reading projects, or any other set of books that belong together.</p>
      {list("collections", boot.collections)}
      {edit && <ShelfSheet {...edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

export function ShelfSheet({ table, row, onClose }: { table: "categories" | "collections"; row?: Category | Collection; onClose: () => void }) {
  const cat = row && "color" in row ? row : null;
  const isCat = table === "categories";
  const [name, setName] = useState(row?.name ?? "");
  const [description, setDescription] = useState(row?.description ?? "");
  const [color, setColor] = useState(cat?.color ?? CLOTHS[0][1]);
  const [motif, setMotif] = useState(cat?.motif ?? "arcs");
  const [question, setQuestion] = useState(cat?.question ?? "");
  const [connection, setConnection] = useState(cat?.connection ?? "");
  const [figure, setFigure] = useState(cat?.figure ?? "");
  const act = useAct();
  const word = isCat ? "category" : "collection";
  return (
    <Sheet title={row ? `Edit ${word}` : `New ${word}`} onClose={onClose}>
      <form className="sheet-body" onSubmit={(e) => { e.preventDefault(); void act(row ? "PATCH" : "POST", `/${table}${row ? `/${row.id}` : ""}`, { name, description, ...(isCat ? { color, motif, question: question.trim(), connection, figure } : {}) }, "Saved").then(onClose, () => {}); }}>
        <Field label="Name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} required /></Field>
        <Field label="What belongs here"><textarea className="input" value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
        {isCat && <Field label="Its question" hint="With a question it becomes a field of the journey."><input className="input" value={question} onChange={(e) => setQuestion(e.target.value)} /></Field>}
        {isCat && question.trim() && <>
          <Field label="Why it comes here"><textarea className="input" value={connection} onChange={(e) => setConnection(e.target.value)} /></Field>
          <Field label="What stands for it"><select className="input" value={figure} onChange={(e) => setFigure(e.target.value)}><option value="">An empty niche, and a new star</option>{FIGURE_NAMES.map((n) => <option key={n} value={n}>{figureOf(n).stone.name}, and {figureOf(n).body.name.replace(/^The /, "the ")}</option>)}</select></Field>
        </>}
        {isCat && (
          <div className="cover-edit">
            <div style={{ width: 96 }}><Cover book={{ title: name || "Title", author: "Author", cover_id: null, cover_color: color, cover_motif: motif, category_ids: [] }} /></div>
            <div className="stack">
              <div className="cloths" role="group" aria-label="Cloth colour">
                {CLOTHS.map(([n, hex]) => <button key={hex} type="button" style={{ background: hex }} aria-label={n} title={n} aria-pressed={color === hex} onClick={() => setColor(hex)} />)}
                <input type="color" value={color} onChange={(e) => setColor(e.target.value)} aria-label="Another colour" title="Another colour" />
              </div>
              <Field label="Drawing on its covers"><select className="input" value={motif} onChange={(e) => setMotif(e.target.value)}>{MOTIFS.map((m) => <option key={m} value={m}>{m[0].toUpperCase() + m.slice(1)}</option>)}</select></Field>
            </div>
          </div>
        )}
        <div className="sheet-foot">
          <button className="btn main" disabled={!name.trim()}>Save</button>
          {row && <button type="button" className="quiet" onClick={() => void act("DELETE", `/${table}/${row.id}`, undefined, `${row.name} deleted. Its books are still in the library.`).then(onClose, () => {})}>Delete {word}</button>}
        </div>
      </form>
    </Sheet>
  );
}

const PURPOSE = { reading: "Used for a new reading note.", review: "Used when you review a finished book.", other: "" };
const KINDS: [PromptKind, string][] = [["text", "Stays in the note"], ["idea", "Becomes an idea"], ["question", "Becomes a question"], ["quote", "Becomes a quote"]];

function Prompts() {
  const boot = useBoot();
  return (
    <div className="settings">
      <p className="soft">Change the questions whenever your way of thinking about books changes. Notes you have already written keep the questions they were answered with.</p>
      {boot?.templates.map((t) => <TemplateEditor key={t.id + JSON.stringify(t.prompts)} template={t} />)}
    </div>
  );
}

function TemplateEditor({ template }: { template: Template }) {
  const [prompts, setPrompts] = useState(template.prompts);
  const act = useAct();
  const set = (i: number, p: Partial<Prompt>) => setPrompts(prompts.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const changed = JSON.stringify(prompts) !== JSON.stringify(template.prompts);
  return (
    <section className="section" aria-label={template.name}>
      <h2>{template.name}</h2><p className="soft">{PURPOSE[template.purpose]}</p>
      <ol className="prompt-list">{prompts.map((p, i) => (
        <li key={p.id}>
          <div className="stack" style={{ gap: 8 }}>
            <input className="input serif" aria-label="Question" value={p.label} onChange={(e) => set(i, { label: e.target.value })} />
            <div className="stack" style={{ gap: 8 }}>
              <input className="input" aria-label="Hint" placeholder="Hint, optional" value={p.hint} onChange={(e) => set(i, { hint: e.target.value })} />
              <select className="input" aria-label="What happens to the answer" value={p.kind} onChange={(e) => set(i, { kind: e.target.value as PromptKind })}>{KINDS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
              {p.kind !== "text" && <label className="row" style={{ gap: 6 }}><input type="number" className="input" style={{ width: 66 }} min={1} max={10} value={p.count} onChange={(e) => set(i, { count: Math.min(10, Math.max(1, Number(e.target.value) || 1)) })} /> lines</label>}
            </div>
          </div>
          <div className="row spread" style={{ gap: 4 }}><Order index={i} count={prompts.length} name={p.label} onMove={(by) => setPrompts(move(prompts, i, by))} /><button className="quiet soft small" onClick={() => setPrompts(prompts.filter((_, j) => j !== i))}>Remove<span className="visually-hidden"> {p.label}</span></button></div>
        </li>
      ))}</ol>
      <div className="row"><button className="btn small" onClick={() => setPrompts([...prompts, { id: `q${Date.now().toString(36)}`, label: "", hint: "", kind: "text", count: 1 }])}>Add a question</button>
        {changed && <><button className="btn small main" disabled={prompts.some((p) => !p.label.trim())} onClick={() => void act("PATCH", `/templates/${template.id}`, { prompts }, "Questions saved").catch(() => {})}>Save changes</button><button className="quiet soft small" onClick={() => setPrompts(template.prompts)}>Undo changes</button></>}</div>
    </section>
  );
}

const size = (n: number) => (n > 1_000_000 ? `${(n / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1000))} KB`);

function Data() {
  const backups = useApi<BackupFile[]>("/backups").data ?? [];
  const trash = useApi<TrashItem[]>("/trash").data ?? [];
  const [ask, setAsk] = useState<{ restore: BackupFile } | { file: File } | "empty" | null>(null);
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const act = useAct();
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!ask && input.current) input.current.value = ""; }, [ask]);
  const give = async (what: "library" | "json" | "markdown" | "sessions") => {
    setBusy(true);
    try {
      const a = await request("GET", `/export/${what}`);
      if (a.status !== 200) throw new Error("That copy could not be made. Try again.");
      await giveFile(a.name, a.type, new Uint8Array(a.body));
    } catch (e) { toast((e as Error).message, undefined, true); }
    setBusy(false);
  };
  const load = async (file: File) => {
    setBusy(true);
    try {
      await api("POST", "/import", new Uint8Array(await file.arrayBuffer()));
      await qc.invalidateQueries();
      toast("Your library was imported");
    } catch (e) { toast((e as Error).message, undefined, true); }
    setBusy(false);
  };
  return (
    <div className="settings">
      <p>Everything is on this phone, with no account and nothing in a cloud. {onPhone ? "A copy is also kept each day in your phone's Documents, in a folder called Sophia." : ""}</p>
      <p className="soft" style={{ marginTop: 8 }}>A lost phone takes its copies with it. Save one somewhere else now and then, such as your own Drive or an email to yourself.</p>
      <div className="stack" style={{ marginTop: 18 }}>
        <button className="btn main big" disabled={busy} onClick={() => void give("library")}>Save a copy</button>
        <p className="soft small">One file with all your books, covers, notes and history. Sophia can read it back in, on this phone or another.</p>
      </div>

      <h2 style={{ marginTop: 44 }}>Bring a library in</h2>
      <p className="soft">Choose a file made by “Save a copy”, or an export from Sophia on a computer.</p>
      <label className="btn wide" style={{ marginTop: 12 }}>Choose a file<input ref={input} type="file" className="visually-hidden" onChange={(e) => e.target.files?.[0] && setAsk({ file: e.target.files[0] })} /></label>

      <h2 style={{ marginTop: 44 }}>For other apps</h2>
      <ul className="lines">
        <li><span className="grow">Notes as Markdown<span className="soft small">Plain text files, one folder for each book.</span></span><button className="btn small" disabled={busy} onClick={() => void give("markdown")}>Export<span className="visually-hidden"> notes</span></button></li>
        <li><span className="grow">Reading history<span className="soft small">Every session, for a spreadsheet.</span></span><button className="btn small" disabled={busy} onClick={() => void give("sessions")}>Export<span className="visually-hidden"> sessions</span></button></li>
        <li><span className="grow">Everything as JSON<span className="soft small">Readable by any program. Sophia reads it too.</span></span><button className="btn small" disabled={busy} onClick={() => void give("json")}>Export<span className="visually-hidden"> everything</span></button></li>
      </ul>

      <div className="section-head" style={{ marginTop: 44 }}><h2>Backups</h2><button className="btn small" onClick={() => void act("POST", "/backups", {}, "Backed up").catch(() => {})}>Back up now</button></div>
      <p className="soft">Made automatically once a day. Two weeks are kept, and one for each month before that.</p>
      <ul className="lines" style={{ marginTop: 8 }}>{(all ? backups : backups.slice(0, 5)).map((b) => {
        const d = new Date(b.made_at);
        return <li key={b.name}><span className="grow">{relativeDay(toDay(d))}, {d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}{b.name.includes("before") && <span className="soft">, before {/before-(\w+)/.exec(b.name)?.[1] === "update" ? "an update" : "a restore or import"}</span>}</span><span className="soft small">{size(b.size)}</span><button className="quiet soft small" onClick={() => setAsk({ restore: b })}>Restore<span className="visually-hidden"> backup from {relativeDay(toDay(d))}</span></button></li>;
      })}</ul>
      {backups.length > 5 && !all && <button className="quiet" onClick={() => setAll(true)}>Show all {backups.length} backups</button>}

      <div className="section-head" style={{ marginTop: 44 }}><h2>Recently deleted</h2>{trash.length > 0 && <button className="quiet soft small" onClick={() => setAsk("empty")}>Delete for good</button>}</div>
      {trash.length ? <ul className="lines">{trash.map((t) => <li key={t.id}><span className="grow serif">{t.label}</span><span className="soft small">{t.type}, {relativeDay(toDay(new Date(t.deleted_at))).toLowerCase()}</span><button className="quiet small" onClick={() => void act("POST", `/trash/${t.id}/restore`, {}, "Restored").catch(() => {})}>Restore<span className="visually-hidden"> {t.label}</span></button></li>)}</ul> : <p className="soft">Nothing. Books, notes and ideas you delete wait here until you remove them for good.</p>}

      {ask && ask !== "empty" && "restore" in ask && <Confirm title="Restore this backup?" action="Restore backup" onClose={() => setAsk(null)} onYes={() => void act("POST", `/backups/${ask.restore.name}/restore`, {}, "Backup restored").catch(() => {})}><p>Your library goes back to how it was then. The library as it is now is backed up first, so you can undo this.</p></Confirm>}
      {ask && ask !== "empty" && "file" in ask && <Confirm title="Replace this library?" action="Import and replace" onClose={() => setAsk(null)} onYes={() => void load(ask.file)}><p>{ask.file.name} replaces everything in Sophia now. The current library is backed up first, so you can undo this.</p></Confirm>}
      {ask === "empty" && <Confirm title="Delete these for good?" action="Delete for good" onClose={() => setAsk(null)} onYes={() => void act("DELETE", "/trash", undefined, "Deleted for good").catch(() => {})}><p>{trash.length === 1 ? "One item" : `${trash.length} items`} will be removed. Only an older backup could bring them back.</p></Confirm>}
    </div>
  );
}
