import { useEffect, useId, useLayoutEffect, useRef, type PointerEvent, type ReactNode, type TextareaHTMLAttributes } from "react";
import { useLocation, useNavigate } from "react-router";
import DOMPurify from "dompurify";
import { marked } from "marked";
import { dismiss, useToasts } from "../lib.ts";
import { layer } from "../phone.ts";
import { Icon, type IconName } from "./Icon.tsx";
import { useShell } from "./shell.ts";

/** Rises from the bottom, within reach of a thumb. Drag it down, tap outside it or press Back to put it away. */
export function Sheet({ title, onClose, children, tall, label }: { title?: ReactNode; label?: string; onClose: () => void; children: ReactNode; tall?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const from = useRef<{ y: number; at: number } | null>(null);
  const id = useId();
  // Everything outside an open sheet is out of reach, so what went wrong is said inside it.
  const problem = useToasts().findLast((t) => t.problem);
  const away = useRef(() => {
    const d = ref.current;
    if (!d || d.classList.contains("leaving")) return;
    // It leaves from where the finger let go of it.
    d.style.setProperty("--from", d.style.transform.replace("translateY", "") || "0px");
    d.classList.add("leaving");
    // Waits for the movement when there is one. With movement off, it closes at once.
    void Promise.allSettled(d.getAnimations().map((x) => x.finished)).then(() => close.current());
  });
  // A layout effect, so the sheet closes while it is still in the page and focus goes back to the button that opened it.
  useLayoutEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    // Only a sheet that is for typing brings the keyboard up with it.
    (d.querySelector<HTMLElement>("[data-focus]") ?? d).focus();
    const off = layer(() => away.current());
    return () => { off(); d.close(); };
  }, []);

  const move = (e: PointerEvent) => {
    if (!from.current) return;
    ref.current!.style.transform = `translateY(${Math.max(0, e.clientY - from.current.y)}px)`;
  };
  const drop = (e: PointerEvent) => {
    const start = from.current;
    from.current = null;
    if (!start) return;
    const by = e.clientY - start.y;
    if (by > 110 || (by > 30 && by / (e.timeStamp - start.at) > 0.5)) away.current();
    else ref.current!.style.transform = "";
  };
  return (
    <dialog
      ref={ref} tabIndex={-1} className={tall ? "sheet tall" : "sheet"} aria-labelledby={title ? id : undefined} aria-label={title ? undefined : label}
      onCancel={(e) => { e.preventDefault(); away.current(); }}
      onClick={(e) => { if (e.target === ref.current) away.current(); }}
    >
      <div className="sheet-in">
        <div
          className="grip" onPointerDown={(e) => { if ((e.target as Element).closest("button")) return; from.current = { y: e.clientY, at: e.timeStamp }; e.currentTarget.setPointerCapture(e.pointerId); }}
          onPointerMove={move} onPointerUp={drop} onPointerCancel={drop}
        >
          {title && <h2 id={id}>{title}</h2>}
          <button className="tool" type="button" onClick={() => away.current()} aria-label="Close"><Icon name="close" /></button>
        </div>
        {children}
        {problem && <p className="problem" role="alert">{problem.text}</p>}
      </div>
    </dialog>
  );
}

export function Confirm({ title, children, action, onYes, onClose }: { title: string; children: ReactNode; action: string; onYes: () => void; onClose: () => void }) {
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="sheet-body">
        <div className="stack">{children}</div>
        <div className="sheet-foot">
          <button className="btn main" onClick={() => { onClose(); onYes(); }}>{action}</button>
          <button className="btn" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </Sheet>
  );
}

/** The things you can do with something, one to a line. */
/** A list of things to do. `onAway` is for a list that means something else when it is put away without choosing. */
export function Actions({ title, items, onClose, onAway = onClose }: { title: ReactNode; items: ([IconName, string, () => void] | false | null | undefined)[]; onClose: () => void; onAway?: () => void }) {
  return (
    <Sheet title={title} onClose={onAway}>
      <ul className="actions">{items.map((x) => x && <li key={x[1]}><button type="button" onClick={() => { onClose(); x[2](); }}><Icon name={x[0]} />{x[1]}</button></li>)}</ul>
    </Sheet>
  );
}

/** Goes back the way you came, or to `home` when this page was the first one opened. */
export function useBack(home: string): () => void {
  const go = useNavigate();
  return () => void (((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0 ? go(-1) : go(home, { replace: true }));
}

/** The top of one of the four places. */
export function PlaceHead({ title, below, children }: { title: ReactNode; below?: ReactNode; children?: ReactNode }) {
  const { search } = useShell();
  return (
    <header className="place-head">
      <div><h1>{title}</h1>{below && <p>{below}</p>}</div>
      <div className="tools"><button className="tool" onClick={search} aria-label="Search"><Icon name="search" /></button>{children}</div>
    </header>
  );
}
/** The bar over a page that was opened from another one. */
export function PageBar({ home, title, children }: { home: string; title?: ReactNode; children?: ReactNode }) {
  const back = useBack(home);
  return <header className="page-bar"><button className="tool" onClick={back} aria-label="Back"><Icon name="back" /></button><div className="bar-title">{title}</div><div className="tools">{children}</div></header>;
}

/** Pages that belong together, side by side under the same place. */
export function Views({ label, items }: { label: string; items: [to: string, name: string][] }) {
  const { pathname, search } = useLocation();
  const go = useNavigate();
  const row = useRef<HTMLElement>(null);
  useEffect(() => { row.current?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "center" }); }, []);
  return (
    <nav ref={row} className="views" aria-label={label}>
      {items.map(([to, name]) => {
        const here = pathname + search === to;
        return <a key={to} href={to} aria-current={here ? "page" : undefined} onClick={(e) => { e.preventDefault(); if (!here) void go(to, { replace: true }); }}>{name}</a>;
      })}
    </nav>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <em>{hint}</em>}
    </label>
  );
}

export function Choice<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="choice" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>
      ))}
    </div>
  );
}

export function Order({ index, count, name, onMove }: { index: number; count: number; name: string; onMove: (by: number) => void }) {
  return <span className="order"><button type="button" disabled={index === 0} onClick={() => onMove(-1)} aria-label={`Move ${name} up`}>↑</button><button type="button" disabled={index === count - 1} onClick={() => onMove(1)} aria-label={`Move ${name} down`}>↓</button></span>;
}

/** A textarea that is as tall as what is written in it. */
export function Write({ value, onChange, minRows = 1, className = "", ...rest }: { value: string; onChange: (v: string) => void; minRows?: number } & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange">) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const t = ref.current!;
    const fit = () => {
      t.style.height = "auto";
      t.style.height = `${t.scrollHeight + 1}px`;
    };
    fit();
    // Refit when the column changes width, not when the height just set changes.
    let width = t.clientWidth;
    const watch = new ResizeObserver(() => {
      if (t.clientWidth !== width) {
        width = t.clientWidth;
        fit();
      }
    });
    watch.observe(t);
    return () => watch.disconnect();
  }, [value]);
  return <textarea ref={ref} className={`write ${className}`} rows={minRows} value={value} onChange={(e) => onChange(e.target.value)} {...rest} />;
}

export function Prose({ text }: { text: string }) {
  const html = DOMPurify.sanitize(marked.parse(text, { async: false, breaks: true, gfm: true }), { FORBID_TAGS: ["style", "form", "input", "img"], FORBID_ATTR: ["style"] });
  return <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />;
}

export function Rating({ value, onChange, label }: { value: number | null | undefined; onChange: (v: number | null) => void; label: string }) {
  return (
    <span className="rating" role="group" aria-label={`${label}: ${value ? `${value} of 5` : "not rated"}`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" className={value && n <= value ? "on" : ""} aria-label={`${n} of 5`} aria-pressed={value === n} onClick={() => onChange(value === n ? null : n)} />
      ))}
    </span>
  );
}

export function Toasts() {
  const list = useToasts();
  return (
    <div className="toasts" role="status" aria-live="polite">
      {list.map((t) => (
        <div className="toast" key={t.id}>
          <span>{t.text}</span>
          {t.undo && <button onClick={() => { dismiss(t.id); t.undo!(); }}>Undo</button>}
        </div>
      ))}
    </div>
  );
}

export function Topics({ value, onChange, all }: { value: string[]; onChange: (v: string[]) => void; all: string[] }) {
  const id = useId();
  const ref = useRef<HTMLInputElement>(null);
  const add = () => {
    const names = ref.current!.value.split(",").map((s) => s.trim()).filter((s) => s && !value.some((v) => v.toLowerCase() === s.toLowerCase()));
    ref.current!.value = "";
    if (names.length) onChange([...value, ...names]);
  };
  return (
    <div className="row" style={{ gap: 8 }}>
      {value.map((t) => (
        <button key={t} type="button" className="topic" onClick={() => onChange(value.filter((v) => v !== t))} aria-label={`Remove topic ${t}`}>{t} ×</button>
      ))}
      <input
        ref={ref} className="input" style={{ width: 150, flex: "1 1 140px", minHeight: 40, padding: "4px 12px" }} list={id} placeholder="Add a topic" aria-label="Add a topic" enterKeyHint="done" autoCapitalize="none" onBlur={add}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(); } }}
      />
      <datalist id={id}>{all.filter((t) => !value.includes(t)).map((t) => <option key={t} value={t} />)}</datalist>
    </div>
  );
}
