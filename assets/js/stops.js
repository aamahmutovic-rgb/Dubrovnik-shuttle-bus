/**
 * SHARED VAN STOPS – map of the loop + "Where are you staying?" → nearest stop.
 *
 * Data: assets/js/map-data.js (stops + route line, pixel positions on the map image)
 *       assets/js/places.js   (areas, hotels, streets with coordinates)
 * Optional: SITE_CONFIG.api.geocodeEndpoint – a URL that takes ?q=<text> and returns
 *       [{ name, lat, lon }]. Use it in production to look up any address (e.g. a proxy to
 *       Google Places or Nominatim). Without it, only the built-in places list is searched.
 */
(function () {
  const cfg = window.SITE_CONFIG;
  const MAP = window.DS_MAP;
  const PLACES = window.DS_PLACES || [];
  const { t } = window.BookingI18n;
  if (!MAP) return;
  const SVGNS = "http://www.w3.org/2000/svg";
  const tpl = (k, vars) => t(k).replace(/\{(\w+)\}/g, (_, v) => vars[v]);
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // ---------- geometry ----------
  function meters(aLat, aLon, bLat, bLon) {
    const R = 6371000, r = Math.PI / 180;
    const dLat = (bLat - aLat) * r, dLon = (bLon - aLon) * r;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  const toAirport = () => { const r = document.querySelector('input[name="route"]:checked'); return !!r && r.value === "city-airport"; };
  function nearestStop(lat, lon, dirToAirport = toAirport()) {
    let best = null;
    MAP.stops.forEach((s0) => {
      const s = window.DS_stopFor(s0.id, dirToAirport);
      const d = meters(lat, lon, s.lat, s.lon);
      if (!best || d < best.d) best = { stop: s, d };
    });
    return best;
  }
  // lat/lon → map pixel (linear fit from the stop positions; good enough at city scale)
  const fit = (() => {
    const s = MAP.stops, a = s[0], b = s.reduce((m, x) => (Math.abs(x.lon - a.lon) > Math.abs(m.lon - a.lon) ? x : m), s[1]);
    const c = s.reduce((m, x) => (Math.abs(x.lat - a.lat) > Math.abs(m.lat - a.lat) ? x : m), s[1]);
    const kx = (b.x - a.x) / (b.lon - a.lon), ky = (c.y - a.y) / (c.lat - a.lat);
    return (lat, lon) => ({ x: a.x + (lon - a.lon) * kx, y: a.y + (lat - a.lat) * ky });
  })();

  // ---------- map ----------
  const fig = document.querySelector("[data-stops-map]");
  const svg = fig && fig.querySelector(".stops-svg");
  const listEl = document.querySelector("[data-stops-list]");
  let you = null;

  function drawMap() {
    if (!svg) return;
    const el = (name, attrs, parent = svg) => {
      const n = document.createElementNS(SVGNS, name);
      Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v));
      parent.appendChild(n);
      return n;
    };
    el("polyline", { points: MAP.route, class: "route-casing" });
    el("polyline", { points: MAP.route, class: "route-line" });
    you = el("g", { class: "you", hidden: "" });
    el("line", { class: "you-link", x1: 0, y1: 0, x2: 0, y2: 0 }, you);
    el("circle", { class: "you-dot", r: 11 }, you);
    MAP.stops.filter((s) => s.pickup).forEach((s) => {
      const g = el("g", { class: "stop-alt", "data-stop-alt": s.id, transform: `translate(${s.pickup.x} ${s.pickup.y})` });
      el("rect", { x: -21, y: -21, width: 42, height: 42, rx: 6 }, g);
      const tx = el("text", { "text-anchor": "middle", dy: "0.36em" }, g);
      tx.textContent = s.n + "↑";
    });
    MAP.stops.forEach((s) => {
      const g = el("g", { class: "stop", "data-stop": s.id, transform: `translate(${s.x} ${s.y})` });
      el("circle", { r: 22 }, g);
      const tx = el("text", { "text-anchor": "middle", dy: "0.36em" }, g);
      tx.textContent = s.n;
    });
  }

  function renderList() {
    if (!listEl) return;
    listEl.innerHTML = MAP.stops.map((s) => `
      <li data-stop="${s.id}">
        <button type="button" class="stop-item">
          <span class="stop-n">${s.n}</span>
          <span class="stop-txt"><strong>${esc(s.label)}</strong>${s.near ? `<small>${esc(s.near)}</small>` : ""}${s.pickup ? `<span class="stop-alt-note">${s.n}↑ ${tpl("stops.toAirport", { name: esc(s.pickup.label) })}</span>` : ""}</span>
        </button>
      </li>`).join("");
    listEl.addEventListener("click", (e) => {
      const li = e.target.closest("[data-stop]");
      if (!li) return;
      highlight(li.dataset.stop);
    });
  }

  function highlight(id, place) {
    const alt = toAirport() && MAP.stops.some((x) => x.id === id && x.pickup);
    document.querySelectorAll("[data-stop]").forEach((n) => n.classList.toggle("is-active", !alt && n.dataset.stop === id));
    document.querySelectorAll("[data-stop-alt]").forEach((n) => n.classList.toggle("is-active", alt && n.dataset.stopAlt === id));
    if (alt) { const li = listEl && listEl.querySelector(`li[data-stop="${id}"]`); if (li) li.classList.add("is-active"); }
    if (!you) return;
    if (place) {
      const p = fit(place.lat, place.lon), s = window.DS_stopFor(id, toAirport());
      const inside = p.x > -40 && p.y > -40 && p.x < MAP.w + 40 && p.y < MAP.h + 40;
      if (inside && s) {
        you.querySelector(".you-dot").setAttribute("cx", p.x);
        you.querySelector(".you-dot").setAttribute("cy", p.y);
        const l = you.querySelector(".you-link");
        l.setAttribute("x1", p.x); l.setAttribute("y1", p.y); l.setAttribute("x2", s.x); l.setAttribute("y2", s.y);
        you.removeAttribute("hidden");
        return;
      }
    }
    you.setAttribute("hidden", "");
  }

  drawMap();
  renderList();

  // ---------- "Where are you staying?" ----------
  const input = document.getElementById("f-stay");
  const box = document.getElementById("stay-list");
  const out = document.querySelector("[data-stay-out]");
  const zone = document.getElementById("f-zone");
  const locateBtn = document.querySelector("[data-locate]");
  if (!input || !zone) return;

  const ph = input.dataset.i18nPlaceholder;
  if (ph) input.placeholder = t(ph);
  const fold = (x) => x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/ł/g, "l").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  const index = PLACES.map((p) => { const name = p[3] === "a" ? tx(p[0]) : p[0]; return { name, lat: p[1], lon: p[2], type: p[3], key: fold(name === p[0] ? name : name + " " + p[0]) }; });
  const TYPE_ORDER = { a: 0, h: 1, s: 2 };

  function search(q) {
    const f = fold(q);
    if (f.length < 2) return [];
    const words = f.split(" ");
    return index
      .map((p) => {
        if (!words.every((w) => p.key.includes(w))) return null;
        const score = (p.key.startsWith(f) ? 0 : p.key.split(" ").some((w) => w.startsWith(words[0])) ? 1 : 2) * 3 + TYPE_ORDER[p.type];
        return { p, score };
      })
      .filter(Boolean)
      .sort((a, b) => a.score - b.score || a.p.name.length - b.p.name.length)
      .slice(0, 7)
      .map((x) => x.p);
  }

  let items = [], active = -1, remoteTimer = null;
  const TYPE_LABEL = { a: tx("Area"), h: tx("Stay"), s: tx("Street"), r: tx("Address") };

  function openList(list) {
    items = list; active = -1;
    if (!list.length) { box.hidden = true; input.setAttribute("aria-expanded", "false"); return; }
    box.innerHTML = list.map((p, i) => `<li role="option" id="stay-opt-${i}" data-i="${i}"><span>${esc(p.name)}</span><small>${TYPE_LABEL[p.type] || ""}</small></li>`).join("");
    box.hidden = false;
    input.setAttribute("aria-expanded", "true");
  }
  function closeList() { box.hidden = true; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); }
  function move(d) {
    if (box.hidden || !items.length) return;
    active = (active + d + items.length) % items.length;
    box.querySelectorAll("li").forEach((li, i) => li.classList.toggle("is-active", i === active));
    input.setAttribute("aria-activedescendant", "stay-opt-" + active);
  }

  let lastPlace = null;
  function choose(place) {
    lastPlace = place;
    closeList();
    input.value = place.name;
    const n = nearestStop(place.lat, place.lon);
    zone.value = n.stop.id;
    zone.dispatchEvent(new Event("change", { bubbles: true }));
    const m = Math.round(n.d * 1.25 / 10) * 10; // walking ≈ 1.25 × straight line
    const min = Math.max(1, Math.round(m / cfg.walkMetersPerMinute));
    const far = n.d > cfg.sharedStopWarnMeters;
    out.innerHTML = `
      <div class="nearest${far ? " is-far" : ""}">
        <span class="stop-n">${n.stop.n}</span>
        <div>
          <p class="nearest-k">${t("stay.nearest")}</p>
          <p class="nearest-v"><strong>${esc(n.stop.label)}</strong> <span>${tpl("stay.walk", { m, min })}</span></p>
          ${n.stop.alt ? `<p class="nearest-v"><span>${t("stay.pickupNote")}</span></p>` : ""}
          ${far ? `<p class="nearest-warn">${tpl("stay.far", { km: (cfg.sharedStopWarnMeters / 1000).toLocaleString(cfg.locale) })}</p>` : ""}
          <a href="#stops" class="nearest-map">${t("stay.seeMap")}</a>
        </div>
      </div>`;
    highlight(n.stop.id, place);
  }

  input.addEventListener("input", () => {
    const q = input.value;
    const local = search(q);
    openList(local);
    clearTimeout(remoteTimer);
    const ep = cfg.api && cfg.api.geocodeEndpoint;
    if (ep && fold(q).length >= 4) {
      remoteTimer = setTimeout(async () => {
        try {
          const r = await fetch(ep + (ep.includes("?") ? "&" : "?") + "q=" + encodeURIComponent(q));
          const extra = (await r.json()).slice(0, 5).map((x) => ({ name: x.name, lat: +x.lat, lon: +x.lon, type: "r" }));
          if (input.value === q) openList(search(q).concat(extra).slice(0, 8));
        } catch (_) { /* keep local results */ }
      }, 350);
    }
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); move(1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
    else if (e.key === "Enter" && !box.hidden) {
      e.preventDefault();
      choose(items[active >= 0 ? active : 0]);
    } else if (e.key === "Escape") closeList();
  });
  input.addEventListener("blur", () => setTimeout(() => {
    closeList();
    const q = input.value.trim();
    if (q && !index.some((p) => p.name === q) && !out.querySelector(".nearest")) {
      const hit = search(q)[0];
      if (hit && fold(hit.name) === fold(q)) choose(hit);
      else out.innerHTML = `<p class="hint">${t("stay.noMatch")}</p>`;
    }
  }, 150));
  input.addEventListener("focus", () => { if (input.value) openList(search(input.value)); });
  box.addEventListener("mousedown", (e) => e.preventDefault());
  box.addEventListener("click", (e) => {
    const li = e.target.closest("[data-i]");
    if (li) choose(items[+li.dataset.i]);
  });
  // changing the text after a choice clears the old result
  input.addEventListener("input", () => { if (out.querySelector(".nearest")) out.innerHTML = `<p class="hint">${t("stay.hint")}</p>`; });
  // direction change: Old Town pickup towards the airport is at a different stop
  document.querySelectorAll('input[name="route"]').forEach((r) => r.addEventListener("change", () => {
    if (lastPlace && out.querySelector(".nearest")) choose(lastPlace); else if (zone.value) highlight(zone.value);
  }));
  // manual stop change keeps map in sync
  zone.addEventListener("change", (e) => { if (e.isTrusted) highlight(zone.value); });

  if (locateBtn) {
    if (!("geolocation" in navigator)) locateBtn.hidden = true;
    locateBtn.addEventListener("click", () => {
      const label = locateBtn.querySelector("span");
      label.textContent = t("stay.locating");
      navigator.geolocation.getCurrentPosition(
        (pos) => { label.textContent = t("stay.locate"); choose({ name: t("stay.myLocation"), lat: pos.coords.latitude, lon: pos.coords.longitude }); },
        () => { label.textContent = t("stay.locate"); out.innerHTML = `<p class="hint">${t("stay.locateFail")}</p>`; },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
      );
    });
  }

  // "Use this stop" from the list on the page fills the widget too
  if (listEl) listEl.addEventListener("click", (e) => {
    const li = e.target.closest("[data-stop]");
    if (!li) return;
    zone.value = li.dataset.stop;
    zone.dispatchEvent(new Event("change", { bubbles: true }));
  });

  window.SharedStops = { nearestStop, search, choose };
})();
