// Runs before the page is drawn, so the right colours are there from the first moment.
try {
  const e = document.documentElement,
    get = (k) => localStorage.getItem(k);
  if (get("theme")) e.dataset.theme = get("theme");
  if (get("big")) e.dataset.big = "";
  if (get("motion")) e.dataset.motion = get("motion");
  // People who already use the app go straight to it. The logo in the app brings them back here.
  if (e.dataset.page === "home" && get("used") && !location.search && !location.hash)
    location.replace("app.html");
} catch {}
