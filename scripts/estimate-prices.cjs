/* Price table of the indicative range shown by the estimate form.
   Source: data/estimation.json (prices per m² by commune, coefficients,
   margin), checked here; places: data/zones.json, so every locality the form
   proposes finds its commune.
   Written by scripts/prepare.cjs to public/estimation-prix.js, read by the
   page (window.IMMO_PRICES) and by the reception (pages/api/demande.js), so
   the visitor and Martin see the same range. */
const fs = require("node:fs"),
  path = require("node:path");
const core = require("../public/inquiry-core.js");
const root = path.resolve(__dirname, "..");
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(root, "data", name), "utf8"));

const positive = (x) => typeof x === "number" && Number.isFinite(x) && x > 0;
/* A price: {value, sources: [url, ...], date, note}; a value without its
   sources is refused. */
const sourced = (entry) =>
  Array.isArray(entry.sources) && entry.sources.length > 0 && entry.sources.every((s) => /^https:\/\/\S+$/.test(s));
function price(entry, where) {
  if (entry === null || entry === undefined) return null;
  if (!positive(entry.value)) throw Error(`estimation.json, ${where} : valeur manquante`);
  if (!sourced(entry) || !entry.date) throw Error(`estimation.json, ${where} : source manquante`);
  return entry.value;
}

function pricesTable(data = readJson("estimation.json"), zones = readJson("zones.json")) {
  const fail = (m) => {
    throw Error("estimation.json : " + m);
  };
  if (data.schema !== 1) fail("schéma inconnu");
  if (!(data.margin > 0 && data.margin < 0.5)) fail("marge hors limites");
  if (!positive(data.rounding)) fail("arrondi manquant");
  for (const [name, choices] of Object.entries(core.DETAILS)) {
    if (name === "garage") continue;
    const coefs = data.coefficients[name] || {};
    for (const choice of choices)
      if (!(coefs[choice] >= 0.5 && coefs[choice] <= 1.5)) fail(`coefficient ${name} « ${choice} » manquant ou hors limites`);
    for (const choice of Object.keys(coefs)) if (!choices.includes(choice)) fail(`coefficient ${name} inconnu : ${choice}`);
  }
  const plot = data.plot;
  for (const k of ["typical", "countedUpTo", "buildable", "beyondPrice", "gardenShare"]) if (!positive(plot[k])) fail("terrain : " + k);
  const garage = data.garage;
  for (const k of ["value", "min", "max"]) if (!positive(garage[k])) fail("garage : " + k);
  if (garage.min > garage.max) fail("garage : min > max");
  for (const [type, m] of Object.entries(data.marginByType || {}))
    if (!core.TYPES.includes(type) || !(m > 0 && m < 0.5)) fail("marge du type " + type);

  const communes = {},
    places = {};
  for (const zone of zones.communes) {
    if (!zone.active) continue;
    const entry = data.communes[zone.id];
    if (!entry) fail(`commune sans prix : ${zone.id}`);
    const maison = price(entry.maison, zone.id + ".maison"),
      terrain = price(entry.terrain, zone.id + ".terrain");
    if (!maison || !terrain) fail(`${zone.id} : prix d’une maison et d’un terrain requis`);
    /* Few apartments are sold in most of these communes: without a figure of
       its own, the house price per m² serves. */
    const appartement = price(entry.appartement, zone.id + ".appartement") || maison;
    communes[zone.id] = { name: zone.commune, maison, appartement, terrain };
    for (const name of [zone.commune, ...zone.localities.map((l) => l.name)]) places[core.placeKey(name)] = zone.id;
  }
  for (const id of Object.keys(data.communes)) if (!communes[id]) fail(`commune inconnue ou inactive : ${id}`);
  return {
    active: data.active === true,
    source: data.sourceLabel,
    margin: data.margin,
    marginByType: data.marginByType || {},
    rounding: data.rounding,
    coefficients: data.coefficients,
    plot,
    garage,
    communes,
    places,
  };
}

/* The public file: a global for the page, a module for the reception. */
const pricesScript = (table = pricesTable()) =>
  "/* Written by scripts/prepare.cjs from data/estimation.json: do not edit. */\n" +
  "(function (root, table) {\n" +
  '  if (typeof module === "object" && module.exports) module.exports = table;\n' +
  "  else root.IMMO_PRICES = table;\n" +
  `})(typeof self !== "undefined" ? self : this, Object.freeze(${JSON.stringify(table)}));\n`;

module.exports = { pricesTable, pricesScript };
