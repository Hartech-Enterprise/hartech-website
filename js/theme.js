/* Runs in <head> before paint so the page never flashes the wrong theme.
   Kept as an external file (not inline) so the strict CSP still applies. */
(function () {
  var t;
  try { t = localStorage.getItem("theme"); } catch (e) { /* storage blocked */ }
  if (t !== "light" && t !== "dark") {
    t = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  document.documentElement.setAttribute("data-theme", t);
})();
