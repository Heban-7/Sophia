import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Route, Routes, useLocation } from "react-router";
import type { Bootstrap } from "../../shared/types.ts";
import { Palette } from "./components/Palette.tsx";
import { Toasts } from "./components/ui.tsx";
import { applyLook, useApi, useBooks } from "./lib.ts";
import { BookPage } from "./pages/BookPage.tsx";
import { Home } from "./pages/Home.tsx";
import { IdeaPage } from "./pages/IdeaPage.tsx";
import { Ideas } from "./pages/Ideas.tsx";
import { Library } from "./pages/Library.tsx";
import { Notebook } from "./pages/Notebook.tsx";
import { NotePage } from "./pages/NotePage.tsx";
import { Plan } from "./pages/Plan.tsx";
import { Progress } from "./pages/Progress.tsx";
import { ReadingRoom, useElapsed } from "./pages/ReadingRoom.tsx";
import { Settings } from "./pages/Settings.tsx";

const PLACES: [string, string][] = [["/", "Home"], ["/library", "Library"], ["/plan", "Plan"], ["/notebook", "Notebook"], ["/ideas", "Ideas"], ["/progress", "Progress"], ["/settings", "Settings"]];

export function App() {
  const { data: boot, error, refetch } = useApi<Bootstrap>("/bootstrap");
  const { pathname } = useLocation();
  const [finding, setFinding] = useState(false);
  const main = useRef<HTMLElement>(null);
  const first = useRef(true);

  useEffect(() => {
    if (!boot) return;
    const dark = matchMedia("(prefers-color-scheme: dark)");
    const paint = () => applyLook(boot.settings, dark.matches);
    paint();
    localStorage.setItem("sophia-look", JSON.stringify(boot.settings));
    dark.addEventListener("change", paint);
    return () => dark.removeEventListener("change", paint);
  }, [boot]);

  useEffect(() => {
    const place = PLACES.findLast(([p]) => pathname === p || (p !== "/" && pathname.startsWith(p)))?.[1];
    document.title = pathname === "/read" ? "Reading room" : place && place !== "Home" ? `${place} | Sophia` : "Sophia";
    window.scrollTo(0, 0);
    if (first.current) first.current = false;
    else main.current?.focus({ preventScroll: true });
  }, [pathname]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setFinding(true);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  if (!boot) {
    if (!error) return null;
    return (
      <main style={{ margin: "12vh auto" }}>
        <div className="empty">
          <h1>Sophia is not running</h1>
          <p>Your library is safe on this computer. Start Sophia again, then try once more.</p>
          <button className="btn main" onClick={() => void refetch()}>Try again</button>
        </div>
      </main>
    );
  }
  if (pathname === "/read") return <><ReadingRoom /><Toasts /></>;

  return (
    <div className="shell">
      <header className="rail">
        <Link to="/" className="wordmark">Sophia</Link>
        <nav aria-label="Main">{PLACES.map(([to, name]) => <NavLink key={to} to={to} end={to === "/"}>{name}</NavLink>)}</nav>
        <div className="foot">
          {boot.timer && <Running />}
          <button className="find" onClick={() => setFinding(true)}>Search <kbd>Ctrl K</kbd></button>
        </div>
      </header>
      <main ref={main} tabIndex={-1}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/library" element={<Library />} />
          <Route path="/library/:id" element={<BookPage />} />
          <Route path="/plan" element={<Plan />} />
          <Route path="/notebook" element={<Notebook />} />
          <Route path="/notebook/:id" element={<NotePage />} />
          <Route path="/ideas" element={<Ideas />} />
          <Route path="/ideas/:id" element={<IdeaPage />} />
          <Route path="/progress" element={<Progress />} />
          <Route path="/settings/:tab?" element={<Settings />} />
          <Route path="*" element={<div className="empty"><h1>Nothing here</h1><Link className="btn" to="/">Go home</Link></div>} />
        </Routes>
      </main>
      {finding && <Palette onClose={() => setFinding(false)} />}
      <Toasts />
    </div>
  );
}

function Running() {
  const { minutes, paused, timer } = useElapsed();
  const book = (useBooks() ?? []).find((b) => b.id === timer?.book_id);
  return <Link className="running" to="/read"><span className="small">{paused ? "Paused" : "Reading"}{book && ` ${book.title}`}</span><strong>{minutes} min</strong></Link>;
}
