import { useId, useLayoutEffect, useRef, type ReactNode, type TextareaHTMLAttributes } from "react";
import DOMPurify from "dompurify";
import { marked } from "marked";
import { dismiss, useToasts } from "../lib.ts";

export function Dialog({ title, onClose, children, wide, label }: { title?: ReactNode; label?: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  // Everything outside an open dialog is out of reach, so what went wrong is said inside it.
  const problem = useToasts().findLast((t) => t.problem);
  // A layout effect, so the dialog closes while it is still in the page and focus goes back to the button that opened it.
  useLayoutEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref} className={wide ? "wide" : undefined} aria-labelledby={title ? id : undefined} aria-label={title ? undefined : label}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onMouseDown={(e) => { if (e.target === ref.current) onClose(); }}
    >
      {title && (
        <div className="dialog-head">
          <h2 id={id}>{title}</h2>
          <button className="close" type="button" onClick={onClose} aria-label="Close">×</button>
        </div>
      )}
      {children}
      {problem && <p className="problem" role="alert">{problem.text}</p>}
    </dialog>
  );
}

export function Confirm({ title, children, action, onYes, onClose }: { title: string; children: ReactNode; action: string; onYes: () => void; onClose: () => void }) {
  return (
    <Dialog title={title} onClose={onClose}>
      <div className="dialog-body">
        <div className="stack">{children}</div>
        <div className="dialog-foot">
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn main" onClick={() => { onClose(); onYes(); }}>{action}</button>
        </div>
      </div>
    </Dialog>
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
        ref={ref} className="input" style={{ width: 170, minHeight: 34, padding: "3px 10px" }} list={id} placeholder="Add a topic" aria-label="Add a topic" onBlur={add}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(); } }}
      />
      <datalist id={id}>{all.filter((t) => !value.includes(t)).map((t) => <option key={t} value={t} />)}</datalist>
    </div>
  );
}
