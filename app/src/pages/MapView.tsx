import { forceCenter, forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationNodeDatum } from "d3-force";
import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { Link } from "react-router";
import type { Book, Category, Graph, GraphNode } from "../../../shared/types.ts";
import { KIND_LABEL, pathOf, relationText } from "../components/Connect.tsx";
import { clothOf } from "../lib.ts";

type Placed = GraphNode & SimulationNodeDatum & { x: number; y: number };

/** A label in lines of about 24 letters. Past the last line it ends in an ellipsis. */
function wrap(label: string, max: number): string[] {
  const lines: string[] = [""];
  for (const word of label.split(/\s+/)) {
    const line = lines.at(-1)!;
    if (!line || line.length + word.length < 24) lines[lines.length - 1] = line ? `${line} ${word}` : word;
    else if (lines.length < max) lines.push(word);
    else { lines[lines.length - 1] = `${line.replace(/[,.:;]$/, "")}…`; break; }
  }
  return lines;
}
interface Box { x0: number; x1: number; y0: number; y1: number }
const named = (n: GraphNode) => n.type === "book" || n.kind === "question";
/** Room taken by a node's mark, with its label below it when it has one. */
function boxOf(n: Placed, lines: string[] | null): Box {
  const half = lines ? Math.max(20, Math.max(...lines.map((l) => l.length)) * 4.3) : 15;
  return { x0: n.x - half, x1: n.x + half, y0: n.y - 20, y1: n.y + (lines ? 26 + lines.length * 19 : 15) };
}
const overlap = (a: Box, b: Box) => ({ x: Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), y: Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) });

/** Nudges marks and labels off each other, along whichever way is shorter. */
function separate(nodes: Placed[]) {
  const lines = nodes.map((n) => (named(n) ? wrap(n.label, 2) : null));
  for (let round = 0; round < 200; round++) {
    let moved = false;
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
      const [a, b] = [nodes[i], nodes[j]];
      const o = overlap(boxOf(a, lines[i]), boxOf(b, lines[j]));
      if (o.x <= 0 || o.y <= 0) continue;
      moved = true;
      const axis = o.x < o.y ? "x" : "y";
      const push = (o[axis] / 2 + 0.5) * (a[axis] <= b[axis] ? 1 : -1);
      a[axis] -= push; b[axis] += push;
    }
    if (!moved) return;
  }
}

export default function MapView({ graph, cats, books }: { graph: Graph; cats: Category[]; books: Book[] }) {
  const [picked, setPicked] = useState<string | null>(null);
  const [view, setView] = useState({ x: -460, y: -310, w: 920 });
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ x: number; y: number; vx: number; vy: number; moved: boolean } | null>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const [ratio, setRatio] = useState(0.86);

  // Laid out once, off screen, so the map is still when you look at it.
  const nodes = useMemo(() => {
    const placed = graph.nodes.map((n) => ({ ...n })) as Placed[];
    // On a phone held upright there is more room downwards than sideways.
    const tall = window.innerHeight > window.innerWidth;
    forceSimulation(placed)
      .force("link", forceLink<Placed, { source: string; target: string; relation: string }>(graph.edges.map((e) => ({ ...e }))).id((n) => n.key).distance((e) => (e.relation === "from" ? 58 : 96)).strength(0.6))
      .force("charge", forceManyBody().strength(-210).distanceMax(420))
      .force("collide", forceCollide<Placed>((n) => (n.type === "book" ? 46 : 26)))
      .force("x", forceX(0).strength(tall ? 0.16 : 0.05)).force("y", forceY(0).strength(tall ? 0.045 : 0.075)).force("center", forceCenter(0, 0)).stop().tick(320);
    separate(placed);
    return new Map(placed.map((n) => [n.key, n]));
  }, [graph]);

  useEffect(() => {
    if (!nodes.size) return;
    const all = [...nodes.values()];
    const [x0, x1] = [Math.min(...all.map((n) => n.x)) - 80, Math.max(...all.map((n) => n.x)) + 80];
    const [y0, y1] = [Math.min(...all.map((n) => n.y)) - 40, Math.max(...all.map((n) => n.y)) + 84];
    const box = svg.current!.getBoundingClientRect();
    const high = box.height / box.width;
    setRatio(high);
    // All of it, unless that would make the names too small to read. Then its middle, to be moved with a finger.
    const w = Math.min(Math.max(box.width * 0.95, x1 - x0, (y1 - y0) / high), box.width * 1.45);
    setView({ w, x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2 - (w * high) / 2 });
  }, [nodes]);

  // React listens for the wheel passively, which would scroll the page while the map zooms.
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const wheel = (e: globalThis.WheelEvent) => {
      e.preventDefault();
      const box = el.getBoundingClientRect();
      const [cx, cy] = [(e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height];
      setView((v) => {
        const w = Math.min(6000, Math.max(150, v.w * (e.deltaY > 0 ? 1.12 : 0.89)));
        return { w, x: v.x + (v.w - w) * cx, y: v.y + (v.w - w) * (box.height / box.width) * cy };
      });
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);

  const near = useMemo(() => {
    if (!picked) return null;
    const set = new Set([picked]);
    for (const e of graph.edges) { if (e.source === picked) set.add(e.target); if (e.target === picked) set.add(e.source); }
    return set;
  }, [picked, graph]);

  if (!graph.nodes.length) return <div className="empty"><h2>The map is blank for now</h2><p>Every idea and connection you keep appears here. Write a reading note, or connect two books.</p></div>;

  const color = (n: GraphNode) => { const b = books.find((x) => x.id === n.book_id); return b ? clothOf(b, cats) : "var(--soft)"; };
  const scale = () => view.w / svg.current!.getBoundingClientRect().width;
  const zoom = (by: number, cx = 0.5, cy = 0.5) => setView((v) => {
    const box = svg.current!.getBoundingClientRect();
    const w = Math.min(6000, Math.max(150, v.w * by));
    const h = box.height / box.width;
    return { w, x: v.x + (v.w - w) * cx, y: v.y + (v.w - w) * h * cy };
  });
  const down = (e: PointerEvent) => {
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: fingers.current.size > 1 };
  };
  const up = (e: PointerEvent) => {
    fingers.current.delete(e.pointerId);
    if (!fingers.current.size && drag.current && !drag.current.moved && e.type === "pointerup") setPicked(null);
    // One finger left after a pinch starts a new drag from where it is.
    const [left] = fingers.current.values();
    drag.current = left ? { ...left, vx: view.x, vy: view.y, moved: true } : null;
  };
  const move = (e: PointerEvent) => {
    const before = [...fingers.current.values()];
    if (before.length === 2 && fingers.current.has(e.pointerId)) {
      fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const [a, b] = [...fingers.current.values()];
      const box = svg.current!.getBoundingClientRect();
      return zoom(Math.hypot(before[0].x - before[1].x, before[0].y - before[1].y) / Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), ((a.x + b.x) / 2 - box.left) / box.width, ((a.y + b.y) / 2 - box.top) / box.height);
    }
    const d = drag.current;
    if (!d || !e.buttons) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4) return;
    if (!d.moved) svg.current!.setPointerCapture(e.pointerId);
    d.moved = true;
    const k = scale();
    setView((v) => ({ ...v, x: d.vx - (e.clientX - d.x) * k, y: d.vy - (e.clientY - d.y) * k }));
  };
  const node = picked ? nodes.get(picked) : null;
  // Books and questions are always named. What touches the chosen one is named too, where there is room.
  const labels = new Map<string, string[]>();
  const taken: Box[] = [];
  const order = [...nodes.values()].sort((a, b) => Number(b.key === picked) - Number(a.key === picked) || Number(named(b)) - Number(named(a)));
  for (const n of order) {
    if (near ? !near.has(n.key) : !named(n)) continue;
    const lines = wrap(n.label, n.key === picked ? 4 : 2);
    const box = boxOf(n, lines);
    if (n.key !== picked && !named(n) && taken.some((t) => { const o = overlap(t, box); return o.x > 0 && o.y > 0; })) continue;
    labels.set(n.key, lines);
    taken.push(box);
  }
  const edges = picked ? graph.edges.filter((e) => e.source === picked || e.target === picked) : [];

  return (
    <div className="map">
      <div className="map-canvas">
        <svg ref={svg} viewBox={`${view.x} ${view.y} ${view.w} ${view.w * ratio}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-label={`Map of ${graph.nodes.length} books, ideas and questions`} role="group">
          <g>
            {graph.edges.map((e, i) => {
              const [a, b] = [nodes.get(e.source)!, nodes.get(e.target)!];
              const lit = picked && (e.source === picked || e.target === picked);
              return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={`${e.relation === "from" ? "thread" : "tie"} ${lit ? "lit" : near ? "dim" : ""}`} strokeDasharray={e.relation === "challenges" ? "5 5" : undefined} />;
            })}
          </g>
          {[...nodes.values()].map((n) => (
            <g key={n.key} transform={`translate(${n.x} ${n.y})`} className={`node ${n.kind} ${n.key === picked ? "picked" : ""} ${near && !near.has(n.key) ? "dim" : ""}`} role="button" tabIndex={0} aria-pressed={n.key === picked} aria-label={`${KIND_LABEL[n.kind]}: ${n.label}`}
              onPointerUp={(e) => { if (!drag.current?.moved) { e.stopPropagation(); fingers.current.clear(); drag.current = null; setPicked(n.key === picked ? null : n.key); } }}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setPicked(n.key); } }}>
              <circle r="24" fill="transparent" />
              {n.type === "book" ? <rect x="-10" y="-16" width="20" height="32" rx="1.5" fill={color(n)} />
                : n.kind === "question" ? <circle r={10 + Math.min(8, n.degree)} fill="var(--room)" stroke={color(n)} strokeWidth="3.5" />
                : n.kind === "quote" ? <path d="M0 -9L9 0 0 9-9 0z" fill={color(n)} />
                : n.type === "note" ? <rect x="-7" y="-7" width="14" height="14" fill="var(--paper)" stroke={color(n)} strokeWidth="2.5" />
                : <circle r={7 + Math.min(5, n.degree)} fill={color(n)} />}
              {labels.has(n.key) && <text y="36" textAnchor="middle">{labels.get(n.key)!.map((l, i) => <tspan key={i} x="0" dy={i ? 19 : 0}>{l}</tspan>)}</text>}
            </g>
          ))}
        </svg>
        <div className="map-tools"><button className="btn small" onClick={() => zoom(0.8)} aria-label="Zoom in">+</button><button className="btn small" onClick={() => zoom(1.25)} aria-label="Zoom out">−</button></div>
        <p className="map-key small soft"><span><svg width="12" height="16"><rect width="10" height="16" rx="1" fill="var(--soft)" /></svg>Book</span><span><svg width="14" height="14"><circle cx="7" cy="7" r="6" fill="var(--soft)" /></svg>Idea</span><span><svg width="16" height="16"><circle cx="8" cy="8" r="6" fill="none" stroke="var(--soft)" strokeWidth="3" /></svg>Question</span><span><svg width="16" height="16"><path d="M8 1l7 7-7 7-7-7z" fill="var(--soft)" /></svg>Quote</span></p>
      </div>
      <aside className="map-side" aria-live="polite">
        {node ? (
          <>
            <p className="kind">{KIND_LABEL[node.kind]}</p>
            <p className="words-line">{node.label}</p>
            <Link className="btn" to={pathOf(node.type, node.id)}>Open</Link>
            <ul className="connections">
              {edges.map((e, i) => {
                const out = e.source === picked;
                const other = nodes.get(out ? e.target : e.source)!;
                return <li key={i}><span className="soft small">{e.relation === "from" ? (out ? "from" : "gave") : relationText(e.relation, out ? "out" : "in")}</span><button className="as-link serif" onClick={() => setPicked(other.key)}>{other.label}</button>{e.why && <p>{e.why}</p>}</li>;
              })}
            </ul>
          </>
        ) : <p className="soft">Choose anything on the map to see what it touches. Drag to move, pinch to zoom.</p>}
      </aside>
    </div>
  );
}
