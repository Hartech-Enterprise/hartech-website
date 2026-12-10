/* Homepage scroll effects.
   1. The homes in the hero drawing draw themselves on load.
   2. Hero scroll story: a "camera" (the SVG viewBox) travels across one wide scene:
        homes get solar panels and light up -> the power line runs to the office building, which gets panels too
        -> cameras go up and pick up a car -> the camera dives through a window to the computers inside
        -> at the warehouse the boxes are loaded and the truck drives off past the building and the homes.
      The story follows the scroll on every screen size (scroll back up to rewind it):
        Desktop: the whole hero stays in place while the story plays.
        Phones/tablets (980px and narrower): the headline scrolls away first, then the scene stays pinned
        (3D: full screen with the legend at the bottom; drawing: the figure card under the header) while the story plays.
      Each element's part is set in the markup: data-fx (what it does) and data-at (when, as scroll progress 0-1).
      When the browser has WebGL, the same story plays as a 3D background instead (js/hero3d.js, loaded on demand);
      this file still works out the progress and lights up the legend / headline for each part.
   3. Solution tiles' background icons drift at a different speed (parallax).
   Reveal variants for the other sections live in css/styles.css ("Scroll effects").
   Everything is skipped when the visitor prefers reduced motion (the drawing then shows the building). */
(function () {
  "use strict";
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  var header = document.getElementById("header");
  var ease = "cubic-bezier(.2, .7, .2, 1)";
  var hero = document.querySelector(".hero");
  var svg = hero && hero.querySelector(".fig__stage svg");
  var each = function (list, fn) { Array.prototype.forEach.call(list, fn); };
  // 3D background (js/hero3d.js) when the browser has WebGL; otherwise the SVG drawing tells the story.
  var sceneHost = hero && hero.querySelector(".hero__scene");
  var use3d = !!sceneHost && (function () {
    try { var c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch (e) { return false; }
  })();
  var scene3d = null;

  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function easeIO(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function easeBack(t) { var c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }

  /* ---------- 1. The homes draw themselves ---------- */
  if (svg) {
    var parts = Array.prototype.filter.call(svg.querySelectorAll(".sc-draw path, .sc-draw rect, .sc-draw polygon"), function (el) {
      return typeof el.getTotalLength === "function";
    });
    svg.classList.add("is-drawing");
    parts.forEach(function (el) {
      var len = el.getTotalLength();
      el.style.strokeDasharray = len;
      el.style.strokeDashoffset = len;
    });
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        svg.classList.add("is-drawn");
        parts.forEach(function (el, i) {
          el.style.transition = "stroke-dashoffset 1.6s " + ease + " " + (200 + i * 40) + "ms";
          el.style.strokeDashoffset = "0";
        });
        setTimeout(function () {
          parts.forEach(function (el) { el.style.strokeDasharray = el.style.strokeDashoffset = el.style.transition = ""; });
          svg.classList.remove("is-drawing", "is-drawn");
        }, 2000 + parts.length * 40);
      });
    });
  }

  /* ---------- 2. Hero scroll story ---------- */
  var track = hero && hero.querySelector(".hero__track");
  var inner = track && track.querySelector(".hero__inner");
  var sun = svg && svg.querySelector("#scSun");
  var lines = hero ? hero.querySelectorAll(".hero__line") : [];
  var legend = hero ? hero.querySelectorAll(".fig__legend li") : [];
  var desktop = window.matchMedia("(min-width: 981px)");
  var RATIO = 460 / 520;   // the drawing's frame keeps this shape
  var GROUND = 450;        // bottom edge of the view whenever we look at street level

  // Camera stops: progress, centre x, width, and centre y (omitted = sit on the street).
  function cam(p, cx, w, cy, lin) { return { p: p, cx: cx, w: w, cy: cy, lin: !!lin }; }
  var keys = [
    cam(0, 245, 480), cam(.17, 360, 480),                 // the five homes (drifting right as they light up)
    cam(.27, 940, 440), cam(.40, 940, 440),               // follow the power line to the building
    cam(.44, 1010, 400), cam(.555, 1010, 400),            // building + car park: security
    cam(.61, 914, 46, 286),                               // dive through a third-floor window
    cam(.65, 914, 210, 286), cam(.72, 914, 210, 286),     // inside: the office
    cam(.75, 914, 46, 286),                               // back out through the window
    cam(.775, 1000, 420),                                 // the building again
    cam(.81, 1588, 440), cam(.875, 1588, 440),            // the warehouse
    cam(.965, 310, 600, null, true), cam(1, 310, 600)     // follow the truck back past the homes
  ];
  // Which legend item / headline line lights up in each part.
  function stageOf(p) {
    if (p < .03 || p > .985) return null;
    if (p < .40) return { line: 0, legend: 2 };  // Energy
    if (p < .56) return { line: 1, legend: 1 };  // Security
    if (p < .75) return { line: 2, legend: 0 };  // Enterprise IT
    return { line: 2, legend: 3 };               // Distribution
  }

  function camAt(p) {
    var i = 1;
    while (i < keys.length - 1 && p > keys[i].p) i++;
    var a = keys[i - 1], b = keys[i];
    var t = b.p > a.p ? clamp((p - a.p) / (b.p - a.p), 0, 1) : 1;
    if (!b.lin) t = easeIO(t);
    var w = a.w * Math.pow(b.w / a.w, t);   // zoom at an even pace
    var h = w * RATIO;
    var street = a.cy == null && b.cy == null;
    var cy = street ? GROUND - h / 2
      : lerp(a.cy == null ? GROUND - a.w * RATIO / 2 : a.cy, b.cy == null ? GROUND - b.w * RATIO / 2 : b.cy, t);
    return { x: lerp(a.cx, b.cx, t) - w / 2, y: cy - h / 2, w: w, h: h };
  }

  var fx = svg ? Array.prototype.map.call(svg.querySelectorAll("[data-fx]"), function (el) {
    var at = el.getAttribute("data-at").split(" ").map(Number);
    var out = (el.getAttribute("data-out") || "").split(" ").filter(Boolean).map(Number);
    return {
      el: el, type: el.getAttribute("data-fx"), a: at[0], b: at[1], out: out,
      from: +(el.getAttribute("data-from") || 0), to: +(el.getAttribute("data-to") || 0), lin: el.hasAttribute("data-lin")
    };
  }) : [];

  function applyFx(p) {
    fx.forEach(function (f) {
      var raw = clamp((p - f.a) / (f.b - f.a), 0, 1);
      var t = f.lin ? raw : easeIO(raw);
      var o = f.out.length ? 1 - clamp((p - f.out[0]) / (f.out[1] - f.out[0]), 0, 1) : 1;
      var s = f.el.style;
      switch (f.type) {
        case "fade": s.opacity = (t * o).toFixed(3); break;
        case "draw": s.strokeDasharray = "1 1"; s.strokeDashoffset = (1 - t).toFixed(4); s.opacity = t > 0 ? o : 0; break;
        case "drop": s.transform = "translateY(" + (-(1 - t) * 36).toFixed(2) + "px)"; s.opacity = (Math.min(1, raw * 2.5) * o).toFixed(3); break;
        case "pop": s.transform = "scale(" + (raw > 0 ? easeBack(raw) : 0).toFixed(3) + ")"; s.opacity = (Math.min(1, raw * 3) * o).toFixed(3); break;
        case "move": s.transform = "translateX(" + lerp(f.from, f.to, t).toFixed(2) + "px)"; s.opacity = o; break;
        case "rollup": s.transform = "scaleY(" + (1 - t).toFixed(3) + ")"; break;
      }
    });
  }

  var stageKey = "";
  function setStage(st) {
    var key = st ? st.line + "-" + st.legend : "";
    if (key === stageKey) return;
    stageKey = key;
    hero.classList.toggle("is-zoomed", !!st);
    each(lines, function (l, k) { l.classList.toggle("is-active", !!st && k === st.line); });
    each(legend, function (l, k) { l.classList.toggle("is-active", !!st && k === st.legend); });
  }

  var lastP = 0;
  function render(p) {
    lastP = p;
    hero.classList.toggle("is-playing", p > .03);   // phones: the pinned scene and legend show once the story starts
    if (use3d) {
      if (scene3d) scene3d.setProgress(p);
      setStage(stageOf(p));
      return;
    }
    var v = camAt(p);
    svg.setAttribute("viewBox", [v.x, v.y, v.w, v.h].map(function (n) { return n.toFixed(2); }).join(" "));
    // The sun stays in the top-right corner at the same size, wherever the camera goes.
    if (sun) sun.setAttribute("transform", "translate(" + (v.x + v.w * .86).toFixed(2) + " " + (v.y + v.h * .14).toFixed(2) + ") scale(" + (v.w / 520).toFixed(4) + ")");
    applyFx(p);
    setStage(stageOf(p));
  }

  // The story follows the scroll, eased so wheel steps and touch flicks glide.
  // mode: "desk" (whole hero pinned) or "mob" (headline scrolls away, then the scene is pinned); "" = off.
  var copy = hero && hero.querySelector(".hero__copy");
  var figEl = hero && hero.querySelector(".fig");
  var tourOn = false, mode = "", shown = 0, target = 0, gliding = false;
  function glide() {
    var d = target - shown;
    shown = Math.abs(d) < .0004 ? target : shown + d * .12;
    render(shown);
    if (shown !== target) requestAnimationFrame(glide); else gliding = false;
  }
  function progressDesk() {
    var travel = track.offsetHeight - inner.offsetHeight;
    if (travel <= 0) return null;
    var top = parseFloat(getComputedStyle(inner).top) || (header ? header.offsetHeight : 72);
    return (top - track.getBoundingClientRect().top) / travel;
  }
  function progressMob() {
    var vh = window.innerHeight, tb = track.getBoundingClientRect().bottom;
    if (use3d) {
      // Starts once the headline is mostly off screen (its bottom 30% down the screen),
      // ends when the pinned scene lets go (bottom of the hero reaches the bottom of the screen).
      var cb = copy.getBoundingClientRect().bottom;
      var span = tb - cb - .7 * vh;
      return span > 0 ? (.3 * vh - cb) / span : null;
    }
    // Drawing: the figure card is pinned under the header while the spacer after it scrolls by.
    var room = parseFloat(getComputedStyle(track, "::after").height) || 0;
    if (room <= 0) return null;
    var stick = parseFloat(getComputedStyle(figEl).top) || 0;
    return (stick + figEl.offsetHeight + room - tb) / room;
  }
  function updateTour() {
    if (!tourOn) return;
    var p = mode === "desk" ? progressDesk() : progressMob();
    if (p == null) return;
    target = clamp(p, 0, 1);
    if (!gliding && target !== shown) { gliding = true; requestAnimationFrame(glide); }
  }
  function setTour(m) {
    if (!svg || !inner || !copy || !figEl || m === mode) return;
    mode = m;
    tourOn = !!m;
    hero.classList.toggle("hero--tour", m === "desk");
    hero.classList.toggle("hero--mtour", m === "mob");
    shown = target = 0;
    render(0);
  }

  if (use3d) {
    hero.classList.add("hero--3d");
    import(new URL("js/hero3d.js", document.baseURI).href).then(function (m) {
      scene3d = m.createHeroScene(sceneHost);
      scene3d.setProgress(lastP);
    }).catch(function () {   // 3D failed to start: fall back to the SVG drawing
      use3d = false;
      hero.classList.remove("hero--3d");
      sceneHost.textContent = "";
      render(lastP);
    });
  }

  /* ---------- 3. Parallax on the solution tiles' background icons ---------- */
  var drifters = Array.prototype.slice.call(document.querySelectorAll(".tile__bg"));
  function updateParallax() {
    var vh = window.innerHeight;
    drifters.forEach(function (el) {
      var r = el.parentNode.getBoundingClientRect();
      if (r.bottom < -100 || r.top > vh + 100) return;
      el.style.translate = "0 " + ((r.top + r.height / 2 - vh / 2) * -0.12).toFixed(1) + "px";
    });
  }

  var queued = false;
  function frame() { queued = false; updateTour(); updateParallax(); }
  function queue() { if (!queued) { queued = true; requestAnimationFrame(frame); } }

  if (svg) render(0);
  function pickMode() { return desktop.matches ? "desk" : "mob"; }
  setTour(pickMode());
  if (desktop.addEventListener) desktop.addEventListener("change", function () { setTour(pickMode()); queue(); });
  window.addEventListener("scroll", queue, { passive: true });
  window.addEventListener("resize", queue);
  frame();
})();
