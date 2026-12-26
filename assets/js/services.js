/**
 * SERVICES – integration points (backend / APIs)
 * ---------------------------------------------------------------
 * Each service has one job and a stable interface, so you can swap the
 * implementation (own backend, booking platform, Stripe, flight API…)
 * without touching the widget. With empty endpoints in config.js they
 * run in DEMO mode and never send data anywhere.
 */
(function () {
  const cfg = window.SITE_CONFIG;

  /** Flight status lookup. Return { scheduled: "HH:MM", status, airline } or null. */
  const FlightService = {
    isEnabled: () => Boolean(cfg.api.flightLookupEndpoint),
    async lookup(flightNumber, date) {
      if (!this.isEnabled() || !flightNumber) return null;
      const url = cfg.api.flightLookupEndpoint
        .replace("{flight}", encodeURIComponent(flightNumber))
        .replace("{date}", encodeURIComponent(date || ""));
      try {
        const res = await fetch(url, { headers: { Accept: "application/json" } });
        if (!res.ok) return null;
        return await res.json();
      } catch (e) {
        console.warn("[FlightService]", e);
        return null;
      }
    },
  };

  /** Booking submission. Must resolve to { ok: true, reference } or throw. */
  const BookingService = {
    isDemo: () => !cfg.api.base,
    async submit(payload) {
      if (this.isDemo()) {
        console.info("[BookingService] DEMO payload:", payload);
        await new Promise((r) => setTimeout(r, 700));
        return { ok: true, reference: "DBV-" + Math.random().toString(36).slice(2, 8).toUpperCase(), demo: true };
      }
      return this.post("book", payload);
    },
    /** Is there a seat / vehicle for this trip? { ok, legs, reason } */
    async check(payload) { return this.isDemo() ? { ok: true, legs: [] } : this.post("check", payload); },
    async post(what, payload) {
      const res = await fetch(cfg.api.base + "?do=" + what, { method: "POST", headers: cfg.api.headers(), body: JSON.stringify(payload) });
      return res.json();
    },
  };

  /** Card payment exists only when the server has a Stripe key. The booking answer then carries checkoutUrl. */
  const PaymentService = {
    async isEnabled() {
      if (!cfg.api.base) return false;
      try { return Boolean((await (await fetch(cfg.api.base + "?do=status", { headers: cfg.api.headers() })).json()).online); } catch (e) { return false; }
    },
  };

  /** Optional analytics hook. PLACEHOLDER: connect GA4 / Meta Pixel / Plausible here. */
  const Analytics = {
    track(event, data) {
      if (window.dataLayer) window.dataLayer.push({ event, ...data });
    },
  };

  window.Services = { FlightService, BookingService, PaymentService, Analytics };
})();
