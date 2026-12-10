(function () {
  "use strict";
  var H = window.Hartech;
  var el = H.el;
  var view = document.getElementById("productView");
  var crumbs = document.getElementById("crumbs");

  var slug = new URLSearchParams(location.search).get("p") || "";
  var p = /^[a-z0-9-]{1,200}$/.test(slug) ? H.bySlug[slug] : null;

  if (!p) {
    document.title = "Product not found | Hartech Solutions";
    var nf = el("div", "empty empty--page");
    nf.appendChild(H.icon("i-search"));
    nf.appendChild(el("h1", null, "Product not found"));
    nf.appendChild(el("p", null, "This product may have been moved or is no longer available."));
    var back = el("a", "btn btn--primary", "Back to the shop");
    back.href = "shop.html";
    nf.appendChild(back);
    view.appendChild(nf);
    return;
  }

  var cat = H.CATS[p.cat];
  document.title = p.name + " | Hartech Solutions";
  var metaDesc = document.querySelector('meta[name="description"]');
  if (metaDesc) metaDesc.setAttribute("content", (p.desc || p.name).slice(0, 155));

  /* Breadcrumbs */
  function crumb(text, href) {
    crumbs.appendChild(el("span", "crumbs__sep", "/"));
    if (href) { var a = el("a", null, text); a.href = href; crumbs.appendChild(a); }
    else { var s = el("span", null, text); s.setAttribute("aria-current", "page"); crumbs.appendChild(s); }
  }
  if (cat) crumb(cat.name, "shop.html?cat=" + p.cat);
  crumb(p.name);

  /* Main layout */
  var pdp = el("div", "pdp");

  var mediaBox = el("div", "pdp__media frame");
  mediaBox.appendChild(H.media(p));
  pdp.appendChild(mediaBox);

  var info = el("div", "pdp__info");
  var brand = el("a", "pdp__brand mono", p.brandName);
  brand.href = "shop.html?brand=" + encodeURIComponent(p.brand);
  info.appendChild(brand);
  info.appendChild(el("h1", "pdp__title", p.name));

  var tags = el("div", "pdp__tags");
  if (cat) {
    var ct = el("a", "chip chip--sm");
    ct.href = "shop.html?cat=" + p.cat;
    ct.appendChild(H.icon(cat.icon, "i--sm"));
    ct.appendChild(el("span", null, cat.name));
    tags.appendChild(ct);
  }
  if (p.type) tags.appendChild(el("span", "chip chip--sm chip--plain", p.type));
  if (p.sku) tags.appendChild(el("span", "chip chip--sm chip--plain mono", "SKU " + p.sku));
  info.appendChild(tags);

  var priceBox = el("div", "pdp__price");
  var pr = H.price(p);
  priceBox.appendChild(el("span", "pdp__price-val" + (pr ? "" : " is-request"), pr || "Price on request"));
  priceBox.appendChild(el("span", "pdp__price-note", pr ? "Indicative price, VAT inclusive. Volume pricing available on request." : "Add to your quote cart and we'll send business pricing within 24 business hours."));
  info.appendChild(priceBox);

  /* Quantity + add */
  var buy = el("div", "pdp__buy");
  var stepper = el("div", "qty");
  var minus = el("button", "qty__btn"); minus.type = "button"; minus.setAttribute("aria-label", "Decrease quantity"); minus.appendChild(H.icon("i-minus", "i--sm"));
  var input = el("input", "qty__input mono");
  input.type = "number"; input.min = "1"; input.max = "999"; input.value = "1"; input.setAttribute("aria-label", "Quantity"); input.inputMode = "numeric";
  var plus = el("button", "qty__btn"); plus.type = "button"; plus.setAttribute("aria-label", "Increase quantity"); plus.appendChild(H.icon("i-plus", "i--sm"));
  function clampQty() { var v = Math.max(1, Math.min(999, parseInt(input.value, 10) || 1)); input.value = v; return v; }
  minus.addEventListener("click", function () { input.value = clampQty() - 1; clampQty(); });
  plus.addEventListener("click", function () { input.value = clampQty() + 1; clampQty(); });
  input.addEventListener("change", clampQty);
  stepper.appendChild(minus); stepper.appendChild(input); stepper.appendChild(plus);
  buy.appendChild(stepper);
  buy.appendChild(H.addButton(p, "btn btn--primary pdp__add", clampQty));
  info.appendChild(buy);

  var ask = el("a", "link-arrow pdp__ask");
  ask.href = "mailto:sales@hartechsolutions.com?subject=" + encodeURIComponent("Product inquiry: " + p.name);
  ask.appendChild(el("span", null, "Ask our team about this product"));
  ask.appendChild(H.icon("i-arrow", "i--sm"));
  info.appendChild(ask);

  var trust = el("ul", "pdp__trust");
  [["i-shield", "Genuine, factory-sealed products with Philippine warranty"],
   ["i-truck", "Metro Manila same-day and provincial 2–3 day delivery"],
   ["i-headset", "Pre-sales engineering and after-sales support"]].forEach(function (t) {
    var li = el("li");
    li.appendChild(H.icon(t[0]));
    li.appendChild(el("span", null, t[1]));
    trust.appendChild(li);
  });
  info.appendChild(trust);
  pdp.appendChild(info);
  view.appendChild(pdp);

  /* Details: overview + specs */
  if (p.desc || (p.specs && p.specs.length)) {
    var details = el("div", "pdp__details");
    if (p.desc) {
      var ov = el("div", "pdp__overview");
      ov.appendChild(el("p", "sec-index mono", "Overview"));
      // Descriptions use simple line markers: "## Heading" and "• bullet". Rendered as text only.
      var ul = null;
      p.desc.split("\n").forEach(function (line) {
        var l = line.trim();
        if (!l) return;
        if (/^#{1,6}\s*/.test(l)) {
          ul = null;
          var h = l.replace(/^#{1,6}\s*/, "");
          if (h) ov.appendChild(el("h3", "pdp__desc-h", h));
        } else if (/^[•\-*]\s*/.test(l)) {
          if (!ul) { ul = el("ul", "pdp__desc-list"); ov.appendChild(ul); }
          ul.appendChild(el("li", null, l.replace(/^[•\-*]\s*/, "")));
        } else {
          ul = null;
          ov.appendChild(el("p", "pdp__desc", l));
        }
      });
      details.appendChild(ov);
    }
    if (p.specs && p.specs.length) {
      var sp = el("div", "spec frame");
      var head = el("div", "spec__head mono");
      head.appendChild(el("span", null, "Specifications"));
      head.appendChild(el("span", null, p.brandName));
      sp.appendChild(head);
      var dl = el("dl");
      p.specs.forEach(function (s) {
        if (!Array.isArray(s) || s.length < 2) return;
        var row = el("div");
        row.appendChild(el("dt", "mono", s[0]));
        row.appendChild(el("dd", null, s[1]));
        dl.appendChild(row);
      });
      sp.appendChild(dl);
      details.appendChild(sp);
    }
    view.appendChild(details);
  }

  /* Related: same category, same brand first */
  var related = H.products.filter(function (x) { return x.cat === p.cat && x.id !== p.id; })
    .sort(function (a, b) {
      return (b.brand === p.brand) - (a.brand === p.brand) || (b.img ? 1 : 0) - (a.img ? 1 : 0) || a.id - b.id;
    }).slice(0, 4);
  if (related.length) {
    var wrap = document.getElementById("relatedWrap");
    var grid = document.getElementById("related");
    if (cat) document.getElementById("relatedTitle").textContent = "More in " + cat.name;
    related.forEach(function (r) { grid.appendChild(H.card(r)); });
    wrap.hidden = false;
  }
})();
