/** Tour booking form (tours/*.html) and the page a guest returns to after paying (booking-received.html). */
(function () {
  const cfg = window.SITE_CONFIG.api, api = cfg.base, wa = `https://wa.me/${window.SITE_CONFIG.contact.whatsapp}`;
  const post = async (what, body) => (await fetch(`${api}?do=${what}`, { method: "POST", headers: cfg.headers(), body: JSON.stringify(body) })).json();
  const nice = (iso) => new Date(iso + "T00:00").toLocaleDateString(window.DS_LOCALE, { weekday: "short", day: "numeric", month: "short" });

  const title = document.querySelector("[data-title]");
  if (title) {
    let from = ""; try { from = sessionStorage.getItem("ds_lang") || ""; sessionStorage.removeItem("ds_lang"); } catch { /* private mode */ }
    if (/^(de|es|it|pl|pt|fr)$/.test(from) && window.DS_LANG === "en") return location.replace(from + "/booking-received.html" + location.search);      // back to the language the guest booked in
    const say = (a, b) => { title.textContent = a; document.querySelector("[data-text]").textContent = b; };
    const ref = new URLSearchParams(location.search).get("ref") || "";
    const look = (n) => fetch(`${api}?do=paid&ref=${encodeURIComponent(ref)}`, { headers: cfg.headers() }).then((r) => r.json()).then((r) => {
      if (r.paid) say(tx("Your booking is confirmed"), tx("Reference {ref}. We have sent the details to your e-mail.", { ref }));
      else if (n) setTimeout(() => look(n - 1), 2500);
      else say(tx("We have not received the payment yet"), tx("Reference {ref}. If you have paid, write to us on WhatsApp and we will check it.", { ref }));
    }).catch(() => say(tx("We could not check your payment"), tx("Please write to us on WhatsApp with your reference {ref}.", { ref })));
    return look(4);
  }

  const form = document.querySelector("[data-tour]"); if (!form) return;
  const trust = form.querySelector("[data-pay-trust]");      // card marks: only when card payment is really on (or in a preview)
  if (trust) { if (!api) trust.hidden = false; else fetch(`${api}?do=status`, { headers: cfg.headers() }).then((r) => r.json()).then((r) => { trust.hidden = !r.online; }).catch(() => {}); }
  const f = form.elements, avail = form.querySelector("[data-avail]"), err = form.querySelector("[data-error]"), btn = form.querySelector("[type=submit]"), label = btn.textContent;
  const REASON = {
    busy: tx("Sorry, this date is already taken."), notice: tx("Online booking closes 12 hours before pickup. Write to us on WhatsApp and we will try to help."),
    slow_down: tx("Too many attempts. Please try again in an hour or write to us on WhatsApp."),
  };
  const d = new Date(); f.date.min = new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const data = () => ({
    lang: window.DS_LANG || "en", tour: form.dataset.tour, date: f.date.value, address: f.address.value.trim(), passengers: { adults: +f.pax.value }, website: f.website.value,
    options: Object.fromEntries(["medjugorje", "extraStop", "spanishGuide"].filter((k) => f[k]).map((k) => [k, f[k].checked])),
    customer: { name: f.name.value.trim(), phone: f.phone.value.trim(), email: f.email.value.trim(), notes: f.notes.value.trim() },
  });
  let turn = 0;
  function show(r) {
    avail.hidden = false; avail.className = "tour-avail " + (r.ok ? "is-free" : "is-busy");
    avail.textContent = r.ok ? tx("This date is free.") : REASON[r.reason] || tx("We could not check this date. You can still send the form.");
    if (r.dates && r.dates.length) {
      avail.append(" " + tx("Next free:") + " ");
      r.dates.forEach((x) => { const b = document.createElement("button"); b.type = "button"; b.textContent = nice(x); b.onclick = () => { f.date.value = x; check(); }; avail.append(b, " "); });
    }
  }
  async function check() {
    if (!f.date.value || !api) { avail.hidden = true; return; }
    const n = ++turn; let r; try { r = await post("check", data()); } catch { r = { ok: false }; }
    if (n === turn) show(r);
  }
  f.date.addEventListener("change", check);
  form.querySelectorAll(".tour-opts input").forEach((x) => x.addEventListener("change", check));

  const mark = (input, msg) => {
    const box = input.closest(".field"); if (!box) return; box.classList.toggle("has-error", !!msg);
    let p = box.querySelector(".field-error"); if (!msg) { if (p) p.remove(); input.removeAttribute("aria-invalid"); return; }
    if (!p) { p = document.createElement("p"); p.className = "field-error"; box.append(p); } p.textContent = msg; input.setAttribute("aria-invalid", "true");
  };
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault(); err.hidden = true;
    const bad = [
      [f.date, f.date.value && f.date.value >= f.date.min, tx("Choose a date")], [f.address, f.address.value.trim().length > 2, tx("Where do we pick you up?")], [f.name, f.name.value.trim().length > 1, tx("Please enter your name")],
      [f.phone, /^\+?[\d\s()/.-]{7,}$/.test(f.phone.value.trim()), tx("Please enter a valid phone number")], [f.email, /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.value.trim()), tx("Please enter a valid e-mail")],
    ].filter(([i, ok, m]) => { mark(i, ok ? "" : m); return !ok; });
    const fail = (t) => { err.textContent = t; err.hidden = false; };
    if (bad.length) return bad[0][0].focus();
    if (!f.terms.checked) { fail(tx("Please accept the booking terms.")); return f.terms.focus(); }
    btn.disabled = true; btn.textContent = tx("Reserving…");
    try {
      const r = api ? await post("book", data()) : { ok: true, reference: "PREVIEW", demo: true };
      if (!r.ok) { fail(REASON[r.reason] || tx("Something went wrong. Please try again or write to us on WhatsApp.")); if (r.reason === "busy") check(); return; }
      if (r.checkoutUrl) { try { sessionStorage.setItem("ds_lang", window.DS_LANG); } catch { /* private mode */ } location.href = r.checkoutUrl; return; }
      const done = document.createElement("div"); done.className = "booking-card tour-form"; done.tabIndex = -1;
      done.innerHTML = `<h2>${r.demo ? tx("Preview only") : tx("Your date is reserved")}</h2><p>${tx("Booking reference")} <strong></strong></p><p></p><a class="btn btn-whatsapp btn-block" target="_blank" rel="noopener">${tx("Message us on WhatsApp")}</a>`;
      done.querySelector("strong").textContent = r.reference;
      done.querySelectorAll("p")[1].textContent = r.demo ? tx("This is a preview, so no booking was sent.") : (r.mailed ? tx("We have sent the details to {email}.", { email: f.email.value.trim() }) : tx("Please save this reference.")) + " " + tx("We will send you the payment details for the €50 deposit on WhatsApp; you pay the rest on the day of the tour.");
      done.querySelector("a").href = `${wa}?text=${encodeURIComponent(tx("Hi! My tour booking is {ref}.", { ref: r.reference }))}`;
      form.replaceWith(done); done.focus();
    } catch { fail(tx("No connection. Please try again or write to us on WhatsApp.")); }
    finally { btn.disabled = false; btn.textContent = label; }
  });
})();
