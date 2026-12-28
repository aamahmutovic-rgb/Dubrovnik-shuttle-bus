/**
 * BLOG WIDGETS – interactive maps, price calculator and charts inside blog articles.
 * Put a placeholder in an article (blog/posts.py) and this script fills it:
 *   <div data-widget="stops-map" data-stops="lapad-square,uvala-lapad"></div>
 *   <div data-widget="cost"></div>
 *   <div data-widget="drive-times"></div>
 *   <div data-widget="area-times" data-highlight="Lapad"></div>
 *   <div data-widget="arrival-steps"></div>
 * Prices come from BLOG_PRICES below (keep in sync with assets/js/config.js).
 */
(function () {
  const PRICES = { shared: 20, groupFrom: 3, group: 14, car: 45, van: 60, carMax: 3, vanMax: 8, sharedMax: 8 };
  const MAP = window.DS_MAP;
  const MAP_SRC = document.body.dataset.mapSrc || "../assets/img/map-dubrovnik.webp";
  const NS = "http://www.w3.org/2000/svg";
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const el = (name, attrs, parent) => {
    const n = document.createElementNS(NS, name);
    Object.entries(attrs || {}).forEach(([k, v]) => n.setAttribute(k, v));
    if (parent) parent.appendChild(n);
    return n;
  };

  // shared tooltip
  const tip = document.createElement("div");
  tip.className = "bw-tip"; tip.hidden = true; document.body.appendChild(tip);
  function showTip(html, x, y) {
    tip.innerHTML = html; tip.hidden = false;
    const r = tip.getBoundingClientRect();
    let left = x + 14, top = y - r.height - 10;
    if (left + r.width > window.innerWidth - 8) left = x - r.width - 14;
    if (top < 8) top = y + 18;
    tip.style.left = left + "px"; tip.style.top = top + "px";
  }
  const hideTip = () => (tip.hidden = true);
  const bindTip = (node, html) => {
    node.addEventListener("pointermove", (e) => showTip(html(), e.clientX, e.clientY));
    node.addEventListener("pointerleave", hideTip);
    node.addEventListener("focus", () => { const r = node.getBoundingClientRect(); showTip(html(), r.left + r.width / 2, r.top); });
    node.addEventListener("blur", hideTip);
  };

  // ---------- 1. Stops map (zoomed to the article's area) ----------
  function stopsMap(box) {
    if (!MAP) return;
    const ids = (box.dataset.stops || "").split(",").map((s) => s.trim()).filter(Boolean);
    const sel = ids.length ? MAP.stops.filter((s) => ids.includes(s.id)) : MAP.stops;
    const xs = sel.map((s) => s.x), ys = sel.map((s) => s.y);
    const pad = 130;
    let x0 = Math.max(0, Math.min(...xs) - pad), x1 = Math.min(MAP.w, Math.max(...xs) + pad);
    let y0 = Math.max(0, Math.min(...ys) - pad), y1 = Math.min(MAP.h, Math.max(...ys) + pad);
    // never zoom in too far
    const minW = 560;
    if (x1 - x0 < minW) { const c = (x0 + x1) / 2; x0 = Math.max(0, Math.min(MAP.w - minW, c - minW / 2)); x1 = x0 + minW; }
    // keep a 16:10 frame
    const want = 1.6, w = x1 - x0, h = y1 - y0;
    if (w / h < want) { const nw = Math.min(MAP.w, h * want); x0 = Math.max(0, Math.min(MAP.w - nw, x0 - (nw - w) / 2)); x1 = x0 + nw; }
    else { const nh = Math.min(MAP.h, w / want); y0 = Math.max(0, Math.min(MAP.h - nh, y0 - (nh - h) / 2)); y1 = y0 + nh; }
    const k = (x1 - x0) / 520; // marker scale so markers look the same at any zoom

    box.classList.add("bw", "bw-map");
    box.innerHTML = `<p class="bw-title">${esc(box.dataset.title || "Our shared van stops in this area")}</p>
      <div class="bw-map-frame"></div>
      <div class="bw-map-info" aria-live="polite"><p class="bw-hint">Tap a numbered stop to see what is nearby.</p></div>
      <div class="bw-chips"></div>
      <p class="bw-src">Map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors</p>`;
    const svg = el("svg", { viewBox: `${x0} ${y0} ${x1 - x0} ${y1 - y0}`, role: "img", "aria-label": "Map of shared van stops" });
    box.querySelector(".bw-map-frame").appendChild(svg);
    el("image", { href: MAP_SRC, x: 0, y: 0, width: MAP.w, height: MAP.h }, svg);
    el("polyline", { points: MAP.route, class: "bw-route-c", "stroke-width": 9 * k }, svg);
    el("polyline", { points: MAP.route, class: "bw-route", "stroke-width": 5 * k }, svg);
    const info = box.querySelector(".bw-map-info"), chips = box.querySelector(".bw-chips");
    const select = (id) => {
      const s = MAP.stops.find((x) => x.id === id);
      box.querySelectorAll("[data-sid]").forEach((n) => n.classList.toggle("is-on", n.dataset.sid === id));
      info.innerHTML = `<span class="bw-n">${s.n}</span><div><strong>${esc(s.label)}</strong><span>${esc(s.near || "")}</span></div>`;
    };
    MAP.stops.forEach((s) => {
      const inView = s.x > x0 && s.x < x1 && s.y > y0 && s.y < y1;
      if (!inView) return;
      const main = ids.length === 0 || ids.includes(s.id);
      const g = el("g", { class: "bw-stop" + (main ? "" : " is-dim"), "data-sid": s.id, transform: `translate(${s.x} ${s.y}) scale(${k})`, tabindex: 0, role: "button", "aria-label": `Stop ${s.n}: ${s.label}` }, svg);
      el("circle", { r: 26, class: "bw-hit" }, g);
      el("circle", { r: 15 }, g);
      const t = el("text", { "text-anchor": "middle", dy: "0.36em" }, g); t.textContent = s.n;
      g.addEventListener("click", () => select(s.id));
      g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(s.id); } });
      if (main) {
        const b = document.createElement("button");
        b.type = "button"; b.dataset.sid = s.id; b.innerHTML = `<span class="bw-n">${s.n}</span>${esc(s.label)}`;
        b.addEventListener("click", () => select(s.id));
        chips.appendChild(b);
      }
    });
    if (sel[0]) select(sel[0].id);
  }

  // ---------- 2. Price calculator: shared vs private by group size ----------
  function cost(box) {
    box.classList.add("bw", "bw-cost");
    box.innerHTML = `<p class="bw-title">Shared or private? Compare the price for your group</p>
      <label class="bw-slider"><span>Travellers: <strong data-n>2</strong></span>
        <input type="range" min="1" max="8" value="2" step="1" aria-label="Number of travellers"></label>
      <div class="bw-bars" role="list"></div>
      <p class="bw-verdict" aria-live="polite"></p>
      <details class="bw-table"><summary>Show as a table</summary><table><thead><tr><th>Travellers</th><th>Shared van</th><th>Private car</th><th>Private minivan</th></tr></thead><tbody></tbody></table></details>
      <p class="bw-src">One way, airport ↔ Dubrovnik. Shared €${PRICES.shared} per person, or €${PRICES.group} each for ${PRICES.groupFrom} or more; private car €${PRICES.car} (up to ${PRICES.carMax}); minivan from €${PRICES.van} (up to ${PRICES.vanMax}).</p>`;
    const range = box.querySelector("input"), bars = box.querySelector(".bw-bars"), verdict = box.querySelector(".bw-verdict");
    const opts = (n) => [
      { id: "shared", name: "Shared van", total: (n >= PRICES.groupFrom ? PRICES.group : PRICES.shared) * n, ok: n <= PRICES.sharedMax },
      { id: "car", name: "Private car", total: PRICES.car, ok: n <= PRICES.carMax },
      { id: "van", name: "Private minivan", total: PRICES.van, ok: n <= PRICES.vanMax },
    ];
    const maxTotal = PRICES.group * 8;
    box.querySelector("tbody").innerHTML = Array.from({ length: 8 }, (_, i) => {
      const o = opts(i + 1);
      return `<tr><td>${i + 1}</td>${o.map((x) => `<td>${x.ok ? "€" + x.total : "—"}</td>`).join("")}</tr>`;
    }).join("");
    function render() {
      const n = +range.value;
      box.querySelector("[data-n]").textContent = n;
      const o = opts(n), ok = o.filter((x) => x.ok), best = ok.reduce((a, b) => (b.total < a.total ? b : a));
      bars.innerHTML = o.map((x) => `
        <div class="bw-bar${x.ok ? "" : " is-na"}${x.id === best.id ? " is-best" : ""}" role="listitem" tabindex="0" data-id="${x.id}">
          <span class="bw-bar-name">${x.name}</span>
          <span class="bw-bar-track"><span class="bw-bar-fill" style="width:${x.ok ? Math.max(4, (x.total / maxTotal) * 100) : 0}%"></span></span>
          <span class="bw-bar-val">${x.ok ? "€" + x.total : "Too small"}</span>
        </div>`).join("");
      bars.querySelectorAll(".bw-bar").forEach((b) => {
        const x = o.find((q) => q.id === b.dataset.id);
        bindTip(b, () => x.ok ? `<strong>${x.name}</strong><br>€${x.total} in total<br>€${(x.total / n).toFixed(2).replace(".00", "")} per person` : `<strong>${x.name}</strong><br>Not enough seats for ${n}`);
      });
      verdict.innerHTML = `Best value for ${n} ${n === 1 ? "traveller" : "travellers"}: <strong>${best.name}</strong>, €${best.total} in total (€${(best.total / n).toFixed(2).replace(".00", "")} per person).`;
    }
    range.addEventListener("input", render);
    render();
  }

  // ---------- 3. Horizontal bar charts (drive times) ----------
  function hbars(box, title, rows, unit, note) {
    box.classList.add("bw", "bw-hbars");
    const max = Math.max(...rows.map((r) => r.v));
    box.innerHTML = `<p class="bw-title">${title}</p><div class="bw-bars" role="list">${rows.map((r, i) => `
      <div class="bw-bar${r.hl ? " is-best" : ""}" role="listitem" tabindex="0" data-i="${i}">
        <span class="bw-bar-name">${esc(r.name)}</span>
        <span class="bw-bar-track"><span class="bw-bar-fill" style="width:${(r.v / max) * 100}%"></span></span>
        <span class="bw-bar-val">${esc(r.label)}</span>
      </div>`).join("")}</div>${note ? `<p class="bw-src">${note}</p>` : ""}`;
    box.querySelectorAll(".bw-bar").forEach((b) => { const r = rows[+b.dataset.i]; bindTip(b, () => r.tip); });
  }
  function driveTimes(box) {
    const rows = [
      { name: "Herceg Novi (ME)", v: 60, label: "≈ 1 h", price: 160 },
      { name: "Kotor (ME)", v: 105, label: "≈ 1 h 45", price: 180 },
      { name: "Budva (ME)", v: 135, label: "≈ 2 h 15", price: 250 },
      { name: "Split (HR)", v: 240, label: "≈ 4 h", price: 380 },
    ].map((r) => ({ ...r, hl: box.dataset.highlight && r.name.startsWith(box.dataset.highlight), tip: `<strong>${r.name}</strong><br>Drive ${r.label}<br>Private car €${r.price}` }));
    hbars(box, "Driving time from Dubrovnik", rows, "min", "Typical times without long border queues. Prices per private car (up to 3 passengers), one way.");
  }
  function areaTimes(box) {
    const rows = [
      { name: "Old Town (Pile)", v: 30, label: "≈ 30 min" },
      { name: "Gruž Port", v: 35, label: "≈ 35 min" },
      { name: "Lapad", v: 38, label: "≈ 35–40 min" },
      { name: "Babin Kuk", v: 40, label: "≈ 40 min" },
    ].map((r) => ({ ...r, hl: box.dataset.highlight && r.name.startsWith(box.dataset.highlight), tip: `<strong>${r.name}</strong><br>${r.label} from the airport<br>Shared van €${PRICES.shared} pp · Car €${PRICES.car}` }));
    hbars(box, "Drive from Dubrovnik Airport", rows, "min", "Without traffic. Allow more in July and August.");
  }

  // ---------- 4. Arrival steps (click through) ----------
  function arrivalSteps(box) {
    const steps = [
      { t: "Landing", d: "We already track your flight number and see the real landing time." },
      { t: "Passport control", d: "Only for flights from outside the Schengen area (e.g. UK, Ireland). Can take a while at busy times." },
      { t: "Baggage claim", d: "Collect your bags. The lost-and-found desk is in the same hall." },
      { t: "Meet your driver", d: "In the arrivals hall: a sign with your name (private) or our logo (shared van). You have the driver's number on WhatsApp." },
      { t: "On the way", d: "About 30 minutes to the Old Town, 35–40 minutes to Lapad, Babin Kuk or Gruž." },
    ];
    box.classList.add("bw", "bw-steps");
    box.innerHTML = `<p class="bw-title">Your first hour in Dubrovnik, step by step</p>
      <ol class="bw-step-list">${steps.map((s, i) => `<li><button type="button" data-i="${i}"><span class="bw-n">${i + 1}</span><span>${s.t}</span></button></li>`).join("")}</ol>
      <div class="bw-step-body" aria-live="polite"></div>
      <div class="bw-step-nav"><button type="button" data-prev>← Back</button><button type="button" data-next>Next →</button></div>`;
    let cur = 0;
    const body = box.querySelector(".bw-step-body");
    const go = (i) => {
      cur = Math.max(0, Math.min(steps.length - 1, i));
      box.querySelectorAll(".bw-step-list button").forEach((b, j) => { b.classList.toggle("is-on", j === cur); b.classList.toggle("is-done", j < cur); });
      body.innerHTML = `<strong>${cur + 1}. ${steps[cur].t}</strong><p>${steps[cur].d}</p>`;
    };
    box.querySelectorAll(".bw-step-list button").forEach((b) => b.addEventListener("click", () => go(+b.dataset.i)));
    box.querySelector("[data-prev]").addEventListener("click", () => go(cur - 1));
    box.querySelector("[data-next]").addEventListener("click", () => go(cur + 1));
    go(0);
  }

  const W = { "stops-map": stopsMap, cost, "drive-times": driveTimes, "area-times": areaTimes, "arrival-steps": arrivalSteps };
  document.querySelectorAll("[data-widget]").forEach((box) => { const f = W[box.dataset.widget]; if (f) f(box); });
})();
