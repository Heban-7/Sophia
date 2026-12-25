// The colours of last time and the home page's picture, on the screen before anything else has loaded. The page itself
// then puts the same picture in the same place.
try {
  const world = JSON.parse(localStorage.getItem("sophia-look") || "{}").world || "hall", root = document.documentElement;
  root.dataset.world = world;
  root.dataset.theme = localStorage.getItem("sophia-theme") || "hall-day";
  if (location.pathname === "/" && world !== "plain") {
    const first = new Image();
    first.id = "first"; first.alt = ""; first.src = `/worlds/home-${world === "sky" ? "sky" : "tower"}.webp`;
    document.body.append(first);
  }
} catch { /* Then it all comes with the page. */ }
