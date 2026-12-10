(function () {
  "use strict";
  var H = window.Hartech;
  var all = H.products;
  var PAGE = 24;

  var grid = document.getElementById("grid");
  var catList = document.getElementById("catList");
  var brandList = document.getElementById("brandList");
  var q = document.getElementById("q");
  var sortSel = document.getElementById("sort");
  var pricedOnly = document.getElementById("pricedOnly");
  var countEl = document.getElementById("resultCount");
  var shopTitle = document.getElementById("shopTitle");
  var empty = document.getElementById("empty");
  var more = document.getElementById("loadMore");
  var filters = document.getElementById("filters");

  /* ---------- State from URL (validated) ---------- */
  var params = new URLSearchParams(location.search);
  var state = {
    cat: H.CATS[params.get("cat")] ? params.get("cat") : "",
    q: (params.get("q") || "").slice(0, 100),
    brands: (params.get("brand") || "").split(",").filter(function (b) { return /^[a-z0-9]{1,30}$/.test(b); }),
    sort: ["featured", "name", "price-asc", "price-desc"].indexOf(params.get("sort")) >= 0 ? params.get("sort") : "featured",
    priced: params.get("priced") === "1",
    shown: PAGE
  };

  var brandCount = Object.keys(all.reduce(function (m, p) { m[p.brand] = 1; return m; }, {})).length;
  document.getElementById("shopSummary").textContent = all.length + " products from " + brandCount + " brands";

  function syncUrl() {
    var p = new URLSearchParams();
    if (state.cat) p.set("cat", state.cat);
    if (state.q) p.set("q", state.q);
    if (state.brands.length) p.set("brand", state.brands.join(","));
    if (state.sort !== "featured") p.set("sort", state.sort);
    if (state.priced) p.set("priced", "1");
    var s = p.toString();
    history.replaceState(null, "", location.pathname + (s ? "?" + s : ""));
  }

  function matchesQuery(p, terms) {
    if (!terms.length) return true;
    var hay = (p.name + " " + p.brandName + " " + p.type + " " + (H.CATS[p.cat] ? H.CATS[p.cat].name : "")).toLowerCase();
    return terms.every(function (t) { return hay.indexOf(t) >= 0; });
  }

  function filtered(ignore) {
    var terms = state.q.toLowerCase().split(/\s+/).filter(Boolean);
    return all.filter(function (p) {
      if (ignore !== "cat" && state.cat && p.cat !== state.cat) return false;
      if (ignore !== "brand" && state.brands.length && state.brands.indexOf(p.brand) < 0) return false;
      if (state.priced && !(p.price > 0)) return false;
      return matchesQuery(p, terms);
    });
  }

  function sorted(list) {
    var l = list.slice();
    if (state.sort === "name") l.sort(function (a, b) { return a.name.localeCompare(b.name); });
    else if (state.sort === "price-asc" || state.sort === "price-desc") {
      var dir = state.sort === "price-asc" ? 1 : -1;
      l.sort(function (a, b) {
        var ap = a.price > 0, bp = b.price > 0;
        if (ap !== bp) return ap ? -1 : 1;           // priced items first, "on request" last
        return ap ? (a.price - b.price) * dir : a.name.localeCompare(b.name);
      });
    } else {
      l.sort(function (a, b) { return (b.img ? 1 : 0) - (a.img ? 1 : 0) || a.id - b.id; });  // photos first
    }
    return l;
  }

  /* ---------- Category list (sidebar) ---------- */
  function renderChips() {
    var base = filtered("cat");
    catList.textContent = "";
    var make = function (key, label, iconId, n) {
      var b = H.el("button", "cat-item" + (state.cat === key ? " is-active" : ""));
      b.type = "button";
      b.setAttribute("aria-pressed", String(state.cat === key));
      b.appendChild(H.el("span", null, label));
      b.appendChild(H.el("span", "cat-item__n", String(n)));
      b.addEventListener("click", function () { state.cat = key; state.brands = []; state.shown = PAGE; update(); });
      catList.appendChild(b);
    };
    make("", "All products", null, base.length);
    H.ORDER.forEach(function (k) {
      make(k, H.CATS[k].name, H.CATS[k].icon, base.filter(function (p) { return p.cat === k; }).length);
    });
  }

  /* ---------- Brand filter ---------- */
  function renderBrands() {
    var counts = {};
    var names = {};
    filtered("brand").forEach(function (p) { counts[p.brand] = (counts[p.brand] || 0) + 1; names[p.brand] = p.brandName; });
    state.brands.forEach(function (b) { if (!counts[b]) { counts[b] = 0; names[b] = (all.filter(function (p) { return p.brand === b; })[0] || {}).brandName || b; } });
    brandList.textContent = "";
    Object.keys(counts).sort(function (a, b) { return names[a].localeCompare(names[b]); }).forEach(function (b) {
      var lab = H.el("label", "check");
      var cb = H.el("input");
      cb.type = "checkbox";
      cb.checked = state.brands.indexOf(b) >= 0;
      cb.addEventListener("change", function () {
        if (cb.checked) state.brands.push(b); else state.brands = state.brands.filter(function (x) { return x !== b; });
        state.shown = PAGE;
        update();
      });
      lab.appendChild(cb);
      lab.appendChild(H.el("span", null, names[b]));
      lab.appendChild(H.el("span", "check__n mono", String(counts[b])));
      brandList.appendChild(lab);
    });
    if (!brandList.childNodes.length) brandList.appendChild(H.el("p", "muted", "No brands for this search."));
  }

  /* ---------- Grid ---------- */
  function renderGrid() {
    var list = sorted(filtered());
    grid.textContent = "";
    var frag = document.createDocumentFragment();
    list.slice(0, state.shown).forEach(function (p) { frag.appendChild(H.card(p)); });
    grid.appendChild(frag);
    var catName = state.cat ? H.CATS[state.cat].name : "all categories";
    shopTitle.textContent = state.cat ? H.CATS[state.cat].name : "All products";
    countEl.textContent = list.length + (list.length === 1 ? " product" : " products") + " in " + catName;
    empty.hidden = list.length > 0;
    more.hidden = list.length <= state.shown;
    if (!more.hidden) more.textContent = "Load more (" + (list.length - state.shown) + " left)";
  }

  function update() {
    q.value = state.q;
    sortSel.value = state.sort;
    pricedOnly.checked = state.priced;
    renderChips();
    renderBrands();
    renderGrid();
    syncUrl();
  }

  /* ---------- Events ---------- */
  var debounce;
  q.addEventListener("input", function () {
    clearTimeout(debounce);
    debounce = setTimeout(function () { state.q = q.value.trim().slice(0, 100); state.shown = PAGE; update(); }, 180);
  });
  sortSel.addEventListener("change", function () { state.sort = sortSel.value; update(); });
  pricedOnly.addEventListener("change", function () { state.priced = pricedOnly.checked; state.shown = PAGE; update(); });
  more.addEventListener("click", function () { state.shown += PAGE; renderGrid(); });
  document.getElementById("clearFilters").addEventListener("click", function () {
    state.q = ""; state.brands = []; state.priced = false; state.cat = ""; state.shown = PAGE; update();
  });

  // Mobile filter drawer
  function setDrawer(open) {
    filters.classList.toggle("is-open", open);
    document.body.style.overflow = open ? "hidden" : "";
  }
  document.getElementById("filtersOpen").addEventListener("click", function () { setDrawer(true); });
  document.getElementById("filtersClose").addEventListener("click", function () { setDrawer(false); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") setDrawer(false); });

  update();
})();
