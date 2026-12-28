/**
 * SITE CONFIG
 * ---------------------------------------------------------------
 * Everything business-specific lives here: contact details, prices,
 * routes, pickup zones and API endpoints. Edit this file first.
 * All values marked PLACEHOLDER must be replaced before launch.
 */
window.SITE_CONFIG = {
  brand: {
    name: "Dubrovnik Shuttle",            // PLACEHOLDER brand name
  },

  contact: {
    phoneDisplay: "+385 91 909 4947",
    phoneLink: "+385919094947",           // (digits only, with country code)
    whatsapp: "385919094947",             // (digits only, no +)
    email: "reservations@dubrovnik-shuttle-bus.com",
    address: "Dubrovnik, Croatia",        // PLACEHOLDER
    mapUrl: "https://www.google.com/maps/search/?api=1&query=Dubrovnik",
  },

  currency: "EUR",
  locale: window.DS_LOCALE || "en-GB",   // follows the page language (assets/js/i18n/tx.js)

  /* Booking API. Only on our own site: a preview or a file opened from disk runs in demo mode and sends nothing.
     Now: Supabase function (supabase/functions/shuttle). For the PHP version on classic hosting set base to "/api/" and key to "".
     key is the public (anon) key of the Supabase project, made to sit in a web page. */
  api: {
    base: /(^|\.)dubrovnik-shuttle-bus\.com$|^aamahmutovic-rgb\.github\.io$|^localhost$|^127\.0\.0\.1$/.test(location.hostname) ? "https://ijtzcpmtxdizqldfuwte.supabase.co/functions/v1/shuttle" : "",
    key: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlqdHpjcG10eGRpenFsZGZ1d3RlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgwOTExMjksImV4cCI6MjExMzY2NzEyOX0.dkxAJ8tkYoLsBtf9QJNNDqdm9igC8DuldZbPX1oxCNA",
    headers() { const h = { "Content-Type": "application/json" }; if (this.key) { h.Authorization = "Bearer " + this.key; h.apikey = this.key; } return h; },
    flightLookupEndpoint: "", // PLACEHOLDER GET endpoint, e.g. "/api/flights?number={flight}&date={date}"
  },

  /* Private pickup before an outgoing flight (minutes). Shared departures are worked out by api/lib.php (RULES). */
  pickupLeadMinutes: { private: 150 },

  /* Shared (per person) transfer. PLACEHOLDER prices. */
  shared: {
    pricePerAdult: 20,      // adult tickets only (no child fares)
    groupFrom: 3,           // group price: from this many people on one booking...
    groupPricePerAdult: 14, // ...each pays this (3 = €42, below the private car at €45). Keep in sync with core.ts, api/lib.php and blog.js.
    priceFor(n) { return n * (n >= this.groupFrom ? this.groupPricePerAdult : this.pricePerAdult); },
    includedBagsPerPerson: 1, // large suitcases included per passenger (plus one cabin bag)
    extraBagPrice: 3,       // per extra large suitcase
    maxPassengers: 8,
  },

  /* Private transfer vehicles. Price is per vehicle, per direction. PLACEHOLDER prices.
     maxBags = luggage space in large suitcases (2 cabin bags count as 1). */
  vehicles: [
    { id: "car",     labelKey: "vehicle.car",     maxPax: 3, maxBags: 3, price: { city: 45, other: null } },
    { id: "van",     labelKey: "vehicle.van",     maxPax: 8, maxBags: 8, price: { city: 60, other: null }, priceFrom: true },
    { id: "minibus", labelKey: "vehicle.minibus", maxPax: 16, maxBags: 16, price: { city: null, other: null } }, // price on request
    { id: "bus",     labelKey: "vehicle.bus",     maxPax: 50, maxBags: 50, price: { city: null, other: null } }, // price on request
  ],

  /* Vehicle photos shown on the vehicle cards (replace with photos of your own fleet).
     Credits for the current stock photos: assets/img/CREDITS.json + page footer. */
  vehiclePhotos: {   // the shared van card uses the "van" photo unless you add shared: "..."
    car:     "assets/img/vehicle-car.webp",
    van:     "assets/img/vehicle-van.webp",
    minibus: "assets/img/vehicle-minibus.webp",
    bus:     "assets/img/vehicle-bus.webp",
  },

  /* Main routes (Dubrovnik). */
  routes: {
    "airport-city": { from: "DBV Airport", to: "Dubrovnik", flight: "arrival" },
    "city-airport": { from: "Dubrovnik", to: "DBV Airport", flight: "departure" },
    "other": { flight: "optional" },
  },

  /* Shared shuttle stops live in assets/js/map-data.js (map + nearest-stop lookup).
   * Guests are dropped off / picked up only at the stop nearest their accommodation. */
  sharedStopWarnMeters: 1500,   // farther than this from every stop -> suggest a private transfer
  walkMetersPerMinute: 75,

  /* Secondary routes. Price = private vehicle "from" price per direction. PLACEHOLDER. */
  otherDestinations: [
    { id: "split",       label: "Split",       country: "HR", duration: "≈ 4 h",    priceFrom: { car: 380, van: null, minibus: null } },
    { id: "kotor",       label: "Kotor",       country: "ME", duration: "≈ 1 h 45", priceFrom: { car: 180, van: null, minibus: null } },
    { id: "herceg-novi", label: "Herceg Novi", country: "ME", duration: "≈ 1 h",    priceFrom: { car: 160, van: null, minibus: null } },
    { id: "budva",       label: "Budva",       country: "ME", duration: "≈ 2 h 15", priceFrom: { car: 250, van: null, minibus: null } },
  ],
  otherOrigins: [
    { id: "airport", label: "DBV Airport" },
    { id: "city",    label: "Dubrovnik city" },
  ],
};
