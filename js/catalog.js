/* Shared catalog helpers: categories, quote cart, product cards.
   Security: every element is built with createElement/textContent (never innerHTML),
   so product text and stored cart data can't inject markup. */
(function () {
  "use strict";

  var CATS = {
    security:    { name: "CCTV & Security",     icon: "i-cctv",     blurb: "IP cameras, XVR recorders, smart cams" },
    networking:  { name: "Networking",          icon: "i-wifi",     blurb: "Wi-Fi routers & mesh systems" },
    computers:   { name: "Laptops & Computers", icon: "i-laptop",   blurb: "Business & creator laptops" },
    storage:     { name: "Storage",             icon: "i-drive",    blurb: "SSDs, hard drives, memory cards" },
    power:       { name: "Power & Energy",      icon: "i-bolt",     blurb: "UPS, power stations, solar" },
    audio:       { name: "Headsets & Audio",    icon: "i-headset",  blurb: "Pro headsets, speakers, earbuds" },
    creator:     { name: "Mics & Cameras",      icon: "i-mic",      blurb: "Microphones, action cameras" },
    peripherals: { name: "Peripherals",         icon: "i-mouse",    blurb: "Mice, keyboards, webcams" }
  };
  var ORDER = ["security", "networking", "computers", "storage", "power", "audio", "creator", "peripherals"];

  var products = Array.isArray(window.HARTECH_PRODUCTS) ? window.HARTECH_PRODUCTS : [];
  var byId = {};
  var bySlug = {};
  products.forEach(function (p) { byId[p.id] = p; bySlug[p.slug] = p; });

  /* ---------- DOM helpers ---------- */
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function icon(id, cls) {
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "i" + (cls ? " " + cls : ""));
    svg.setAttribute("aria-hidden", "true");
    var use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute("href", "#" + id);
    svg.appendChild(use);
    return svg;
  }

  /* ---------- Formatting ---------- */
  var peso;
  try { peso = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 0 }); }
  catch (e) { peso = { format: function (n) { return "PHP " + Math.round(n).toLocaleString(); } }; }
  function price(p) { return typeof p.price === "number" && p.price > 0 ? peso.format(p.price) : null; }

  function productUrl(p) { return "product.html?p=" + encodeURIComponent(p.slug); }
  function imgSrc(p) {
    // Only ever use local, generated image paths.
    return typeof p.img === "string" && /^assets\/products\/\d+\.(jpg|webp)$/.test(p.img) ? p.img : null;
  }
  function media(p, cls) {
    var src = imgSrc(p);
    if (src) {
      var img = el("img", cls);
      img.src = src;
      img.alt = p.name;
      img.loading = "lazy";
      img.decoding = "async";
      return img;
    }
    var ph = el("span", (cls || "") + " noimg");
    ph.appendChild(icon(CATS[p.cat] ? CATS[p.cat].icon : "i-image"));
    ph.appendChild(el("span", "mono", "Photo coming soon"));
    return ph;
  }

  /* ---------- Quote cart (localStorage) ---------- */
  var KEY = "hartech-quote";
  function read() {
    try {
      var raw = JSON.parse(localStorage.getItem(KEY) || "[]");
      if (!Array.isArray(raw)) return [];
      return raw.filter(function (x) {
        // Pages without the catalog (e.g. the homepage) only need the count, so skip the lookup there.
        return x && Number.isInteger(x.id) && (products.length === 0 || byId[x.id]) &&
          Number.isInteger(x.qty) && x.qty > 0 && x.qty <= 999;
      }).slice(0, 200);
    } catch (e) { return []; }
  }
  function write(items) {
    try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (e) { /* storage blocked */ }
    updateBadge();
    document.dispatchEvent(new CustomEvent("quote:change"));
  }
  var cart = {
    items: read,
    count: function () { return read().reduce(function (n, x) { return n + x.qty; }, 0); },
    add: function (id, qty) {
      qty = Math.max(1, Math.min(999, parseInt(qty, 10) || 1));
      var items = read();
      var hit = items.filter(function (x) { return x.id === id; })[0];
      if (hit) hit.qty = Math.min(999, hit.qty + qty); else items.push({ id: id, qty: qty });
      write(items);
    },
    set: function (id, qty) {
      qty = parseInt(qty, 10) || 0;
      var items = read().map(function (x) { return x.id === id ? { id: id, qty: Math.min(999, qty) } : x; })
        .filter(function (x) { return x.qty > 0; });
      write(items);
    },
    remove: function (id) { write(read().filter(function (x) { return x.id !== id; })); },
    clear: function () { write([]); }
  };

  function updateBadge() {
    var n = cart.count();
    document.querySelectorAll("[data-quote-count]").forEach(function (b) {
      b.textContent = n > 99 ? "99+" : String(n);
      b.hidden = n === 0;
    });
  }
  window.addEventListener("storage", function (e) { if (e.key === KEY) updateBadge(); });

  /* ---------- Toast ---------- */
  var toastEl, toastTimer;
  function toast(msg, linkText, href) {
    if (!toastEl) {
      toastEl = el("div", "toast");
      toastEl.setAttribute("role", "status");
      toastEl.setAttribute("aria-live", "polite");
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = "";
    toastEl.appendChild(icon("i-check"));
    toastEl.appendChild(el("span", null, msg));
    if (linkText) {
      var a = el("a", "toast__link", linkText);
      a.href = href;
      toastEl.appendChild(a);
    }
    toastEl.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove("is-on"); }, 3200);
  }

  /* ---------- Add-to-quote button ---------- */
  function addButton(p, cls, getQty) {
    var b = el("button", cls || "pcard__add");
    b.type = "button";
    b.appendChild(icon("i-plus", "i--sm"));
    b.appendChild(el("span", null, "Add to quote"));
    b.addEventListener("click", function () {
      cart.add(p.id, getQty ? getQty() : 1);
      toast("Added to your quote cart", "View cart", "quote.html");
      b.classList.add("is-added");
      b.lastChild.textContent = "Added";
      setTimeout(function () { b.classList.remove("is-added"); b.lastChild.textContent = "Add to quote"; }, 1600);
    });
    return b;
  }

  /* ---------- Product card ---------- */
  function card(p) {
    var a = el("article", "pcard");
    var m = el("a", "pcard__media");
    m.href = productUrl(p);
    m.setAttribute("tabindex", "-1");
    m.setAttribute("aria-hidden", "true");
    m.appendChild(media(p));
    a.appendChild(m);

    var body = el("div", "pcard__body");
    body.appendChild(el("p", "pcard__brand mono", p.brandName));
    var h = el("h3", "pcard__name");
    var link = el("a", null, p.name);
    link.href = productUrl(p);
    h.appendChild(link);
    body.appendChild(h);
    var pr = price(p);
    body.appendChild(el("p", "pcard__price" + (pr ? "" : " is-request"), pr || "Price on request"));
    body.appendChild(addButton(p));
    a.appendChild(body);
    return a;
  }

  document.addEventListener("DOMContentLoaded", updateBadge);
  if (document.readyState !== "loading") updateBadge();

  window.Hartech = {
    CATS: CATS, ORDER: ORDER, products: products, byId: byId, bySlug: bySlug,
    el: el, icon: icon, price: price, peso: peso, productUrl: productUrl, media: media,
    cart: cart, toast: toast, addButton: addButton, card: card
  };
})();
