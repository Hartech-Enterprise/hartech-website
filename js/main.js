(function () {
  "use strict";

  var root = document.documentElement;
  var header = document.getElementById("header");
  var nav = document.getElementById("nav");
  var burger = document.getElementById("burger");
  var megas = Array.prototype.slice.call(document.querySelectorAll(".has-mega"));
  var searchBtn = document.getElementById("searchBtn");
  var searchPanel = document.getElementById("searchPanel");
  var toTop = document.getElementById("toTop");
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- Theme ---------- */
  var themeToggle = document.getElementById("themeToggle");
  var themeColor = document.getElementById("themeColor");

  function applyTheme(t, persist) {
    root.setAttribute("data-theme", t);
    themeColor.setAttribute("content", t === "dark" ? "#060b14" : "#f3f6fa");
    themeToggle.setAttribute("aria-label", t === "dark" ? "Switch to light mode" : "Switch to dark mode");
    if (persist) {
      try { localStorage.setItem("theme", t); } catch (e) { /* storage blocked */ }
    }
  }
  applyTheme(root.getAttribute("data-theme") === "dark" ? "dark" : "light", false);
  themeToggle.addEventListener("click", function () {
    applyTheme(root.getAttribute("data-theme") === "dark" ? "light" : "dark", true);
  });
  // Follow the OS setting until the visitor picks a theme themselves.
  var mq = window.matchMedia("(prefers-color-scheme: dark)");
  if (mq.addEventListener) mq.addEventListener("change", function (e) {
    var saved = null;
    try { saved = localStorage.getItem("theme"); } catch (err) { /* ignore */ }
    if (!saved) applyTheme(e.matches ? "dark" : "light", false);
  });

  /* ---------- Sticky header + back to top ---------- */
  function onScroll() {
    var y = window.scrollY;
    header.classList.toggle("is-scrolled", y > 10);
    toTop.classList.toggle("is-visible", y > 700);
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
  toTop.addEventListener("click", function () { window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" }); });

  /* ---------- Mobile menu ---------- */
  function setMenu(open) {
    if (open) nav.style.top = header.getBoundingClientRect().bottom + "px";
    nav.classList.toggle("is-open", open);
    burger.setAttribute("aria-expanded", String(open));
    burger.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    document.body.style.overflow = open ? "hidden" : "";
  }
  burger.addEventListener("click", function () { setMenu(!nav.classList.contains("is-open")); });

  /* ---------- Mega menus (Solutions, Products) ---------- */
  function setMega(m, open) {
    m.classList.toggle("is-open", open);
    m.querySelector(".nav__toggle").setAttribute("aria-expanded", String(open));
  }
  function closeMegas(except) { megas.forEach(function (m) { if (m !== except) setMega(m, false); }); }
  megas.forEach(function (m) {
    m.querySelector(".nav__toggle").addEventListener("click", function () {
      // Laptops (the dropdown opens on hover): clicking "Shop Now" itself goes to the shop section
      // on the home page, or to the shop page from anywhere else. Phones/tablets: it opens the list.
      // Same for "Solutions" (its section on the home page).
      var sec = this.getAttribute("data-nav");
      if ((sec === "shop" || sec === "solutions") && window.matchMedia("(min-width: 981px) and (hover: hover)").matches) {
        closeMegas();
        if (!document.getElementById(sec)) { location.href = sec === "shop" ? "shop.html" : "index.html#solutions"; return; }
        // A real in-page link, so the smooth scroll, the nav highlight and the section reveal all behave as for the other links
        var go = document.createElement("a");
        go.href = "#" + sec; go.hidden = true;
        nav.appendChild(go); go.click(); nav.removeChild(go);
        return;
      }
      var open = !m.classList.contains("is-open");
      closeMegas(m);
      setMega(m, open);
    });
  });
  document.addEventListener("click", function (e) {
    megas.forEach(function (m) { if (!m.contains(e.target) && m.classList.contains("is-open")) setMega(m, false); });
  });
  nav.addEventListener("click", function (e) {
    if (e.target.closest("a")) { setMenu(false); closeMegas(); nav.classList.add("is-quiet"); }
  });
  // Hover menus come back once the pointer has left the nav (css: .nav.is-quiet).
  nav.addEventListener("mouseleave", function () { nav.classList.remove("is-quiet"); });

  /* ---------- Home page: highlight the nav item for the section on screen (like Home at the top) ---------- */
  var homeLink = nav.querySelector('[data-nav="home"].active');
  if (homeLink) {
    var spy = ["solutions", "shop", "about", "industries", "contact"].map(function (id) {
      return { sec: document.getElementById(id), item: nav.querySelector('[data-nav="' + id + '"]') };
    }).filter(function (s) { return s.sec && s.item; });
    var spyItems = [homeLink].concat(spy.map(function (s) { return s.item; }));
    var current = homeLink;
    var setCurrent = function (item) {
      if (item === current) return;
      current = item;
      spyItems.forEach(function (el) { el.classList.toggle("active", el === item); });
    };
    var updateSpy = function () {
      var line = header.offsetHeight + window.innerHeight * 0.3, item = homeLink;
      spy.forEach(function (s) { if (s.sec.getBoundingClientRect().top <= line) item = s.item; });
      // At the very bottom the last section may never reach the line: count it as on screen.
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4 && spy.length) item = spy[spy.length - 1].item;
      setCurrent(item);
    };

    // After a click on a link to a section, the highlight waits until the smooth scroll has arrived,
    // instead of lighting up straight away (or flickering through the sections on the way).
    var jumping = null, settle = 0;
    var arrive = function () {
      clearTimeout(settle);
      if (jumping) jumping.classList.remove("is-pending");
      jumping = null;
      updateSpy();
    };
    document.addEventListener("click", function (e) {
      var a = e.target.closest('a[href*="#"]');
      if (!a) return;
      var id = a.getAttribute("href").split("#")[1];
      if (!spy.some(function (s) { return s.sec.id === id; })) return;
      if (jumping) jumping.classList.remove("is-pending");
      jumping = a.closest("#nav") && spyItems.indexOf(a) !== -1 ? a : null;
      if (jumping) jumping.classList.add("is-pending");   // css: no hover highlight until it becomes the current one
      if (!jumping) jumping = document.createElement("a");   // still hold the highlight while the page scrolls
      clearTimeout(settle);
      settle = setTimeout(arrive, 400);   // in case the page is already there and doesn't scroll
    });
    window.addEventListener("scroll", function () {
      if (!jumping) { updateSpy(); return; }   /* five measurements: cheap enough per scroll event */
      clearTimeout(settle);
      settle = setTimeout(arrive, 140);   // the scroll has stopped: we've arrived
    }, { passive: true });
    window.addEventListener("resize", updateSpy);
    updateSpy();
  }

  /* ---------- Search (submits to the shop) ---------- */
  function setSearch(open) {
    searchPanel.hidden = !open;
    searchBtn.setAttribute("aria-expanded", String(open));
    if (open) searchPanel.querySelector("input").focus();
  }
  searchBtn.addEventListener("click", function () { setSearch(searchPanel.hidden); });

  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    setMenu(false); closeMegas(); setSearch(false);
  });

  /* ---------- Cursor spotlight on solution tiles ---------- */
  if (!reduceMotion) {
    document.querySelectorAll(".tile").forEach(function (tile) {
      tile.addEventListener("pointermove", function (e) {
        var r = tile.getBoundingClientRect();
        tile.style.setProperty("--mx", (e.clientX - r.left) + "px");
        tile.style.setProperty("--my", (e.clientY - r.top) + "px");
      });
    });
  }

  /* ---------- Reveal on scroll + count-up ---------- */
  var revealEls = document.querySelectorAll(".reveal");
  function countUp(el) {
    var target = parseInt(el.getAttribute("data-count"), 10);
    if (reduceMotion) { el.textContent = target.toLocaleString(); return; }
    var start = performance.now();
    (function step(now) {
      // A frame's timestamp can be a little earlier than `start`; clamp so the number never shows negative.
      var p = Math.min(Math.max((now - start) / 1600, 0), 1);
      el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3))).toLocaleString();
      if (p < 1) requestAnimationFrame(step);
    })(start);
  }
  if ("IntersectionObserver" in window && !reduceMotion) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-in");
        entry.target.querySelectorAll("[data-count]").forEach(countUp);
        io.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    revealEls.forEach(function (el, i) {
      el.style.transitionDelay = (i % 4) * 70 + "ms";
      io.observe(el);
    });
    // A click on a link to a section starts its reveal straight away, so the content is already in place
    // when the smooth scroll lands there (rather than fading in after arriving).
    document.addEventListener("click", function (e) {
      var a = e.target.closest('a[href*="#"]');
      var id = a && a.getAttribute("href").split("#")[1];
      var sec = id && document.getElementById(id);
      if (!sec) return;
      Array.prototype.forEach.call(sec.querySelectorAll(".reveal:not(.is-in)"), function (el) {
        el.classList.add("is-in");
        el.querySelectorAll("[data-count]").forEach(countUp);
        io.unobserve(el);
      });
    });
  } else {
    revealEls.forEach(function (el) { el.classList.add("is-in"); });
  }

  /* ---------- Newsletter (front-end only; connect a real endpoint before launch).
     Browser-side checks are for usability only — the server must re-validate. ---------- */
  var form = document.getElementById("newsletterForm");
  var msg = document.getElementById("nlMsg");
  if (form) form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (form.elements.company_website.value) { form.reset(); return; } // honeypot tripped
    var email = form.elements.email.value.trim();
    var valid = email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    msg.classList.toggle("is-error", !valid);
    msg.textContent = valid ? "Thanks! You've been added to the Hartech newsletter." : "Please enter a valid email address.";
    if (valid) form.reset();
  });

  var year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();
})();
