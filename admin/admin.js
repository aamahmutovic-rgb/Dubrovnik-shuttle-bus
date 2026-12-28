/** Operator page (Croatian) for the Supabase version: bookings by day, pick-up order, vehicles per day, cancel, deposit received.
 *  Talks to the booking function with ?do=admin. Guest text is always written with textContent, never as HTML. */
(function () {
  const cfg = window.SITE_CONFIG.api, URL_ = "https://ijtzcpmtxdizqldfuwte.supabase.co/functions/v1/shuttle";
  const app = document.getElementById("app"), msg = document.getElementById("msg"), KEY = "shuttle-admin";
  let date = new URLSearchParams(location.search).get("d") || "";
  const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props || {}); for (const k of kids) if (k != null && k !== "") n.append(k); return n; };
  const say = (t) => { msg.textContent = t || ""; msg.hidden = !t; };
  const DAYS = ["nedjelja", "ponedjeljak", "utorak", "srijeda", "četvrtak", "petak", "subota"];
  const dn = (d) => { const x = new Date(d + "T12:00:00Z"); return `${DAYS[x.getUTCDay()]}, ${x.getUTCDate()}. ${x.getUTCMonth() + 1}. ${x.getUTCFullYear()}.`; };
  const step = (d, n) => new Date(Date.parse(d + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
  const WHY = { wrong: "Kod ili lozinka nisu ispravni.", short: "Lozinka mora imati barem 10 znakova.", slow_down: "Previše pokušaja. Pokušaj za 15 minuta." };

  async function call(body) {
    const res = await fetch(URL_ + "?do=admin", { method: "POST", headers: cfg.headers(), body: JSON.stringify({ ...body, token: localStorage.getItem(KEY) || "" }) });
    return res.json();
  }
  async function run(body) {
    say("");
    let r; try { r = await call(body); } catch (e) { say("Nema veze sa sustavom. Provjeri internet i pokušaj ponovno."); return null; }
    if (!r.ok && r.reason === "login") { localStorage.removeItem(KEY); return gate(); }
    if (!r.ok) { say(WHY[r.reason] || "Nešto nije uspjelo. Pokušaj ponovno."); return null; }
    return r;
  }

  async function gate() {
    let st; try { st = await call({ act: "state" }); } catch (e) { say("Nema veze sa sustavom. Provjeri internet i pokušaj ponovno."); return; }
    const first = !!st.setup, code = el("input", { name: "code", required: true, autocomplete: "off" });
    const pass = el("input", { type: "password", name: "pass", required: true, minLength: first ? 10 : 1, autocomplete: first ? "new-password" : "current-password" });
    const btn = el("button", { className: "go", textContent: first ? "Spremi lozinku" : "Ulaz" });
    const form = el("form", null, first ? el("p", { textContent: "Prvi ulaz: upiši kod koji si dobio i odaberi svoju lozinku (barem 10 znakova)." }) : null, first ? el("label", null, "Kod", code) : null, el("label", null, "Lozinka", pass), btn);
    form.addEventListener("submit", async (e) => {
      e.preventDefault(); btn.disabled = true;
      const r = await run({ act: first ? "setup" : "login", code: code.value.trim(), pass: pass.value });
      btn.disabled = false;
      if (r && r.token) { localStorage.setItem(KEY, r.token); show({ act: "list" }); }
    });
    app.replaceChildren(el("section", null, form)); (first ? code : pass).focus();
  }

  /* Ready messages for a guest (English, sent by hand in WhatsApp). Label = what the operator sees, text = what the guest gets. */
  const first = (n) => String(n).trim().split(/\s+/)[0], nice = (d) => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const TEMPLATES = [
    ["Vrijeme pick-upa (večer prije)", (g, grp) => g.kind === "tour"
      ? `Hello ${first(g.name)}, this is Dubrovnik Shuttle. Tomorrow, ${nice(g.date)}, we pick you up at ${g.at} at ${g.where || "your accommodation"}. Please bring your passports. Reply here to confirm, see you in the morning!`
      : g.dir === "A"
        ? `Hello ${first(g.name)}, this is Dubrovnik Shuttle. We are ready for your arrival on ${nice(g.date)}${g.flight ? ", flight " + g.flight : ""}. After baggage claim walk to the arrivals hall exit, your driver holds a Dubrovnik Shuttle sign. ${grp.kind === "shared" ? "The van leaves at " + grp.trip + " and drops you at " + g.where + "." : "We drive you straight to " + (g.where || "your address") + "."} If your flight is late we wait, no need to do anything.`
        : `Hello ${first(g.name)}, this is Dubrovnik Shuttle. Your pickup tomorrow, ${nice(g.date)}, is at ${g.at} at ${g.where}. Please be there 5 minutes early with your luggage. Reply here to confirm. Booking ${g.ref}.`],
    ["Vozač kreće", (g) => g.dir === "A"
      ? `Hello ${first(g.name)}, welcome to Dubrovnik! Your driver is waiting at the arrivals hall exit with a Dubrovnik Shuttle sign. Write here if you cannot find us.`
      : `Hello ${first(g.name)}, your driver is on the way and will be at ${g.where} at ${g.at}. Look for the Dubrovnik Shuttle van. Write here if you need anything.`],
    ["Kasnimo nekoliko minuta", (g) => `Hello ${first(g.name)}, this is Dubrovnik Shuttle. We are running about 10 minutes late because of traffic. Sorry for the wait${g.dir === "D" ? ", you will still reach the airport in good time" : ""}. Please stay at ${g.where || "the pickup point"}.`],
    ["Depozit za izlet (podaci za uplatu)", (g) => `Hello ${first(g.name)}, thank you for booking your day tour on ${nice(g.date)} (booking ${g.ref}). To confirm the date we take a deposit of €${g.due || 50}. Payment details: [UPIŠI PODATKE ZA UPLATU]. The remaining amount is paid on the day of the tour. Let us know when it is done.`, (g) => g.kind === "tour"],
    ["Depozit primljen", (g) => `Hello ${first(g.name)}, we have received your deposit. Your day tour on ${nice(g.date)} is confirmed, pickup at ${g.at} at ${g.where || "your accommodation"}. We write again the evening before. Booking ${g.ref}.`, (g) => g.kind === "tour"],
    ["Cijena na upit", (g) => `Hello ${first(g.name)}, thank you for your request (${g.ref}) for ${nice(g.date)}. The price for your group is €[UPIŠI CIJENU], everything included. Shall we confirm it?`, (g) => g.price == null],
    ["Hvala i recenzija", (g) => `Hello ${first(g.name)}, thank you for travelling with Dubrovnik Shuttle! We hope everything went well. If you have a minute, a short review helps a small family business a lot: [UPIŠI LINK ZA RECENZIJU]. Have a safe trip home.`],
    ["Otkazano", (g) => `Hello ${first(g.name)}, your booking ${g.ref} for ${nice(g.date)} is cancelled as requested, nothing is charged. We hope to drive you another time.`],
  ];
  const waLink = (g, text) => `https://wa.me/${g.phone.replace(/\D/g, "").replace(/^0+/, "")}?text=${encodeURIComponent(text)}`;

  function guest(g, grp) {
    const opt = g.options || {}, on = [["medjugorje", "Međugorje"], ["extraStop", "dodatna stanica"], ["spanishGuide", "španjolski vodič"]].filter(([k]) => opt[k]).map((x) => x[1]);
    const pay = g.price == null ? "cijena na upit" : g.price + " €", dep = g.due ? (g.status === "confirmed" ? `, plaćeno karticom ${g.due} €` : g.status === "pending" ? `, gost upravo plaća karticom ${g.due} €` : `, depozit ${g.due} € nije plaćen`) : "";
    const box = el("div", { className: "g" },
      el("p", null, el("strong", { textContent: `${g.at} ${g.where || ""}` })),
      el("p", { textContent: `${g.name}, ${g.pax} os.` + (g.kind === "tour" ? "" : `, let ${g.flight || "?"} u ${g.time}, kofera ${g.large}, ručnih ${g.cabin}` + (g.special ? ", posebna prtljaga" : "")) }),
      el("p", { className: "m", textContent: `${g.ref}, ${pay}${dep}, ${g.phone}, ${g.email}` }),
      on.length ? el("p", { className: "m", textContent: "Dodatno: " + on.join(", ") }) : null,
      g.notes ? el("p", { className: "m", textContent: "Napomena: " + g.notes }) : null,
      el("p", null, el("a", { href: waLink(g, TEMPLATES[0][1](g, grp)), target: "_blank", rel: "noopener", textContent: "Pošalji vrijeme na WhatsApp" })),
      el("details", null, el("summary", { className: "m", textContent: "Ostale poruke gostu" }), el("ul", { className: "tpl" }, ...TEMPLATES.slice(1).filter((t) => !t[2] || t[2](g)).map((t) => el("li", null, el("a", { href: waLink(g, t[1](g, grp)), target: "_blank", rel: "noopener", textContent: t[0] }))))));
    if (g.status === "awaiting") { const b = el("button", { textContent: g.price == null ? "Dogovoreno" : "Depozit plaćen" }); b.onclick = () => show({ act: "paid", ref: g.ref }); box.append(b); }
    const ask = el("button", { className: "link m", textContent: "Otkaži" });
    ask.onclick = () => { const yes = el("button", { textContent: `Da, otkaži cijelu rezervaciju ${g.ref}` }); yes.onclick = () => show({ act: "cancel", ref: g.ref }); ask.replaceWith(yes); yes.focus(); };
    box.append(ask); return box;
  }

  async function show(body) {
    const r = await run({ ...body, date }); if (!r || !r.groups) return;
    date = r.date; history.replaceState(null, "", "?d=" + date);
    const go = (d) => { date = d; show({ act: "list" }); }, nb = (t, d, label) => { const b = el("button", { textContent: t }); if (label) b.setAttribute("aria-label", label); b.onclick = () => go(d); return b; };
    const pick = el("input", { type: "date", value: date }); pick.setAttribute("aria-label", "Odaberi dan"); pick.onchange = () => pick.value && go(pick.value);
    const cars = el("input", { type: "number", min: 0, max: 10, value: r.vehicles, style: "width:5em" }); cars.setAttribute("aria-label", "Vozila taj dan");
    const save = el("button", { textContent: "Spremi" }); save.onclick = () => show({ act: "cars", n: +cars.value });
    const out = [];
    if (r.waiting.length) out.push(el("section", null, el("h2", { className: "w", textContent: "Čeka tebe" }), ...r.waiting.map((w) => {
      const a = el("button", { className: "link", textContent: dn(w.date) }); a.onclick = () => go(w.date);
      return el("div", { className: "g" }, el("p", null, el("strong", { textContent: w.name }), `, ${w.label}, `, a), el("p", { className: "m", textContent: w.price == null ? "Treba poslati cijenu" : `Treba poslati podatke za depozit ${w.due_now} €` }));
    })));
    out.push(el("nav", null, nb("←", step(date, -1), "Dan prije"), el("strong", { textContent: dn(date) }), nb("→", step(date, 1), "Dan poslije"), nb("Danas", r.today), pick));
    out.push(el("div", { className: "row" }, el("span", { textContent: "Vozila taj dan" }), cars, save));
    if (!r.groups.length) out.push(el("section", { textContent: "Nema rezervacija za ovaj dan." }));
    for (const g of r.groups) {
      const head = g.kind === "shared"
        ? [el("h2", { textContent: (g.dir === "D" ? "Grad → aerodrom, sa Žičare u " : "Aerodrom → grad, polazak u ") + g.trip }), el("p", { className: "m", textContent: `${g.pax} od ${g.seats} putnika` + (g.dir === "D" ? ", na aerodromu u " + g.airport : "") })]
        : [el("h2", { textContent: (g.kind === "tour" ? "Izlet: " : "Privatno: ") + g.title }), el("p", { className: "m", textContent: `Vozilo zauzeto od ${g.from} do ${g.to}` })];
      out.push(el("section", null, ...head, ...g.guests.map((x) => guest(x, g))));
    }
    if (r.upcoming.length) out.push(el("section", null, el("h2", { textContent: "Sljedeći dani" }), el("table", null, ...r.upcoming.map((u) => { const a = el("button", { className: "link", textContent: dn(u.date) }); a.onclick = () => go(u.date); return el("tr", null, el("td", null, a), el("td", { textContent: u.n + " rez." }), el("td", { textContent: u.p + " putnika" })); }))));
    const bye = el("button", { textContent: "Odjava" }); bye.onclick = async () => { await call({ act: "out" }); localStorage.removeItem(KEY); gate(); };
    out.push(bye); app.replaceChildren(...out);
  }

  localStorage.getItem(KEY) ? show({ act: "list" }) : gate();
})();
