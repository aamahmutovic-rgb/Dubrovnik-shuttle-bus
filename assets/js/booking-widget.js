/**
 * BOOKING WIDGET
 * ---------------------------------------------------------------
 * Two-step flow: 1) trip + live estimate, 2) contact + confirm.
 * Reads prices/routes from SITE_CONFIG, strings from I18N, and talks
 * to the outside world only through window.Services.
 */
(function () {
  const cfg = window.SITE_CONFIG;
  const { FlightService, BookingService, PaymentService, Analytics } = window.Services;

  // ---------- i18n helpers ----------
  const lang = (document.documentElement.lang || "en").slice(0, 2);
  const dict = Object.assign({}, window.I18N.en, window.I18N[lang] || {});
  const t = (key, vars) => {
    let s = dict[key] != null ? dict[key] : key;
    if (vars) Object.keys(vars).forEach((k) => { s = s.replace(new RegExp("{" + k + "}", "g"), vars[k]); });
    return s;
  };
  const money = (n) => new Intl.NumberFormat(cfg.locale, { style: "currency", currency: cfg.currency, maximumFractionDigits: 0 }).format(n);
  window.BookingI18n = { t, money };

  const form = document.getElementById("booking-form");
  if (!form) return;
  const $ = (sel, root = form) => root.querySelector(sel);
  const $$ = (sel, root = form) => Array.from(root.querySelectorAll(sel));

  // ---------- populate selects ----------
  const fillSelect = (select, items) => {
    select.innerHTML = items.map((i) => `<option value="${i.id}">${tx(i.label)}</option>`).join("");
  };
  fillSelect($("#f-zone"), window.DS_MAP.stops.map((st) => ({ id: st.id, label: `${st.n}. ${st.label}` })));
  fillSelect($("#f-from"), cfg.otherOrigins);
  fillSelect($("#f-to"), cfg.otherDestinations.map((d) => ({ id: d.id, label: `${tx(d.label)} (${d.country})` })));

  const today = new Date();
  const isoToday = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  $("#f-date").min = isoToday;
  $("#f-rdate").min = isoToday;

  // ---------- counters ----------
  $$("[data-counter]").forEach((c) => {
    const out = $("output", c);
    const min = +c.dataset.min, max = +c.dataset.max;
    const sync = () => {
      $("[data-dec]", c).disabled = +out.value <= min;
      $("[data-inc]", c).disabled = +out.value >= max;
    };
    c.addEventListener("click", (e) => {
      const btn = e.target.closest("button");
      if (!btn) return;
      const v = +out.value + (btn.hasAttribute("data-inc") ? 1 : -1);
      out.value = Math.min(max, Math.max(min, v));
      sync();
      update();
    });
    sync();
  });

  // ---------- state ----------
  function readState() {
    const fd = new FormData(form);
    const num = (n) => +$(`output[name="${n}"]`).value;
    const s = {
      route: fd.get("route"),
      mode: fd.get("mode"),
      date: fd.get("date"),
      time: fd.get("time"),
      flight: (fd.get("flight") || "").trim().toUpperCase(),
      zone: fd.get("zone"),
      address: (fd.get("address") || "").trim(),
      otherFrom: fd.get("otherFrom"),
      otherTo: fd.get("otherTo"),
      otherReverse: !!fd.get("otherReverse"),
      adults: num("adults"),
      cabin: num("cabin"),
      large: num("large"),
      special: !!fd.get("special"),
      hasReturn: !!fd.get("hasReturn"),
      returnDate: fd.get("returnDate"),
      returnTime: fd.get("returnTime"),
      returnFlight: (fd.get("returnFlight") || "").trim().toUpperCase(),
      name: (fd.get("name") || "").trim(),
      phone: (fd.get("phone") || "").trim(),
      email: (fd.get("email") || "").trim(),
      notes: (fd.get("notes") || "").trim(),
      payment: fd.get("payment"),
      terms: !!fd.get("terms"),
    };
    s.pax = s.adults; // adult tickets only
    // Luggage space in "large suitcase" units: two cabin bags take the room of one large suitcase.
    s.bagUnits = s.large + Math.ceil(s.cabin / 2) + (s.special ? 1 : 0);
    s.isOther = s.route === "other";
    s.dest = cfg.otherDestinations.find((d) => d.id === s.otherTo);
    s.origin = cfg.otherOrigins.find((o) => o.id === s.otherFrom);

    // What kind of flight time is entered for the outbound leg?
    if (s.route === "airport-city") s.flightKind = "arrival";
    else if (s.route === "city-airport") s.flightKind = "departure";
    else if (s.otherFrom === "airport") s.flightKind = s.otherReverse ? "departure" : "arrival";
    else s.flightKind = "none";
    s.returnFlightKind = { arrival: "departure", departure: "arrival", none: "none" }[s.flightKind];

    // Text labels for route
    if (s.isOther && s.dest && s.origin) {
      s.routeLabel = s.otherReverse ? `${tx(s.dest.label)} → ${tx(s.origin.label)}` : `${tx(s.origin.label)} → ${tx(s.dest.label)}`;
    } else {
      s.routeLabel = t("route." + s.route);
    }
    return s;
  }

  function pickVehicle(s) {
    return cfg.vehicles.find((v) => v.maxPax >= s.pax && v.maxBags >= s.bagUnits) || null;
  }

  function addMinutes(hhmm, mins) {
    if (!hhmm) return "";
    const [h, m] = hhmm.split(":").map(Number);
    let total = (h * 60 + m + mins + 1440) % 1440;
    return String(Math.floor(total / 60)).padStart(2, "0") + ":" + String(total % 60).padStart(2, "0");
  }

  /** Shared vans leave on the full hour (rules: api/lib.php). Pure arithmetic, so the guest sees the time while typing. */
  function sharedTrip(kind, time, zone) {
    if (!time) return "";
    const [h, m] = time.split(":").map(Number), T = h * 60 + m;
    if (kind === "arrival") return t("summary.leaves", { time: addMinutes("00:00", Math.ceil((T + 40) / 60) * 60) });
    const hub = Math.floor((T - 120) / 60) * 60, st = window.DS_stopFor(zone, true);
    return st && st.alt ? addMinutes("00:00", hub + 1440) : t("summary.before", { from: addMinutes("00:00", hub + 1395), time: addMinutes("00:00", hub + 1440) });
  }

  function quote(s) {
    const q = { lines: [], total: null, onRequest: false, vehicle: null, note: null };
    const legs = s.hasReturn ? 2 : 1;

    if (s.mode === "shared") {
      if (s.isOther) { q.onRequest = true; q.note = t("summary.sharedOther"); return q; }
      const p = cfg.shared;
      if (s.adults > p.maxPassengers) { q.onRequest = true; q.note = t("summary.sharedMax"); return q; }
      // Included per passenger: one large suitcase and one cabin bag. Extra large suitcases are charged.
      const extraBags = Math.max(0, s.large - p.includedBagsPerPerson * s.adults);
      const one = p.priceFor(s.adults) + extraBags * p.extraBagPrice;
      q.extraBags = extraBags;
      q.total = one * legs;
      return q;
    }

    // private
    const v = pickVehicle(s);
    q.vehicle = v;
    if (!v) { q.onRequest = true; q.note = t("summary.tooMany"); return q; }
    const one = s.isOther ? (s.dest && s.dest.priceFrom[v.id]) : v.price.city;
    if (one == null) { q.onRequest = true; return q; }
    q.total = one * legs;
    q.isFrom = false; // fixed prices (van/minibus on other routes are on request)
    return q;
  }

  // ---------- UI update ----------
  let online = false;
  PaymentService.isEnabled().then((on) => { online = on; if (on) update(); });
  const show = (el, on) => { if (el) el.hidden = !on; };

  function update() {
    const s = readState();

    // route-dependent blocks
    show($('[data-show-if="route:other"]'), s.isOther);
    const useZone = s.mode === "shared" && !s.isOther;
    show($('[data-show-if="cityzone"]'), useZone);
    show($('[data-show-if="address"]'), !useZone);
    show($('[data-show-if="return"]'), s.hasReturn);

    // labels
    const timeKey = { arrival: "field.time.arrival", departure: "field.time.departure", none: "field.time.other" }[s.flightKind];
    $("[data-label-time]").textContent = t(timeKey);
    const rKey = { arrival: "field.time.arrival", departure: "field.time.departure", none: "field.time.other" }[s.returnFlightKind];
    $("[data-label-rtime]").textContent = t(rKey);
    $("[data-label-flight]").textContent = s.flightKind === "none" ? t("field.flight.optional") : t("field.flight");
    $("[data-label-rflight]").textContent = (s.returnFlightKind === "none" ? t("field.flight.optional") : t("field.flight"));
    const pickupIsAirport = s.route === "airport-city" || (s.isOther && s.otherFrom === "airport" && !s.otherReverse);
    $("[data-label-zone]").textContent = t(pickupIsAirport ? "field.zone.dropoff" : "field.zone.pickup");
    Array.from($("#f-zone").options).forEach((o) => {
      const st = window.DS_stopFor(o.value, s.route === "city-airport");
      if (st) o.textContent = `${st.n}. ${st.label}`;
    });
    $("[data-label-address]").textContent = t(pickupIsAirport ? "field.address.dropoff" : "field.address.pickup");
    $("#f-flight").required = s.flightKind !== "none";

    const warn = $(".slot"); if (warn) warn.hidden = true;
    renderSummary(s, quote(s));
    return s;
  }

  function renderSummary(s, q) {
    const rows = [];
    rows.push([t("summary.route"), s.routeLabel]);
    if (s.date || s.time) {
      const d = s.date ? new Date(s.date + "T00:00").toLocaleDateString(cfg.locale, { weekday: "short", day: "numeric", month: "short" }) : "";
      rows.push([t("summary.when"), [d, s.time].filter(Boolean).join(", ")]);
    }
    if (s.mode === "shared" && !s.isOther) {
      const at = sharedTrip(s.flightKind, s.time, s.zone);
      if (at) rows.push([t(s.flightKind === "arrival" ? "summary.departure" : "summary.pickup"), at]);
    } else if (s.flightKind === "departure" && s.time) {
      rows.push([t("summary.pickup"), addMinutes(s.time, -cfg.pickupLeadMinutes[s.mode])]);
    } else if (s.flightKind === "arrival") {
      rows.push([t("summary.pickup"), t("summary.pickup.arrival")]);
    }
    if (s.mode === "shared" && !s.isOther) {
      const st = window.DS_stopFor(s.zone, s.route === "city-airport");
      if (st) rows.push([t("summary.stop"), `${st.n}. ${st.label}`]);
    }
    rows.push([t("summary.passengers"), String(s.adults)]);
    if (s.mode === "shared" && s.adults >= cfg.shared.groupFrom) rows.push([t("summary.group"), `${s.adults} × ${money(cfg.shared.groupPricePerAdult)}`]);
    if (q.vehicle) rows.push([t("summary.vehicle"), t(q.vehicle.labelKey).split(" (")[0]]);
    const lug = [`${s.large} ${t("summary.large")}`, `${s.cabin} ${t("summary.cabin")}`];
    if (s.special) lug.push(t("summary.special"));
    rows.push([t("summary.luggage"), lug.join(", ")]);
    if (q.extraBags) rows.push([t("summary.extraBags"), `${q.extraBags} × ${money(cfg.shared.extraBagPrice)}`]);
    if (s.hasReturn) rows.push([t("summary.return"), [s.returnDate, s.returnTime].filter(Boolean).join(", ") || "✓"]);

    const totalTxt = q.onRequest || q.total == null
      ? `<strong style="font-size:1.05rem">${t("summary.onRequest")}</strong>`
      : `<span>${q.isFrom ? t("summary.from") + " " : ""}<strong>${money(q.total)}</strong></span>`;

    const html = `
      <h3>${t("summary.title")}</h3>
      <dl>${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${escapeHtml(v)}</dd></div>`).join("")}</dl>
      <div class="total"><span>${t("summary.total")}</span>${totalTxt}</div>
      <p class="note">${q.note || t("summary.note")}</p>`;
    $("[data-summary]").innerHTML = html;

    // compact summary for step 2
    $("[data-summary-compact]").innerHTML = `
      <dl>
        <div><dt>${t("summary.route")}</dt><dd>${escapeHtml(s.routeLabel)}</dd></div>
        <div><dt>${t("summary.when")}</dt><dd>${escapeHtml([s.date, s.time].filter(Boolean).join(" "))}</dd></div>
      </dl>
      <div class="total"><span>${t("summary.total")}</span>${totalTxt}</div>`;

    // submit button label + payment availability
    const onRequest = q.onRequest || q.total == null;
    show($("[data-payment]"), !onRequest && online);
    show($("[data-pay-trust]"), !onRequest && (online || BookingService.isDemo()));
    const submitKey = onRequest ? "btn.submit.request" : (s.payment === "online" ? "btn.submit.online" : "btn.submit.driver");
    $("[data-submit]").textContent = t(submitKey);
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  // ---------- validation ----------
  function setError(input, msg) {
    const field = input.closest(".field") || input.closest(".check");
    if (!field) return;
    field.classList.toggle("has-error", !!msg);
    let el = field.querySelector(".field-error");
    if (msg) {
      if (!el) { el = document.createElement("p"); el.className = "field-error"; field.appendChild(el); }
      el.textContent = msg;
      input.setAttribute("aria-invalid", "true");
    } else {
      if (el) el.remove();
      input.removeAttribute("aria-invalid");
    }
  }

  function validateStep1(s) {
    const errs = [];
    const chk = (input, cond, msg) => { setError(input, cond ? null : msg); if (!cond) errs.push(input); };
    chk($("#f-date"), !!s.date && s.date >= isoToday, s.date ? t("error.past") : t("error.required"));
    chk($("#f-time"), !!s.time, t("error.required"));
    chk($("#f-flight"), s.flightKind === "none" || /^[A-Z0-9]{2}\s?\d{1,4}[A-Z]?$/.test(s.flight), t("error.flight"));
    const needsAddress = !(s.mode === "shared" && !s.isOther);
    chk($("#f-address"), !needsAddress || s.address.length > 2, t("error.required"));
    if (s.hasReturn) {
      chk($("#f-rdate"), !!s.returnDate && s.returnDate >= (s.date || isoToday), t("error.required"));
      chk($("#f-rtime"), !!s.returnTime, t("error.required"));
    } else {
      [$("#f-rdate"), $("#f-rtime")].forEach((i) => setError(i, null));
    }
    return errs;
  }

  function validateStep2(s) {
    const errs = [];
    const chk = (input, cond, msg) => { setError(input, cond ? null : msg); if (!cond) errs.push(input); };
    chk($("#f-name"), s.name.length > 1, t("error.required"));
    chk($("#f-phone"), /^\+?[\d\s()-]{7,}$/.test(s.phone), t("error.phone"));
    chk($("#f-email"), /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.email), t("error.email"));
    chk($('[name="terms"]'), s.terms, t("error.terms"));
    return errs;
  }

  // ---------- step navigation ----------
  function goTo(step) {
    $$("[data-step]").forEach((el) => { el.hidden = el.dataset.step !== String(step); });
    $$("[data-step-indicator]").forEach((li) => {
      const n = +li.dataset.stepIndicator;
      li.classList.toggle("is-active", String(n) === String(step));
      li.classList.toggle("is-done", step === "done" || n < step);
    });
    const card = document.getElementById("booking");
    if (card.getBoundingClientRect().top < 0) card.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function payloadOf(s, q) {
    return {
      createdAt: new Date().toISOString(),
      route: s.route, routeLabel: s.routeLabel, mode: s.mode,
      other: s.isOther ? { from: s.otherFrom, to: s.otherTo, reverse: s.otherReverse } : null,
      outbound: { date: s.date, time: s.time, timeType: s.flightKind, flight: s.flight || null },
      return: s.hasReturn ? { date: s.returnDate, time: s.returnTime, timeType: s.returnFlightKind, flight: s.returnFlight || null } : null,
      sharedStop: s.mode === "shared" && !s.isOther ? s.zone : null,
      sharedStopName: s.mode === "shared" && !s.isOther ? (window.DS_stopFor(s.zone, s.route === "city-airport") || {}).label || null : null,
      stayingAt: s.mode === "shared" && !s.isOther ? (($("#f-stay") || {}).value || "").trim() || null : null,
      address: s.address || null,
      passengers: { adults: s.adults },
      luggage: { large: s.large, cabin: s.cabin, special: s.special },
      vehicle: q.vehicle ? q.vehicle.id : null,
      price: { total: q.total, currency: cfg.currency, onRequest: q.onRequest || q.total == null, isFrom: !!q.isFrom },
      customer: { name: s.name, phone: s.phone, email: s.email, notes: s.notes },
      payment: q.onRequest ? "on-request" : s.payment,
      lang,
    };
  }

  // Seats are limited: ask the server before the guest types their details.
  const slot = document.createElement("p"); slot.className = "slot"; slot.setAttribute("role", "alert"); slot.hidden = true;
  $("[data-next]").before(slot);
  const reasonText = (r) => t(dict["slot." + r] ? "slot." + r : "error.submit");
  function legText(l) {
    if (l.stop) l = { ...l, stop: tx(l.stop) };      // the server answers with the English stop name
    if (l.type === "pickup") return l.from && l.from !== l.at ? t("leg.window", l) : t("leg.pickup", l);
    return t(l.type === "depart" ? "leg.depart" : "leg.landing", l);
  }

  $("[data-next]").addEventListener("click", async () => {
    const s = update();
    const errs = validateStep1(s);
    if (errs.length) { errs[0].focus(); return; }
    const next = $("[data-next]"); next.disabled = true; slot.hidden = true;
    let res; try { res = await BookingService.check(payloadOf(s, quote(s))); } catch (e) { res = { ok: false, reason: "error" }; }
    next.disabled = false;
    if (!res.ok) { slot.textContent = reasonText(res.reason); slot.hidden = false; slot.scrollIntoView({ block: "nearest" }); return; }
    if (res.legs.length) $("[data-summary-compact]").insertAdjacentHTML("beforeend", res.legs.map((l) => `<p class="note">${escapeHtml(legText(l))}</p>`).join(""));
    Analytics.track("booking_step_2", { route: s.route, mode: s.mode });
    goTo(2);
    $("#f-name").focus({ preventScroll: true });
  });
  $("[data-back]").addEventListener("click", () => goTo(1));
  $("[data-restart]").addEventListener("click", () => { form.reset(); $$("[data-counter] output").forEach((o) => { o.value = o.defaultValue || o.textContent; }); update(); goTo(1); });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const s = update();
    const errs = validateStep2(s);
    if (errs.length) { errs[0].focus(); return; }
    const q = quote(s);
    const payload = payloadOf(s, q);

    const btn = $("[data-submit]");
    const err = $("[data-form-error]");
    btn.disabled = true; err.hidden = true;
    try {
      const res = await BookingService.submit(payload);
      if (!res.ok) { err.textContent = reasonText(res.reason); err.hidden = false; return; }
      Analytics.track("booking_submitted", { route: s.route, mode: s.mode, value: q.total });
      if (res.checkoutUrl) { try { sessionStorage.setItem("ds_lang", lang); } catch (e) { /* private mode */ } window.location.href = res.checkoutUrl; return; }
      $("[data-done-text]").textContent = t(res.mailed || res.demo ? "done.text" : "done.text.nomail", { name: s.name.split(" ")[0], email: s.email }) + " " + (res.legs || []).map(legText).join(" ");
      $("[data-done-ref]").textContent = res.reference || "—";
      const demo = $("[data-done-demo]");
      demo.hidden = !res.demo; demo.textContent = t("done.demo");
      goTo("done");
      $('[data-step="done"]').focus();
    } catch (ex) {
      console.error(ex);
      err.textContent = t("error.submit"); err.hidden = false;
    } finally {
      btn.disabled = false;
    }
  });

  // ---------- live updates ----------
  form.addEventListener("input", update);
  form.addEventListener("change", (e) => {
    // Clear "other" route when a main tab is chosen and vice versa (radio group handles it).
    if (e.target.name === "flight" || e.target.name === "date") maybeLookupFlight();
    // Split / Montenegro are mostly private rides: switch to private when that route is picked.
    if (e.target.name === "route" && e.target.value === "other") $('input[name="mode"][value="private"]').checked = true;
    update();
  });
  $("#f-flight").addEventListener("blur", maybeLookupFlight);

  async function maybeLookupFlight() {
    const s = readState();
    if (!FlightService.isEnabled() || !s.flight || !s.date) return;
    const info = await FlightService.lookup(s.flight, s.date);
    if (info && info.scheduled && !$("#f-time").value) { $("#f-time").value = info.scheduled; update(); }
  }

  // ---------- public API (used by page sections) ----------
  window.BookingWidget = {
    setMode(mode) { const r = $(`input[name="mode"][value="${mode}"]`); if (r) { r.checked = true; update(); } },
    setDestination(id) {
      $('input[name="route"][value="other"]').checked = true;
      $("#f-to").value = id;
      update();
    },
    refresh: update,
  };

  update();
})();
