// The colours of last time, on the screen before anything else has loaded. The home page begins in the dusk its scene rises from.
try {
  const world = JSON.parse(localStorage.getItem("sophia-look") || "{}").world || "hall", root = document.documentElement;
  root.dataset.world = world;
  root.dataset.theme = localStorage.getItem("sophia-theme") || "hall-day";
  if (location.pathname === "/" && world !== "plain") root.dataset.dusk = "";
} catch { /* Then it all comes with the page. */ }
