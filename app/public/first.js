// The colours of last time and the home page's picture, on the screen before anything else has loaded. The page itself
// then puts the same picture in the same place.
try {
  const world = JSON.parse(localStorage.getItem("sophia-look") || "{}").world || "hall", root = document.documentElement;
  root.dataset.world = world;
  root.dataset.theme = localStorage.getItem("sophia-theme") || "hall-day";
  if (location.pathname === "/" && world !== "plain") {
    const first = new Image();
    first.id = "first"; first.alt = ""; first.src = `/worlds/home-${world === "sky" ? "sky" : "tower"}.webp`;
    // Shown when all of it is there, and not row by row. Then the phone's own opening picture may go.
    first.style.visibility = "hidden";
    document.body.append(first);
    first.decode().then(() => {
      first.style.visibility = "";
      return window.Capacitor?.nativePromise?.("Walls", "open", {});
    }).catch(() => { /* Then it comes with the page. */ });
  }
} catch { /* Then it all comes with the page. */ }
