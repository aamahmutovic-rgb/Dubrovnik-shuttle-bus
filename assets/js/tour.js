/** Tour booking form (tours/*.html) and the page a guest returns to after paying (booking-received.html). */
(function () {
  const cfg = window.SITE_CONFIG.api, api = cfg.base, wa = `https://wa.me/${window.SITE_CONFIG.contact.whatsapp}`;
  const post = async (what, body) => (await fetch(`${api}?do=${what}`, { method: "POST", headers: cfg.headers(), body: JSON.stringify(body) })).json();
  const nice = (iso) => new Date(iso + "T00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });

  const title = document.querySelector("[data-title]");
  if (title) {
    const say = (a, b) => { title.textContent = a; document.querySelector("[data-text]").textContent = b; };
    const ref = new URLSearchParams(location.search).get("ref") || "";
    const look = (n) => fetch(`${api}?do=paid&ref=${encodeURIComponent(ref)}`, { headers: cfg.headers() }).then((r) => r.json()).then((r) => {
      if (r.paid) say("Your booking is confirmed", `Reference ${ref}. We have sent the details to your e-mail.`);
      else if (n) setTimeout(() => look(n - 1), 2500);
      else say("We have not received the payment yet", `Reference ${ref}. If you have paid, write to us on WhatsApp and we will check it.`);
    }).catch(() => say("We could not check your payment", "Please write to us on WhatsApp with your reference " + ref + "."));
    return look(4);
  }

  const form = document.querySelector("[data-tour]"); if (!form) return;
  const trust = form.querySelector("[data-pay-trust]");      // card marks: only when card payment is really on (or in a preview)
  if (trust) { if (!api) trust.hidden = false; else fetch(`${api}?do=status`, { headers: cfg.headers() }).then((r) => r.json()).then((r) => { trust.hidden = !r.online; }).catch(() => {}); }
  const f = form.elements, avail = form.querySelector("[data-avail]"), err = form.querySelector("[data-error]"), btn = form.querySelector("[type=submit]"), label = btn.textContent;
  const REASON = {
    busy: "Sorry, this date is already taken.", notice: "Online booking closes 12 hours before pickup. Write to us on WhatsApp and we will try to help.",
    slow_down: "Too many attempts. Please try again in an hour or write to us on WhatsApp.",
  };
  const d = new Date(); f.date.min = new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const data = () => ({
    tour: form.dataset.tour, date: f.date.value, address: f.address.value.trim(), passengers: { adults: +f.pax.value }, website: f.website.value,
    options: Object.fromEntries(["medjugorje", "extraStop", "spanishGuide"].filter((k) => f[k]).map((k) => [k, f[k].checked])),
    customer: { name: f.name.value.trim(), phone: f.phone.value.trim(), email: f.email.value.trim(), notes: f.notes.value.trim() },
  });
  let turn = 0;
  function show(r) {
    avail.hidden = false; avail.className = "tour-avail " + (r.ok ? "is-free" : "is-busy");
    avail.textContent = r.ok ? "This date is free." : REASON[r.reason] || "We could not check this date. You can still send the form.";
    if (r.dates && r.dates.length) {
      avail.append(" Next free: ");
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
      [f.date, f.date.value && f.date.value >= f.date.min, "Choose a date"], [f.address, f.address.value.trim().length > 2, "Where do we pick you up?"], [f.name, f.name.value.trim().length > 1, "Please enter your name"],
      [f.phone, /^\+?[\d\s()/.-]{7,}$/.test(f.phone.value.trim()), "Please enter a valid phone number"], [f.email, /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.value.trim()), "Please enter a valid e-mail"],
    ].filter(([i, ok, m]) => { mark(i, ok ? "" : m); return !ok; });
    const fail = (t) => { err.textContent = t; err.hidden = false; };
    if (bad.length) return bad[0][0].focus();
    if (!f.terms.checked) { fail("Please accept the booking terms."); return f.terms.focus(); }
    btn.disabled = true; btn.textContent = "Reserving…";
    try {
      const r = api ? await post("book", data()) : { ok: true, reference: "PREVIEW", demo: true };
      if (!r.ok) { fail(REASON[r.reason] || "Something went wrong. Please try again or write to us on WhatsApp."); if (r.reason === "busy") check(); return; }
      if (r.checkoutUrl) { location.href = r.checkoutUrl; return; }
      const done = document.createElement("div"); done.className = "booking-card tour-form"; done.tabIndex = -1;
      done.innerHTML = `<h2>${r.demo ? "Preview only" : "Your date is reserved"}</h2><p>Reference <strong></strong></p><p></p><a class="btn btn-whatsapp btn-block" target="_blank" rel="noopener">Message us on WhatsApp</a>`;
      done.querySelector("strong").textContent = r.reference;
      done.querySelectorAll("p")[1].textContent = r.demo ? "This is a preview, so no booking was sent." : (r.mailed ? `We have sent the details to ${f.email.value.trim()}. ` : "Please save this reference. ") + "We will send you the payment details for the €50 deposit on WhatsApp; you pay the rest on the day of the tour.";
      done.querySelector("a").href = `${wa}?text=${encodeURIComponent("Hi! My tour booking is " + r.reference + ".")}`;
      form.replaceWith(done); done.focus();
    } catch { fail("No connection. Please try again or write to us on WhatsApp."); }
    finally { btn.disabled = false; btn.textContent = label; }
  });
})();
