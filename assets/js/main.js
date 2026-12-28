/**
 * PAGE GLUE – contact links, navigation, translations, section ↔ widget wiring.
 */
(function () {
  const cfg = window.SITE_CONFIG;
  const { t, money } = window.BookingI18n;

  // ---- Static copy translation (only when a non-English dictionary is loaded) ----
  const lang = (document.documentElement.lang || "en").slice(0, 2);
  if (lang !== "en" && window.I18N[lang]) {
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const v = window.I18N[lang][el.dataset.i18n];
      if (v != null) el.textContent = v;
    });
  }

  // ---- Brand + contact placeholders from config ----
  document.querySelectorAll("[data-brand-name]").forEach((el) => (el.textContent = cfg.brand.name));
  document.querySelectorAll("[data-contact]").forEach((el) => (el.textContent = cfg.contact[el.dataset.contact]));
  const wa = `https://wa.me/${cfg.contact.whatsapp}?text=${encodeURIComponent(t("wa.general"))}`;
  document.querySelectorAll("[data-wa-link]").forEach((a) => (a.href = wa));
  document.querySelectorAll("[data-tel-link]").forEach((a) => (a.href = "tel:" + cfg.contact.phoneLink));
  document.querySelectorAll("[data-mail-link]").forEach((a) => (a.href = "mailto:" + cfg.contact.email));
  document.querySelectorAll("[data-map-link]").forEach((a) => (a.href = cfg.contact.mapUrl));
  document.querySelectorAll("[data-year]").forEach((el) => (el.textContent = new Date().getFullYear()));

  // ---- "from" prices in the comparison cards ----
  const priceShared = document.querySelector('[data-price="shared"]');
  if (priceShared) priceShared.textContent = money(cfg.shared.pricePerAdult);
  const pricePrivate = document.querySelector('[data-price="private"]');
  if (pricePrivate) pricePrivate.textContent = money(Math.min(...cfg.vehicles.map((v) => v.price.city).filter((p) => p != null)));

  // ---- Rates table + vehicle cards (built from config, so prices stay in one place) ----
  const tpl = (k, vars) => t(k).replace(/\{(\w+)\}/g, (_, v) => vars[v]);
  const sh = cfg.shared;
  const photo = (id) => (cfg.vehiclePhotos || {})[id];
  const services = [
    { mode: "shared", id: "shared", name: t("svc.shared"), pax: t("svc.paxShared"), paxNum: "1–" + sh.maxPassengers, bags: t("svc.bagsShared"),
      price: money(sh.pricePerAdult), per: t("svc.perPerson"), note: tpl("svc.group", { n: sh.groupFrom, price: money(sh.groupPricePerAdult) }), desc: t("svc.desc.shared"), tag: t("svc.tag.shared"),
      feats: ["svc.f.sharedRide", "svc.f.stops", "svc.f.cancel"], art: "van", img: photo("shared") || photo("van") },
    ...cfg.vehicles.map((v, i) => ({ mode: "private", id: v.id, name: t("svc." + v.id), pax: tpl("svc.pax", { n: v.maxPax }),
      paxNum: (i ? cfg.vehicles[i - 1].maxPax + 1 : 1) + "–" + v.maxPax, bags: tpl("svc.bags", { n: v.maxBags }),
      price: v.price.city == null ? null : money(v.price.city), from: !!v.priceFrom, per: t("svc.perVehicle"), desc: t("svc.desc." + v.id),
      feats: ["svc.f.door", "svc.f.meet", "svc.f.wait", "svc.f.cancel"], art: v.id === "bus" ? "minibus" : v.id, img: photo(v.id) })),
  ];
  const priceHtml = (s) => s.price == null ? `<strong>${t("svc.onRequest")}</strong>` : `${s.from ? t("summary.from") + " " : ""}<strong>${s.price}</strong> <span class="fare-per">${s.per}</span>${s.note ? `<br><span class="fare-per">${s.note}</span>` : ""}`;
  const rates = document.querySelector("[data-rates-list]");
  if (rates) rates.innerHTML = services.map((s) => `
      <tr>
        <th scope="row">${s.name}</th>
        <td>${s.paxNum}<span class="m-only"> ${t("rates.pax")}</span></td>
        <td class="fare-price">${priceHtml(s)}</td>
        <td class="fare-action"><a href="#booking" class="btn btn-outline btn-sm" data-preset-mode="${s.mode}">${t("routes.book")}</a></td>
      </tr>`).join("");
  const ART = {
    car: '<path class="b" d="M14 70c0-8 4-13 12-15l20-4 18-17c4-4 9-6 15-6h58c7 0 12 2 17 6l20 17 30 6c7 1 11 6 11 13v8H14z"/><path class="w" d="M70 34h36v19H54zM112 34h32c4 0 7 1 10 4l15 15h-57z"/>',
    van: '<path class="b" d="M10 76V36c0-9 6-15 15-15h150c8 0 13 3 18 9l20 24 13 4c4 1 6 5 6 9v9H10z"/><path class="w" d="M22 32h40v20H22zM70 32h44v20H70zM122 32h46c4 0 6 1 9 4l14 16h-69z"/>',
    minibus: '<path class="b" d="M6 76V28c0-8 5-12 13-12h192c8 0 12 4 15 11l6 22v27H6z"/><path class="w" d="M16 26h34v22H16zM56 26h34v22H56zM96 26h34v22H96zM136 26h34v22h-34zM176 26h34c5 0 8 2 10 7l4 15h-48z"/>',
  };
  const wheels = '<circle class="t" cx="58" cy="78" r="14"/><circle class="h" cx="58" cy="78" r="6"/><circle class="t" cx="190" cy="78" r="14"/><circle class="h" cx="190" cy="78" r="6"/>';
  const grid = document.querySelector("[data-vehicles-list]");
  if (grid) grid.innerHTML = services.map((s) => `
      <article class="vehicle">
        ${s.img
          ? `<div class="vehicle-photo"><img src="${s.img}" alt="${s.name}" loading="lazy" width="600" height="400"></div>`
          : `<div class="vehicle-art"><svg viewBox="0 0 250 96" aria-hidden="true">${ART[s.art]}${wheels}</svg></div>`}
        <div class="vehicle-body">
          ${s.tag ? `<span class="vehicle-tag">${s.tag}</span>` : ""}
          <h3>${s.name}</h3>
          <p class="vehicle-desc">${s.desc}</p>
          <p class="vehicle-cap"><span><svg class="i" aria-hidden="true"><use href="#i-users"/></svg>${s.pax}</span><span><svg class="i" aria-hidden="true"><use href="#i-bag"/></svg>${s.bags}</span></p>
          <ul class="ticks">${s.feats.map((f) => `<li>${t(f)}</li>`).join("")}</ul>
          <div class="vehicle-foot">
            <p class="vehicle-price">${s.price == null ? `<strong>${t("svc.onRequest")}</strong>` : `${t("summary.from")} <strong>${s.price}</strong> <span>${s.per}</span>`}</p>
            <a href="#booking" class="btn btn-primary btn-sm" data-preset-mode="${s.mode}">${t("routes.book")}</a>
          </div>
        </div>
      </article>`).join("");

  // ---- Other routes list (click = preselect in widget) ----
  const list = document.querySelector("[data-routes-list]");
  if (list) {
    list.innerHTML = cfg.otherDestinations.map((d) => `
      <tr>
        <th scope="row">${d.label} <span class="fare-country">${d.country === "ME" ? "Montenegro" : "Croatia"}</span></th>
        <td>${d.duration}</td>
        <td class="fare-price"><strong>${money(d.priceFrom.car)}</strong></td>
        <td class="fare-action"><button type="button" class="btn btn-outline btn-sm" data-dest="${d.id}">${t("routes.book")}</button></td>
      </tr>`).join("");
    list.addEventListener("click", (e) => {
      const b = e.target.closest("[data-dest]");
      if (!b) return;
      window.BookingWidget.setMode("private");
      window.BookingWidget.setDestination(b.dataset.dest);
      document.getElementById("booking").scrollIntoView({ behavior: "smooth" });
    });
  }

  // ---- Compare card CTAs preset the transfer type ----
  document.querySelectorAll("[data-preset-mode]").forEach((a) =>
    a.addEventListener("click", () => window.BookingWidget.setMode(a.dataset.presetMode)));

  // ---- Mobile nav ----
  const toggle = document.querySelector(".nav-toggle");
  const mnav = document.getElementById("mobile-nav");
  if (toggle && mnav) {
    toggle.addEventListener("click", () => {
      const open = toggle.getAttribute("aria-expanded") === "true";
      toggle.setAttribute("aria-expanded", String(!open));
      mnav.hidden = open;
    });
    mnav.addEventListener("click", (e) => { if (e.target.tagName === "A") { mnav.hidden = true; toggle.setAttribute("aria-expanded", "false"); } });
  }

  // ---- Sticky mobile CTA: show once the booking card is out of view ----
  const sticky = document.querySelector("[data-sticky-cta]");
  const card = document.getElementById("booking");
  if (sticky && card && "IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => sticky.classList.toggle("is-visible", !entry.isIntersecting), { threshold: 0 }).observe(card);
  }

  // ---- PLACEHOLDER legal links ----
  const links = { terms: "#", privacy: "#", cookies: "#", imprint: "#" }; // PLACEHOLDER URLs
  document.querySelectorAll("[data-link]").forEach((a) => (a.href = links[a.dataset.link] || "#"));
})();
