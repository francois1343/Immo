/* Shared rules for an estimate request. Loaded by the page and by the future
   server handler, so both sides refuse exactly the same things.
   Pure functions: no network, no storage, no DOM. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.ImmoInquiry = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const TYPES = ["Maison", "Appartement", "Terrain", "Garage", "Autre bien"];
  const DELAYS = [
    "Dès que possible",
    "Dans les six mois",
    "Plus tard",
    "Je me renseigne",
  ];
  const CALLBACKS = ["Matin", "Après-midi", "Soirée", "Peu importe"];
  /* Characteristics of the property, asked according to its type. They
     feed the indicative price range (`estimate` below). */
  const DETAILS = {
    etat: ["À rénover", "Bon état", "Rénové ou récent"],
    peb: ["A ou B", "C ou D", "E, F ou G", "Je ne sais pas"],
    facades: ["2 façades", "3 façades", "4 façades"],
    garage: ["Oui", "Non"],
  };
  const ASKED = {
    Maison: ["surface", "terrain", "etat", "peb", "facades", "garage"],
    Appartement: ["surface", "etat", "peb", "garage"],
    Terrain: ["terrain"],
  };
  /* Needed by the page to compute the range. The server accepts a request
     without them: the record then keeps the shape shared with the cockpit. */
  const NEEDED = {
    Maison: ["surface", "etat"],
    Appartement: ["surface", "etat"],
    Terrain: ["terrain"],
  };
  const AREAS = { surface: [10, 2000], terrain: [10, 500000] };
  const detailsFor = (type) => ASKED[type] || [];
  const FIELDS = [
    "commune",
    "rue",
    "numero",
    "boite",
    "type",
    "delai",
    "surface",
    "terrain",
    "etat",
    "peb",
    "facades",
    "garage",
    "prenom",
    "telephone",
    "email",
    "rappel",
    "message",
    "origine",
  ];
  const LIMITS = {
    commune: 80,
    rue: 100,
    numero: 10,
    boite: 10,
    prenom: 60,
    telephone: 30,
    email: 120,
    message: 300,
    origine: 120,
  };
  const MESSAGES = {
    commune: "Indiquez la commune du bien.",
    rue: "Indiquez la rue du bien.",
    numero: "Indiquez le numéro du bien, par exemple 12 ou 12A.",
    boite: "Vérifiez la boîte, par exemple 3 ou B, ou laissez ce champ vide.",
    type: "Choisissez le type de bien.",
    delai: "Choisissez votre calendrier.",
    prenom: "Indiquez votre prénom.",
    telephone:
      "Vérifiez le numéro : nous acceptons les numéros belges et français, par exemple 0493 12 34 56.",
    email: "Vérifiez l’adresse e-mail, ou laissez ce champ vide.",
    rappel: "Choisissez une préférence de rappel proposée.",
    surface: "Indiquez la surface habitable en m², par exemple 140.",
    terrain: "Indiquez la surface du terrain en m², par exemple 600.",
    etat: "Choisissez l’état général du bien.",
    peb: "Choisissez une classe PEB proposée.",
    facades: "Choisissez le nombre de façades.",
    garage: "Indiquez s’il y a un garage ou un emplacement de parking.",
    message: "Votre précision est trop longue (300 caractères au maximum).",
    origine: "Origine non reconnue.",
  };
  const clean = (v) =>
    typeof v === "string"
      ? v
          .normalize("NFC")
          .replace(/[\u0000-\u001f\u007f]+/g, " ")
          .replace(/\s+/g, " ")
          .trim()
      : "";
  const NAME = /^[\p{L}][\p{L}\p{M}' ’.-]*$/u;
  /* Address of the property: a street name as the address register writes
     it and a house number (12, 12A, 12-14, 12 bis), both required, then a
     box, optional. */
  const STREET = /^[\p{L}\d][\p{L}\p{M}\d' ’".,()/-]*$/u;
  const NUMBER = /^\d[\p{L}\d ./-]*$/u;
  const BOX = /^[\p{L}\d][\p{L}\d ./-]*$/u;
  const ADDRESS = { rue: STREET, numero: NUMBER, boite: BOX };
  /* Comparison key of a place name: no accent, no case, hyphens only. The
     street list (public/rues.json) is indexed with it. */
  const placeKey = (v) =>
    clean(v)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  /* "Rue les Trous 12, bte 3": one line, empty when nothing was given. */
  const addressLine = (v) => {
    const src = v && typeof v === "object" ? v : {};
    const street = [clean(src.rue), clean(src.numero)].filter(Boolean).join(" ");
    const box = clean(src.boite);
    return [street, box ? "bte " + box : ""].filter(Boolean).join(", ");
  };
  const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/;

  /* Strict fallback used only when libphonenumber could not be loaded in the
     browser. The server always validates with the library. */
  function fallbackPhone(raw) {
    const d = clean(raw).replace(/[\s./()-]/g, "");
    let m;
    if ((m = /^(?:\+32|0032|0)(4[5-9]\d{7})$/.exec(d)))
      return { e164: "+32" + m[1], country: "BE" };
    if ((m = /^(?:\+32|0032|0)([1-9]\d{7})$/.exec(d)) && m[1][0] !== "4")
      return { e164: "+32" + m[1], country: "BE" };
    if ((m = /^(?:\+33|0033)([1-9]\d{8})$/.exec(d)))
      return { e164: "+33" + m[1], country: "FR" };
    if ((m = /^0([1-35-9]\d{8})$/.exec(d)))
      return { e164: "+33" + m[1], country: "FR" };
    return null;
  }

  /* lib: the libphonenumber-js module or browser global. Belgium is tried
     first, then France; any other country is refused. */
  function parsePhone(raw, lib) {
    const text = clean(raw);
    if (!text || text.length > LIMITS.telephone || /[^\d\s+./()-]/.test(text))
      return null;
    if (!lib || typeof lib.parsePhoneNumberFromString !== "function")
      return fallbackPhone(text);
    for (const country of ["BE", "FR"]) {
      let n;
      try {
        n = lib.parsePhoneNumberFromString(text, country);
      } catch {
        n = null;
      }
      if (n && n.isValid() && (n.country === "BE" || n.country === "FR"))
        return {
          e164: n.number,
          country: n.country,
          display: n.formatInternational(),
        };
    }
    return null;
  }

  /* "140", "140 m²", "1 200", "1.200" → a whole number of m², or NaN. */
  function area(raw) {
    const t = clean(String(raw ?? ""))
      .replace(/\s*m(²|2)\s*$/i, "")
      .replace(/[\s  ]/g, "")
      .replace(/\.(?=\d{3}(\D|$))/g, "");
    if (!/^\d{1,6}([.,]\d{1,2})?$/.test(t)) return NaN;
    return Math.round(Number(t.replace(",", ".")));
  }

  /* Returns {ok, value, errors}. `value` holds only known, normalised fields;
     anything else in the input is dropped. `details: true` (the page) also
     requires the characteristics the price range needs. */
  function validate(input, lib, { details = false } = {}) {
    const src = input && typeof input === "object" ? input : {};
    const errors = {},
      value = {};
    const text = (k) => clean(src[k]);
    const commune = text("commune");
    if (!commune || commune.length > LIMITS.commune || !NAME.test(commune))
      errors.commune = MESSAGES.commune;
    else value.commune = commune;
    for (const k of ["rue", "numero", "boite"]) {
      const v = text(k);
      if (!v && k === "boite") continue;
      if (!v || v.length > LIMITS[k] || !ADDRESS[k].test(v)) errors[k] = MESSAGES[k];
      else value[k] = v;
    }
    for (const [k, list] of [
      ["type", TYPES],
      ["delai", DELAYS],
    ]) {
      if (list.includes(src[k])) value[k] = src[k];
      else errors[k] = MESSAGES[k];
    }
    const needed = details ? NEEDED[value.type] || [] : [];
    for (const k of detailsFor(value.type)) {
      const raw = src[k] === undefined || src[k] === null ? "" : src[k];
      if (raw === "") {
        if (needed.includes(k)) errors[k] = MESSAGES[k];
        continue;
      }
      if (AREAS[k]) {
        const n = area(raw);
        if (n >= AREAS[k][0] && n <= AREAS[k][1]) value[k] = n;
        else errors[k] = MESSAGES[k];
      } else if (DETAILS[k].includes(raw)) value[k] = raw;
      else errors[k] = MESSAGES[k];
    }
    const prenom = text("prenom");
    if (!prenom || prenom.length > LIMITS.prenom || !NAME.test(prenom))
      errors.prenom = MESSAGES.prenom;
    else value.prenom = prenom;
    const phone = parsePhone(src.telephone, lib);
    if (phone) {
      value.telephone = phone.e164;
      value.pays = phone.country;
    } else errors.telephone = MESSAGES.telephone;
    const email = text("email");
    if (email) {
      if (email.length > LIMITS.email || !EMAIL.test(email))
        errors.email = MESSAGES.email;
      else value.email = email;
    }
    if (src.rappel !== undefined && src.rappel !== "") {
      if (CALLBACKS.includes(src.rappel)) value.rappel = src.rappel;
      else errors.rappel = MESSAGES.rappel;
    }
    const message = text("message");
    if (message) {
      if (message.length > LIMITS.message) errors.message = MESSAGES.message;
      else value.message = message;
    }
    const origine = text("origine");
    if (origine) {
      if (origine.length > LIMITS.origine || !/^[a-z0-9/_.-]+$/i.test(origine))
        errors.origine = MESSAGES.origine;
      else value.origine = origine;
    }
    return { ok: Object.keys(errors).length === 0, value, errors };
  }

  /* Indicative price range of a validated request.
     `table`: written by scripts/estimate-prices.cjs from data/estimation.json
     (public/estimation-prix.js). Price per m² of the commune, times the
     coefficients of the answers, then ± the margin, rounded to the step.
     Returns {min, max, commune, source} or null when the commune, the type
     or a needed answer is missing. */
  function estimate(v, table) {
    if (!v || !table || table.active !== true) return null;
    const id = table.places && table.places[placeKey(v.commune)];
    const c = id && table.communes[id];
    if (!c) return null;
    const k = table.coefficients,
      coef = (name) => (k[name] && k[name][v[name]]) || 1;
    const quality = coef("etat") * coef("peb");
    const extras = v.garage === "Oui" ? table.garage.value : 0;
    let value = 0;
    if (v.type === "Maison" && v.surface && v.etat) {
      const plot = table.plot,
        garden = Math.max(0, Math.min(v.terrain || 0, plot.countedUpTo) - plot.typical);
      value = v.surface * c.maison * quality * coef("facades") + garden * c.terrain * plot.gardenShare + extras;
    } else if (v.type === "Appartement" && v.surface && v.etat) {
      value = v.surface * c.appartement * quality + extras;
    } else if (v.type === "Terrain" && v.terrain) {
      const plot = table.plot,
        buildable = Math.min(v.terrain, plot.buildable);
      value = buildable * c.terrain + (v.terrain - buildable) * plot.beyondPrice;
    } else if (v.type === "Garage") {
      return { min: table.garage.min, max: table.garage.max, commune: c.name, source: table.source };
    } else return null;
    const step = table.rounding,
      round = (x) => Math.round(x / step) * step,
      margin = (table.marginByType && table.marginByType[v.type]) || table.margin;
    return {
      min: round(value * (1 - margin)),
      max: round(value * (1 + margin)),
      commune: c.name,
      source: table.source,
    };
  }
  /* "172 000 € – 210 000 €", with the same spaces on every device. */
  const thousands = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  const euros = (n) => thousands(n) + " €";
  const rangeText = (r) => (r ? `${euros(r.min)} – ${euros(r.max)}` : "");
  /* "140 m² habitables · terrain de 600 m² · Bon état · PEB C ou D · …" */
  function detailsLine(v) {
    const src = v && typeof v === "object" ? v : {};
    return [
      src.surface ? `${thousands(src.surface)} m² habitables` : "",
      src.terrain ? `terrain de ${thousands(src.terrain)} m²` : "",
      src.etat || "",
      src.peb && src.peb !== "Je ne sais pas" ? "PEB " + src.peb : "",
      src.facades || "",
      src.garage === "Oui" ? "garage ou parking" : "",
    ]
      .filter(Boolean)
      .join(" · ");
  }

  /* The text a visitor can send from their own mail app when no reception
     service is connected, or when it fails. `range`: the range shown. */
  function mailText(v, range) {
    return [
      "Bonjour Martin,",
      "",
      `Je souhaite échanger au sujet d’un bien à ${v.commune}.`,
      addressLine(v) ? `Adresse : ${addressLine(v)}` : null,
      `Type : ${v.type}`,
      detailsLine(v) ? `Caractéristiques : ${detailsLine(v)}` : null,
      range ? `Fourchette indicative affichée : ${rangeText(range)}` : null,
      `Calendrier : ${v.delai}`,
      `Prénom : ${v.prenom}`,
      `Téléphone : ${v.telephone}`,
      v.email ? `E-mail : ${v.email}` : null,
      v.rappel ? `Préférence de rappel : ${v.rappel}` : null,
      v.message ? `Précision : ${v.message}` : null,
      "",
      "Merci.",
    ]
      .filter((x) => x !== null)
      .join("\n");
  }

  return {
    TYPES,
    DELAYS,
    CALLBACKS,
    DETAILS,
    FIELDS,
    LIMITS,
    MESSAGES,
    clean,
    placeKey,
    addressLine,
    detailsFor,
    detailsLine,
    parsePhone,
    validate,
    estimate,
    rangeText,
    mailText,
  };
});
