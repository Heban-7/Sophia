import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { NavLink, useParams } from "react-router";
import { relativeDay, toDay } from "../../../shared/dates.ts";
import type { BackupFile, Category, Collection, HomeSection, Prompt, PromptKind, Template, TrashItem } from "../../../shared/types.ts";
import { CLOTHS, Cover, MOTIFS } from "../components/Books.tsx";
import { Choice, Confirm, Dialog, Field, Order } from "../components/ui.tsx";
import { api, cloth, toast, useAct, useApi, useBooks, useBoot, useChange, useSettings } from "../lib.ts";

const TABS: [string, string][] = [["look", "Appearance"], ["home", "Home page"], ["shelves", "Shelves"], ["prompts", "Note questions"], ["data", "Your data"]];

export function Settings() {
  const { tab = "look" } = useParams();
  return (
    <>
      <header className="page-head"><h1>Settings</h1></header>
      <nav className="choice" aria-label="Settings" style={{ marginBottom: 34 }}>{TABS.map(([id, name]) => <NavLink key={id} to={id === "look" ? "/settings" : `/settings/${id}`} end>{name}</NavLink>)}</nav>
      {tab === "look" && <Look />}{tab === "home" && <HomeLayout />}{tab === "shelves" && <Shelves />}{tab === "prompts" && <Prompts />}{tab === "data" && <Data />}
    </>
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

function Look() {
  const s = useSettings();
  const change = useChange();
  const [name, setName] = useState(s.reader_name);
  return (
    <div className="stack settings" style={{ gap: 32 }}>
      <Field label="Your name" hint="Used only to greet you."><input className="input" style={{ maxWidth: 280 }} value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name !== s.reader_name && change({ reader_name: name.trim() })} /></Field>
      <div className="field"><span>Light</span><div><Choice label="Light" value={s.mode} onChange={(mode) => change({ mode })} options={[["auto", "Follow my computer"], ["day", "Always day"], ["night", "Always night"]]} /></div></div>
      <Rooms label="Day room" value={s.day_theme} onChange={(day_theme) => change({ day_theme })} ribbon={s.ribbon} options={[["morning", "Morning"], ["vellum", "Vellum"], ["plain", "Plain"]]} />
      <Rooms label="Night room" value={s.night_theme} onChange={(night_theme) => change({ night_theme })} ribbon={s.ribbon} options={[["lamplight", "Lamplight"], ["bluehour", "Blue hour"], ["ink", "Ink"]]} />
      <fieldset className="field"><legend style={{ marginBottom: 8 }}>Ribbon</legend>
        <div className="ribbons">{(["madder", "indigo", "saffron", "moss", "heather"] as const).map((r) => <button key={r} type="button" data-ribbon={r} aria-pressed={s.ribbon === r} onClick={() => change({ ribbon: r })}><i />{r[0].toUpperCase() + r.slice(1)}</button>)}</div>
      </fieldset>
      <div className="field"><span>Reading and writing face</span><div><Choice label="Reading and writing face" value={s.reading_face} onChange={(reading_face) => change({ reading_face })} options={[["alegreya", "Alegreya"], ["literata", "Literata"], ["atkinson", "Atkinson Hyperlegible"]]} /></div></div>
      <div className="row" style={{ gap: 32, alignItems: "end" }}>
        <Field label={`Text size, ${s.text_size}`}><input type="range" min={15} max={25} value={s.text_size} onChange={(e) => change({ text_size: Number(e.target.value) })} /></Field>
        <div className="field"><span>Line length</span><Choice label="Line length" value={s.line_width} onChange={(line_width) => change({ line_width })} options={[["narrow", "Short"], ["medium", "Medium"], ["wide", "Long"]]} /></div>
      </div>
      <div className="slip"><p className="prose">This is how your notes will look. Reading is a conversation with someone who had longer to think about it than you did, and a note is your side of that conversation.</p></div>
      <div className="row" style={{ gap: 32 }}>
        <div className="field"><span>Week starts on</span><Choice label="Week starts on" value={String(s.week_start) as "0" | "1"} onChange={(v) => change({ week_start: Number(v) as 0 | 1 })} options={[["1", "Monday"], ["0", "Sunday"]]} /></div>
        <div className="field"><span>Clock</span><Choice label="Clock" value={s.clock} onChange={(clock) => change({ clock })} options={[["12", "5:30 PM"], ["24", "17:30"]]} /></div>
      </div>
      <label className="check"><input type="checkbox" checked={s.motion} onChange={(e) => change({ motion: e.target.checked })} /> Gentle movement, such as spines sliding out</label>
    </div>
  );
}

const SECTION: Record<HomeSection, string> = { current: "Current book and next session", shelf: "My shelf", week: "This week", line: "A line to remember", notes: "Recent notes", waiting: "Waiting to be read", questions: "Questions I am following", goals: "Goals", recent: "Recently added books" };

function HomeLayout() {
  const { home } = useSettings();
  const change = useChange();
  return (
    <div className="settings">
      <p className="soft" style={{ marginBottom: 18 }}>Choose what greets you, and in what order.</p>
      <ul className="lines">{home.map((h, i) => (
        <li key={h.id}><label className="check grow"><input type="checkbox" checked={h.on} onChange={(e) => change({ home: home.map((x) => (x.id === h.id ? { ...x, on: e.target.checked } : x)) })} />{SECTION[h.id]}</label><Order index={i} count={home.length} name={SECTION[h.id]} onMove={(by) => change({ home: move(home, i, by) })} /></li>
      ))}</ul>
    </div>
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
        <span className="grow"><span className="serif strong">{c.name}</span><br /><span className="soft small">{c.description}</span></span>
        <span className="soft small">{books.filter((b) => b[table === "categories" ? "category_ids" : "collection_ids"].includes(c.id)).length || "No"} books</span>
        <button className="quiet soft small" onClick={() => setEdit({ table, row: c })}>Edit<span className="visually-hidden"> {c.name}</span></button>
        <Order index={i} count={rows.length} name={c.name} onMove={(by) => void act("POST", `/${table}/order`, { ids: move(rows, i, by).map((r) => r.id) }).catch(() => {})} />
      </li>
    ))}</ul>
  );
  return (
    <div className="settings">
      <div className="section-head"><h2>Categories</h2><button className="btn small" onClick={() => setEdit({ table: "categories" })}>New category</button></div>
      <p className="soft" style={{ marginBottom: 14 }}>Fields of interest. A book can be in several, and takes its cloth colour from the first.</p>
      {list("categories", boot.categories)}
      <div className="section-head" style={{ marginTop: 48 }}><h2>Collections</h2><button className="btn small" onClick={() => setEdit({ table: "collections" })}>New collection</button></div>
      <p className="soft" style={{ marginBottom: 14 }}>Reading projects, or any other set of books that belong together.</p>
      {list("collections", boot.collections)}
      {edit && <ShelfDialog {...edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function ShelfDialog({ table, row, onClose }: { table: "categories" | "collections"; row?: Category | Collection; onClose: () => void }) {
  const cat = row && "color" in row ? row : null;
  const isCat = table === "categories";
  const [name, setName] = useState(row?.name ?? "");
  const [description, setDescription] = useState(row?.description ?? "");
  const [color, setColor] = useState(cat?.color ?? CLOTHS[0][1]);
  const [motif, setMotif] = useState(cat?.motif ?? "arcs");
  const act = useAct();
  const word = isCat ? "category" : "collection";
  return (
    <Dialog title={row ? `Edit ${word}` : `New ${word}`} onClose={onClose}>
      <form className="dialog-body" onSubmit={(e) => { e.preventDefault(); void act(row ? "PATCH" : "POST", `/${table}${row ? `/${row.id}` : ""}`, { name, description, ...(isCat ? { color, motif } : {}) }, "Saved").then(onClose, () => {}); }}>
        <Field label="Name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} required autoFocus /></Field>
        <Field label="What belongs here"><textarea className="input" value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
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
        <div className="dialog-foot">
          {row && <button type="button" className="quiet soft left" onClick={() => void act("DELETE", `/${table}/${row.id}`, undefined, `${row.name} deleted. Its books are still in the library.`).then(onClose, () => {})}>Delete {word}</button>}
          <button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn main" disabled={!name.trim()}>Save</button>
        </div>
      </form>
    </Dialog>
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
      <div className="section-head"><h2>{template.name}</h2><span className="soft">{PURPOSE[template.purpose]}</span></div>
      <ol className="prompt-list">{prompts.map((p, i) => (
        <li key={p.id}>
          <div className="stack" style={{ gap: 8 }}>
            <input className="input serif" aria-label="Question" value={p.label} onChange={(e) => set(i, { label: e.target.value })} />
            <div className="row">
              <input className="input" style={{ flex: "2 1 200px", width: "auto" }} aria-label="Hint" placeholder="Hint, optional" value={p.hint} onChange={(e) => set(i, { hint: e.target.value })} />
              <select className="input" style={{ flex: "1 1 160px", width: "auto" }} aria-label="What happens to the answer" value={p.kind} onChange={(e) => set(i, { kind: e.target.value as PromptKind })}>{KINDS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
              {p.kind !== "text" && <label className="row" style={{ gap: 6 }}><input type="number" className="input" style={{ width: 66 }} min={1} max={10} value={p.count} onChange={(e) => set(i, { count: Math.min(10, Math.max(1, Number(e.target.value) || 1)) })} /> lines</label>}
            </div>
          </div>
          <div className="stack" style={{ gap: 4, justifyItems: "end" }}><Order index={i} count={prompts.length} name={p.label} onMove={(by) => setPrompts(move(prompts, i, by))} /><button className="quiet soft small" onClick={() => setPrompts(prompts.filter((_, j) => j !== i))}>Remove<span className="visually-hidden"> {p.label}</span></button></div>
        </li>
      ))}</ol>
      <div className="row"><button className="btn small" onClick={() => setPrompts([...prompts, { id: `q${Date.now().toString(36)}`, label: "", hint: "", kind: "text", count: 1 }])}>Add a question</button>
        {changed && <><button className="btn small main" disabled={prompts.some((p) => !p.label.trim())} onClick={() => void act("PATCH", `/templates/${template.id}`, { prompts }, "Questions saved").catch(() => {})}>Save changes</button><button className="quiet soft small" onClick={() => setPrompts(template.prompts)}>Undo changes</button></>}</div>
    </section>
  );
}

const size = (n: number) => (n > 1_000_000 ? `${(n / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1000))} KB`);

function Data() {
  const boot = useBoot();
  const backups = useApi<BackupFile[]>("/backups").data ?? [];
  const trash = useApi<TrashItem[]>("/trash").data ?? [];
  const [ask, setAsk] = useState<{ restore: BackupFile } | { file: File } | "empty" | null>(null);
  const [all, setAll] = useState(false);
  const act = useAct();
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!ask && input.current) input.current.value = ""; }, [ask]);
  const load = async (file: File) => {
    try {
      await api("POST", "/import", new Blob([await file.text()], { type: "application/json" }));
      await qc.invalidateQueries();
      toast("Your library was imported");
    } catch (e) { toast((e as Error).message, undefined, true); }
  };
  return (
    <div className="settings">
      <h2>Where it is</h2>
      <p style={{ marginTop: 8 }}>Everything is in one folder on this computer: <code className="path">{boot?.data_dir}</code></p>
      <p className="soft" style={{ marginTop: 6 }}>To protect it from a lost or broken computer, include that folder in your usual backup, or export a copy to another drive from time to time.</p>

      <h2 style={{ marginTop: 44 }}>Take a copy with you</h2>
      <ul className="lines" style={{ marginTop: 10 }}>
        <li><span className="grow"><strong>Everything</strong><br /><span className="soft small">One file with all books, notes, history and settings. Sophia can read it back in.</span></span><a className="btn small" href="/api/export/json" download>Export everything</a></li>
        <li><span className="grow"><strong>Notes as Markdown</strong><br /><span className="soft small">Plain text files, one folder for each book. Opens in any editor.</span></span><a className="btn small" href="/api/export/markdown" download>Export notes</a></li>
        <li><span className="grow"><strong>Reading history</strong><br /><span className="soft small">Every session, for a spreadsheet.</span></span><a className="btn small" href="/api/export/sessions" download>Export sessions</a></li>
        <li><span className="grow"><strong>Bring a library in</strong><br /><span className="soft small">Reads a file made by “Export everything”.</span></span><label className="btn small">Choose a file<input ref={input} type="file" accept=".json,application/json" className="visually-hidden" onChange={(e) => e.target.files?.[0] && setAsk({ file: e.target.files[0] })} /></label></li>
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
