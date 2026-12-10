/* Homepage scroll effects. Animation only: no content is added or changed.
   1. The hero drawing draws itself on load.
   2. Desktop: while scrolling, the hero stays in place and the drawing zooms to each system in turn
      (Energy -> Security -> Enterprise IT -> Distribution), showing that pin's existing label.
   3. Solution tiles' background icons drift at a different speed (parallax).
   Reveal variants for the other sections live in css/styles.css ("Scroll effects").
   Everything is skipped when the visitor prefers reduced motion. */
(function () {
  "use strict";
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  var header = document.getElementById("header");
  var ease = "cubic-bezier(.2, .7, .2, 1)";

  /* ---------- 1. Hero drawing draws itself ---------- */
  var figSvg = document.querySelector(".hero .fig__stage svg");
  if (figSvg) {
    var skip = ".s-power, .s-data, .s-signal, .s-led, .s-cone, .s-amber-fill";
    var parts = Array.prototype.filter.call(figSvg.querySelectorAll("path, rect, polygon, circle"), function (el) {
      return !el.closest(skip) && typeof el.getTotalLength === "function";
    });
    figSvg.classList.add("is-drawing");
    parts.forEach(function (el) {
      var len = el.getTotalLength();
      el.style.strokeDasharray = len;
      el.style.strokeDashoffset = len;
    });
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        figSvg.classList.add("is-drawn");
        parts.forEach(function (el, i) {
          el.style.transition = "stroke-dashoffset 1.6s " + ease + " " + (200 + i * 10) + "ms";
          el.style.strokeDashoffset = "0";
        });
        setTimeout(function () {
          parts.forEach(function (el) { el.style.strokeDasharray = el.style.strokeDashoffset = el.style.transition = ""; });
          figSvg.classList.remove("is-drawing", "is-drawn");
        }, 2000 + parts.length * 10);
      });
    });
  }

  /* ---------- 2. Hero scroll tour (desktop only) ---------- */
  var hero = document.querySelector(".hero");
  var track = hero && hero.querySelector(".hero__track");
  var inner = track && track.querySelector(".hero__inner");
  var zoom = hero && hero.querySelector(".fig__zoom");
  var lines = hero ? Array.prototype.slice.call(hero.querySelectorAll(".hero__line")) : [];
  var legend = hero ? Array.prototype.slice.call(hero.querySelectorAll(".fig__legend li")) : [];
  var desktop = window.matchMedia("(min-width: 981px)");
  var SCALE = 1.9;
  // Stop 0 and the last stop show the whole building. line/legend = index of the matching hero line and legend item.
  var stops = [
    null,
    { pin: ".pin--energy", line: 0, legend: 2 },
    { pin: ".pin--sec", line: 1, legend: 1 },
    { pin: ".pin--it", line: 2, legend: 0 },
    { pin: ".pin--dist", line: 2, legend: 3 },
    null
  ];
  var tourOn = false;
  var current = -1;

  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

  function showStop(i) {
    if (i === current) return;
    current = i;
    var stop = stops[i];
    var pin = stop && zoom.querySelector(stop.pin);
    hero.classList.toggle("is-zoomed", !!stop);
    Array.prototype.forEach.call(zoom.querySelectorAll(".pin"), function (p) { p.classList.toggle("is-active", p === pin); });
    lines.forEach(function (l, k) { l.classList.toggle("is-active", !!stop && k === stop.line); });
    legend.forEach(function (l, k) { l.classList.toggle("is-active", !!stop && k === stop.legend); });
    if (!pin) {
      zoom.style.transform = "";
      zoom.style.setProperty("--pin-s", "1");
      return;
    }
    // Centre the pin, but never pan past the drawing's edges.
    var w = zoom.offsetWidth, h = zoom.offsetHeight;
    var x = pin.offsetLeft / w, y = pin.offsetTop / h;
    var tx = clamp(w * (0.5 - SCALE * x), w * (1 - SCALE), 0);
    var ty = clamp(h * (0.5 - SCALE * y), h * (1 - SCALE), 0);
    zoom.style.transform = "translate(" + tx.toFixed(1) + "px, " + ty.toFixed(1) + "px) scale(" + SCALE + ")";
    zoom.style.setProperty("--pin-s", String(1 / SCALE));
  }

  function setTour(on) {
    if (!inner || !zoom || on === tourOn) return;
    tourOn = on;
    hero.classList.toggle("hero--tour", on);
    if (!on) {
      current = -1;
      hero.classList.remove("is-zoomed");
      zoom.style.transform = "";
      zoom.style.removeProperty("--pin-s");
      Array.prototype.forEach.call(hero.querySelectorAll(".is-active"), function (el) { el.classList.remove("is-active"); });
    }
  }

  function updateTour() {
    if (!tourOn) return;
    var travel = track.offsetHeight - inner.offsetHeight;
    if (travel <= 0) return;
    var top = parseFloat(getComputedStyle(inner).top) || (header ? header.offsetHeight : 72);
    var p = (top - track.getBoundingClientRect().top) / travel;
    showStop(clamp(Math.floor(p * stops.length), 0, stops.length - 1));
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

  setTour(desktop.matches);
  if (desktop.addEventListener) desktop.addEventListener("change", function (e) { setTour(e.matches); queue(); });
  window.addEventListener("scroll", queue, { passive: true });
  window.addEventListener("resize", function () { current = -1; queue(); });
  frame();
})();
