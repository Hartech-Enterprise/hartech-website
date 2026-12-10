(function () {
  "use strict";
  var H = window.Hartech;
  var el = H.el;
  var list = document.getElementById("quoteList");
  var empty = document.getElementById("quoteEmpty");
  var form = document.getElementById("quoteForm");
  var msg = document.getElementById("quoteMsg");

  function render() {
    var items = H.cart.items();
    list.textContent = "";
    empty.hidden = items.length > 0;
    form.hidden = items.length === 0;

    var listed = 0, onRequest = 0, units = 0;
    items.forEach(function (it) {
      var p = H.byId[it.id];
      if (!p) return;
      units += it.qty;
      if (p.price > 0) listed += p.price * it.qty; else onRequest += 1;

      var row = el("article", "qline");
      var m = el("a", "qline__media");
      m.href = H.productUrl(p);
      m.setAttribute("tabindex", "-1");
      m.setAttribute("aria-hidden", "true");
      m.appendChild(H.media(p));
      row.appendChild(m);

      var info = el("div", "qline__info");
      info.appendChild(el("p", "pcard__brand mono", p.brandName));
      var name = el("a", "qline__name", p.name);
      name.href = H.productUrl(p);
      info.appendChild(name);
      var pr = H.price(p);
      info.appendChild(el("p", "qline__price" + (pr ? "" : " is-request"), pr ? pr + " each" : "Price on request"));
      row.appendChild(info);

      var ctr = el("div", "qline__ctrl");
      var qty = el("div", "qty qty--sm");
      var minus = el("button", "qty__btn"); minus.type = "button"; minus.setAttribute("aria-label", "Decrease quantity of " + p.name); minus.appendChild(H.icon("i-minus", "i--sm"));
      var input = el("input", "qty__input mono"); input.type = "number"; input.min = "1"; input.max = "999"; input.value = String(it.qty); input.setAttribute("aria-label", "Quantity of " + p.name);
      var plus = el("button", "qty__btn"); plus.type = "button"; plus.setAttribute("aria-label", "Increase quantity of " + p.name); plus.appendChild(H.icon("i-plus", "i--sm"));
      minus.addEventListener("click", function () { H.cart.set(p.id, Math.max(1, it.qty - 1)); });
      plus.addEventListener("click", function () { H.cart.set(p.id, Math.min(999, it.qty + 1)); });
      input.addEventListener("change", function () { H.cart.set(p.id, Math.max(1, Math.min(999, parseInt(input.value, 10) || 1))); });
      qty.appendChild(minus); qty.appendChild(input); qty.appendChild(plus);
      ctr.appendChild(qty);
      var rm = el("button", "qline__remove"); rm.type = "button"; rm.setAttribute("aria-label", "Remove " + p.name);
      rm.appendChild(H.icon("i-x", "i--sm"));
      rm.appendChild(el("span", null, "Remove"));
      rm.addEventListener("click", function () { H.cart.remove(p.id); });
      ctr.appendChild(rm);
      row.appendChild(ctr);

      list.appendChild(row);
    });

    document.getElementById("sumItems").textContent = units + (units === 1 ? " item" : " items");
    document.getElementById("sumListed").textContent = H.peso.format(listed);
    document.getElementById("sumRequest").textContent = onRequest + (onRequest === 1 ? " product" : " products");
  }

  document.addEventListener("quote:change", render);
  window.addEventListener("storage", render);
  render();

  /* ---------- Submit: compose an email (no backend yet) ----------
     All user input only ever goes into an encoded mailto: URL, never into the page. */
  function val(name) { return (form.elements[name].value || "").trim(); }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    msg.classList.remove("is-error");
    if (form.elements.company_website.value) { return; }                         // honeypot tripped

    var errors = [];
    if (val("name").length < 2) errors.push("your name");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val("email"))) errors.push("a valid email");
    if (!/^[+0-9 ()-]{7,20}$/.test(val("phone"))) errors.push("a valid mobile number");
    if (errors.length) {
      msg.classList.add("is-error");
      msg.textContent = "Please enter " + errors.join(", ") + ".";
      return;
    }

    var items = H.cart.items();
    var lines = items.map(function (it, i) {
      var p = H.byId[it.id];
      return (i + 1) + ". " + p.name + " (" + p.brandName + ")  x" + it.qty + "  [ref " + p.id + "]";
    });
    var body = [
      "Hello Hartech team,", "",
      "I'd like a quote for the following:", ""
    ].concat(lines).concat([
      "",
      "Name: " + val("name"),
      val("company") ? "Company: " + val("company") : null,
      "Email: " + val("email"),
      "Mobile: " + val("phone"),
      val("location") ? "Delivery location: " + val("location") : null,
      val("notes") ? "" : null,
      val("notes") ? "Notes: " + val("notes") : null
    ]).filter(function (l) { return l !== null; }).join("\n");

    var subject = "Quote request" + (val("company") ? " - " + val("company") : " - " + val("name"));
    var url = "mailto:sales@hartechsolutions.com?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
    if (url.length > 1900) {   // some email apps truncate very long links
      url = "mailto:sales@hartechsolutions.com?subject=" + encodeURIComponent(subject) +
        "&body=" + encodeURIComponent(body.slice(0, 1200) + "\n\n(list continues, please contact me for the full list)");
    }
    window.location.href = url;
    msg.textContent = "Your email app should now open with your request ready to send. If it didn't, email sales@hartechsolutions.com or call +63 917 105 5611.";
  });
})();
