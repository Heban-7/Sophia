import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import "@fontsource-variable/alegreya/wght.css";
import "@fontsource-variable/alegreya/wght-italic.css";
import "@fontsource-variable/jost/wght.css";
import "@fontsource/marcellus/400.css";
import "@fontsource/alegreya-sans/400.css";
import "@fontsource/alegreya-sans/500.css";
import "@fontsource/alegreya-sans/700.css";
import "@fontsource-variable/literata/wght.css";
import "@fontsource/atkinson-hyperlegible/400.css";
import "@fontsource/atkinson-hyperlegible/700.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/shell.css";
import "./styles/objects.css";
import "./styles/pages.css";
import "./styles/worlds.css";
import "./styles/front.css";
import { DEFAULT_SETTINGS, type Settings } from "../../shared/types.ts";
import { App } from "./App.tsx";
import { applyLook } from "./lib.ts";

// Paint in the last-used theme straight away, before the library has loaded.
let look: Settings = DEFAULT_SETTINGS;
try {
  look = { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem("sophia-look") ?? "{}") };
} catch { /* A damaged copy is replaced as soon as the settings load. */ }
applyLook(look, matchMedia("(prefers-color-scheme: dark)").matches);

const client = new QueryClient({ defaultOptions: { queries: { retry: 1, retryDelay: 400 } } });
// The typefaces are part of the app, so they take a moment at most. Waiting for them means the first page is never seen in stand-in letters.
const faces = [look.world === "sky" ? "1em 'Jost Variable'" : look.world === "hall" ? "1em Marcellus" : "1em 'Alegreya Variable'", "400 1em 'Alegreya Sans'", "500 1em 'Alegreya Sans'", "700 1em 'Alegreya Sans'"];
await Promise.race([Promise.allSettled(faces.map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 1000))]);
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={client}>
    <BrowserRouter><App /></BrowserRouter>
  </QueryClientProvider>,
);
