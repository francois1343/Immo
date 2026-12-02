/* Indicative price range of the estimate form: data/estimation.json, the
   shared calculation (public/inquiry-core.js) and what the page offers. */
const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path");
const core = require("../public/inquiry-core.js");
const { pricesTable, pricesScript } = require("../scripts/estimate-prices.cjs");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const data = JSON.parse(read("data/estimation.json"));
const table = pricesTable();
const house = { commune: "Beaumont", type: "Maison", surface: 140, etat: "Bon état" };
const range = (v) => core.estimate(v, table);
const mid = (v) => {
  const r = range(v);
  return (r.min + r.max) / 2;
};

test("every price per m² has its source, and every commune of the form finds its prices", () => {
  for (const [id, c] of Object.entries(data.communes))
    for (const kind of ["maison", "appartement", "terrain"])
      if (c[kind] !== null) assert.ok(c[kind].sources.every((s) => /^https:\/\//.test(s)) && c[kind].date, `${id}.${kind}`);
  const html = read("content/estimation/index.html");
  const options = [...html.matchAll(/<option value="([^"]+)"><\/option>/g)].map((m) => m[1]);
  assert.ok(options.length > 50);
  for (const name of options) {
    const r = range({ ...house, commune: name });
    assert.ok(r && r.min > 0 && r.max > r.min, name);
  }
});

test("the range follows the answers: surface, condition, PEB, façades, garage and land", () => {
  const r = range(house);
  assert.equal(r.commune, "Beaumont");
  assert.equal(r.min % table.rounding, 0);
  assert.ok(Math.abs(r.max / r.min - (1 + table.margin) / (1 - table.margin)) < 0.02);
  const land = range({ commune: "Beaumont", type: "Terrain", terrain: 900 });
  assert.ok(land.max / land.min > r.max / r.min, "a wider margin for land");
  assert.ok(mid({ ...house, surface: 180 }) > mid(house));
  assert.ok(mid({ ...house, etat: "Rénové ou récent" }) > mid(house));
  assert.ok(mid({ ...house, etat: "À rénover" }) < mid(house));
  assert.ok(mid({ ...house, peb: "A ou B" }) > mid({ ...house, peb: "E, F ou G" }));
  assert.equal(mid({ ...house, peb: "Je ne sais pas" }), mid(house));
  assert.ok(mid({ ...house, facades: "4 façades" }) > mid({ ...house, facades: "2 façades" }));
  assert.ok(mid({ ...house, garage: "Oui" }) > mid(house));
  assert.ok(mid({ ...house, terrain: 2000 }) > mid({ ...house, terrain: 500 }));
  assert.equal(mid({ ...house, terrain: 500 }), mid(house), "a usual plot is in the price per m²");
  /* Villages find their commune. */
  assert.equal(range({ ...house, commune: "Barbençon" }).commune, "Beaumont");
  assert.equal(range({ ...house, commune: "barbencon" }).commune, "Beaumont");
});

test("land, apartment and garage have their own range; other cases are left to Martin", () => {
  const land = range({ commune: "Thuin", type: "Terrain", terrain: 800 });
  assert.ok(land.min > 0);
  assert.ok(mid({ commune: "Thuin", type: "Terrain", terrain: 5000 }) < 5000 / 800 * mid({ commune: "Thuin", type: "Terrain", terrain: 800 }));
  assert.ok(range({ commune: "Thuin", type: "Appartement", surface: 85, etat: "Bon état" }).min > 0);
  assert.deepEqual(
    [range({ commune: "Chimay", type: "Garage" }).min, range({ commune: "Chimay", type: "Garage" }).max],
    [table.garage.min, table.garage.max],
  );
  assert.equal(range({ commune: "Chimay", type: "Autre bien" }), null);
  assert.equal(range({ ...house, commune: "Namur" }), null);
  assert.equal(range({ ...house, surface: undefined }), null);
  assert.equal(core.estimate(house, { ...table, active: false }), null);
});

test("the page requires what the range needs; the server keeps them optional", () => {
  const base = { ...house, rue: "Rue du Moulin", numero: "7", delai: "Plus tard", prenom: "Camille", telephone: "0470 12 34 56" };
  const page = core.validate({ ...base, surface: "", etat: "" }, null, { details: true });
  assert.deepEqual(Object.keys(page.errors).sort(), ["etat", "surface"]);
  assert.equal(core.validate({ ...base, surface: "", etat: "" }).ok, true);
  assert.equal(core.validate({ ...base, type: "Terrain" }, null, { details: true }).errors.terrain, core.MESSAGES.terrain);
  for (const [raw, n] of [["140", 140], ["140 m²", 140], ["1 200", 1200], ["1.200", 1200], ["95,5", 96]])
    assert.equal(core.validate({ ...base, surface: raw }).value.surface, n, raw);
  for (const raw of ["abc", "5", "1e5", "-140", "99999"]) assert.ok(core.validate({ ...base, surface: raw }).errors.surface, raw);
  /* Answers of another type are dropped. */
  const flat = core.validate({ ...base, type: "Appartement", facades: "4 façades", terrain: "800" }).value;
  assert.ok(!("facades" in flat) && !("terrain" in flat));
  assert.equal(core.validate({ ...base, etat: "Neuf" }).errors.etat, core.MESSAGES.etat);
});

test("page, shared rules and price data offer exactly the same choices", () => {
  const html = read("content/estimation/index.html");
  const options = (name) => [...html.matchAll(new RegExp(`name="${name}" value="([^"]+)"`, "g"))].map((m) => m[1]);
  for (const [name, list] of Object.entries(core.DETAILS)) {
    assert.deepEqual(options(name), list, name);
    if (name !== "garage") assert.deepEqual(Object.keys(data.coefficients[name]).sort(), [...list].sort(), name);
  }
  for (const name of ["surface", "terrain"]) assert.ok(html.includes(`aria-describedby="hint-${name} err-${name}"`), name);
  assert.ok(html.includes('<script src="/estimation-prix.js" defer></script>'));
});

test("the published price file is a module for the server and a global for the page", () => {
  const script = pricesScript(table);
  const m = { exports: {} };
  new Function("module", script)(m);
  assert.deepEqual(m.exports, JSON.parse(JSON.stringify(table)));
  const self = {};
  new Function("self", script)(self);
  assert.ok(self.IMMO_PRICES.communes.beaumont);
  assert.ok(read(".gitignore").includes("public/estimation-prix.js"));
  assert.ok(read("public/service-worker.js").includes('"/estimation-prix.js"'));
});

test("the source data is refused when a price loses its source or a coefficient goes wild", () => {
  const zones = JSON.parse(read("data/zones.json"));
  const copy = () => JSON.parse(JSON.stringify(data));
  const noSource = copy();
  noSource.communes.beaumont.maison.sources = [];
  assert.throws(() => pricesTable(noSource, zones), /source/);
  const wild = copy();
  wild.coefficients.etat["Rénové ou récent"] = 3;
  assert.throws(() => pricesTable(wild, zones), /hors limites/);
  const missing = copy();
  delete missing.communes.chimay;
  assert.throws(() => pricesTable(missing, zones), /chimay/);
});
