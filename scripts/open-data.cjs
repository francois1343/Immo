/* Writes data/statistics.json: official figures per commune and per village
   of the covered sectors, read from two Statbel open data sets.

   Sources (Statbel, office belge de statistique, licence Open Data) :
   - population par secteur statistique, au 1er janvier de deux années
     https://statbel.fgov.be/fr/open-data/population-par-secteur-statistique-13
     (and the previous year, for the change over one year);
   - statistique cadastrale du parc de bâtiments, au 1er janvier
     https://statbel.fgov.be/fr/open-data/statistique-cadastrale-du-parc-de-batiments-27

   Download and unzip the three files, then run:
     npm run open-data -- <sectors of the year.txt> <sectors of the year before.txt> <building_stock_open_data.txt>

   The result is committed: the build never downloads anything. A village is
   the statistical section of the former commune that carries its name; a
   village without a section of its own (a hamlet) gets no figure. */
const fs = require("node:fs"),
  path = require("node:path");
const P = require("./partials.cjs");

const SOURCES = {
  sectors: "https://statbel.fgov.be/fr/open-data/population-par-secteur-statistique-13",
  stock: "https://statbel.fgov.be/fr/open-data/statistique-cadastrale-du-parc-de-batiments-27",
};
const WALLONIA = "03000";
/* Upper case, no accent, words only: « Solre-Saint-Géry » → « SOLRE SAINT GERY ». */
const norm = (s) =>
  String(s)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z]+/g, " ")
    .trim();
const read = (file) => {
  const buf = fs.readFileSync(file);
  const utf = buf.toString("utf8");
  return (utf.includes("�") ? buf.toString("latin1") : utf).replace(/^﻿/, "").split(/\r?\n/).filter(Boolean);
};

/* Population and area of each section (first six characters of the sector code). */
function sections(file) {
  const out = new Map();
  for (const line of read(file).slice(1)) {
    const c = line.split("|");
    const k = c[1].slice(0, 6);
    if (!out.has(k)) out.set(k, { nis: c[0], commune: c[9], population: 0, hectares: 0, names: [] });
    const s = out.get(k);
    s.population += Number(c[2]) || 0;
    s.hectares += parseFloat(String(c[5]).replace(",", ".")) || 0;
    s.names.push([c[1], norm(c[7])]);
  }
  return out;
}
/* The section of a village: the centre sector of the section carries the name
   of the village (« PRY-CENTRE », « SENZEILLE-CENTRE » for Senzeilles). A
   hamlet merged into another section long ago (Fourbechies, Beignée) has no
   centre sector of its own, hence no figure. */
function sectionOf(secs, nis, name) {
  const n = norm(name),
    first = n.split(" ")[0];
  let best = null;
  for (const [k, s] of secs) {
    if (s.nis !== nis) continue;
    /* The centre of the section: its first « … CENTRE » sector by code. */
    const centre = s.names.filter(([, x]) => / CENTREE?\b/.test(x)).sort(([a], [b]) => a.localeCompare(b))[0];
    for (const sn of centre ? [centre[1]] : []) {
      const head = sn.split(/ CENTREE?\b/)[0].trim();
      const score = head === n || n.startsWith(head) || head.startsWith(n) ? 2 : head.split(" ")[0] === first ? 1 : 0;
      if (score && (!best || score > best.score)) best = { k, score };
    }
  }
  return best && best.k;
}

const TYPES = { R1: "closed", R2: "semiDetached", R3: "detached", R4: "apartmentBuildings", R5: "shops", R6: "other" };
const PERIODS = { "T3.1": "before1900", "T3.2": "1900to1918", "T3.3": "1919to1945", "T3.4": "1946to1961", "T3.5": "1962to1970", "T3.6": "1971to1981", "T3.7.1": "1982to1991", "T3.7.2": "1992to2001", "T3.7.3": "2002to2011", "T3.7.4": "after2011" };
function stock(file, wanted) {
  const lines = read(file);
  const year = lines.slice(1).reduce((y, l) => Math.max(y, Number(l.slice(0, 4)) || 0), 0);
  const out = {};
  for (const line of lines.slice(1)) {
    const c = line.split("|");
    if (Number(c[0]) !== year || !wanted.has(c[1])) continue;
    const o = (out[c[1]] ||= { buildings: {}, periods: {}, houses: { periods: {} }, garages: 0, centralHeating: 0, dwellings: 0, footprint: {} });
    const type = TYPES[c[8]],
      v = Number(c[11]) || 0,
      house = ["R1", "R2", "R3"].includes(c[8]);
    if (c[5] === "T1") o.buildings[type] = v;
    else if (PERIODS[c[5]]) {
      o.periods[PERIODS[c[5]]] = (o.periods[PERIODS[c[5]]] || 0) + v;
      if (house) o.houses.periods[PERIODS[c[5]]] = (o.houses.periods[PERIODS[c[5]]] || 0) + v;
    } else if (c[5] === "T7.1") o.garages += v;
    else if (c[5] === "T5") o.centralHeating += v;
    else if (c[5] === "T8") o.dwellings += v;
    else if (/^T4\.\d$/.test(c[5]) && house) o.footprint[{ "T4.1": "under45", "T4.2": "45to64", "T4.3": "65to104", "T4.4": "over104" }[c[5]]] = (o.footprint[{ "T4.1": "under45", "T4.2": "45to64", "T4.3": "65to104", "T4.4": "over104" }[c[5]]] || 0) + v;
    if (house && c[5] === "T7.1") o.houses.garages = (o.houses.garages || 0) + v;
    if (house && c[5] === "T5") o.houses.centralHeating = (o.houses.centralHeating || 0) + v;
  }
  for (const o of Object.values(out)) {
    o.total = Object.values(o.buildings).reduce((a, b) => a + b, 0);
    o.houses.total = o.buildings.closed + o.buildings.semiDetached + o.buildings.detached;
  }
  return { year, out };
}

function main([now, before, stockFile]) {
  if (!now || !before || !stockFile) throw Error("usage : npm run open-data -- <secteurs année N.txt> <secteurs année N-1.txt> <building_stock_open_data.txt>");
  const zones = JSON.parse(fs.readFileSync(path.join(P.root, "data", "zones.json"), "utf8"));
  const secNow = sections(now),
    secBefore = sections(before);
  const yearOf = (f) => Number((/(\d{4})/.exec(path.basename(f)) || [])[1]);
  const communes = {},
    nisOf = {};
  for (const s of secNow.values()) nisOf[norm(s.commune)] = s.nis;
  const st = stock(stockFile, new Set([WALLONIA, ...Object.values(nisOf)]));
  for (const c of zones.communes) {
    const nis = nisOf[norm(c.commune)];
    if (!nis) throw Error("commune absente des secteurs Statbel : " + c.commune);
    const sum = (secs) => [...secs.values()].filter((s) => s.nis === nis).reduce((a, s) => a + s.population, 0);
    const villages = {};
    for (const l of c.localities) {
      const k = sectionOf(secNow, nis, l.name);
      if (!k) continue;
      const s = secNow.get(k),
        b = secBefore.get(k);
      villages[l.name] = { section: k, population: s.population, populationBefore: b ? b.population : null, hectares: Math.round(s.hectares) };
    }
    const hectares = [...secNow.values()].filter((s) => s.nis === nis).reduce((a, s) => a + s.hectares, 0);
    communes[c.id] = { nis, population: sum(secNow), populationBefore: sum(secBefore), hectares: Math.round(hectares), villages, stock: st.out[nis] };
  }
  const result = {
    about:
      "Chiffres officiels Statbel par commune et par village (section statistique de l’ancienne commune). Population au 1er janvier, parc de bâtiments au 1er janvier (statistique cadastrale). Généré par scripts/open-data.cjs : ne pas modifier à la main.",
    population: { year: yearOf(now), before: yearOf(before), date: `${yearOf(now)}-01-01`, source: SOURCES.sectors },
    stock: { year: st.year, date: `${st.year}-01-01`, source: SOURCES.stock },
    wallonia: st.out[WALLONIA],
    communes,
  };
  fs.writeFileSync(path.join(P.root, "data", "statistics.json"), JSON.stringify(result, null, 1) + "\n");
  const missing = zones.communes.flatMap((c) => c.localities.filter((l) => !communes[c.id].villages[l.name]).map((l) => `${c.commune}/${l.name}`));
  console.log(`statistics.json écrit : ${zones.communes.length} communes, ${Object.values(communes).reduce((a, c) => a + Object.keys(c.villages).length, 0)} villages.`);
  if (missing.length) console.log("Sans section propre : " + missing.join(", "));
}
if (require.main === module) main(process.argv.slice(2));
module.exports = { norm, sectionOf };
