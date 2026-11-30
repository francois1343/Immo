/* Writes public/rues.json: the street names the estimate form suggests once
   the commune is chosen.

   Source: BeSt Address, the official Belgian address registers (for Wallonia,
   the ICAR register of the Service public de Wallonie), published by the SPF
   BOSA under the Creative Commons Attribution 4.0 licence.
   Download and unzip https://opendata.bosa.be/download/best/openaddress-bewal.zip
   then run:  npm run streets -- <path to openaddress-bewal.csv>

   The result is committed: the build never downloads anything. Only street
   names are kept, never a house number or a position. */
const fs = require("node:fs"),
  path = require("node:path"),
  readline = require("node:readline");
const P = require("./partials.cjs");
const { placeKey } = require("../public/inquiry-core.js");

/* Where the register names a locality otherwise than the site does:
   "commune/locality" -> postal names of the register. */
const ALIASES = {
  "walcourt/clermont": ["clermont-lez-walcourt"],
  "sivry-rance/sivry": ["sivry", "sivry-gare"],
};

/* One CSV line, with quoted cells. */
function cells(line) {
  if (!line.includes('"')) return line.split(",");
  const out = [];
  let cell = "",
    quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') cell += '"', i++;
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") out.push(cell), (cell = "");
    else cell += ch;
  }
  out.push(cell);
  return out;
}

/* What the form proposes as a commune, and where its streets are found:
   a locality reads its postal name, a commune reads all its postal names. */
function wanted(zones) {
  const banned = new Set(P.excludedNames(zones).map(placeKey));
  const localities = new Map(), // key of the form option -> postal name key
    communes = new Map(); // key of the form option -> municipality key
  for (const c of P.activeCommunes(zones)) {
    if (!banned.has(placeKey(c.commune))) communes.set(placeKey(c.commune), placeKey(c.commune));
    for (const l of c.localities.filter((x) => x.active !== false))
      localities.set(placeKey(l.name), {
        commune: placeKey(c.commune),
        /* First the name of the locality, then its postal name (a hamlet reads the village it belongs to). */
        postal: ALIASES[`${placeKey(c.commune)}/${placeKey(l.name)}`]
          ? [ALIASES[`${placeKey(c.commune)}/${placeKey(l.name)}`]]
          : [[placeKey(l.name)], [placeKey(l.postalName || l.name)]],
      });
  }
  return { localities, communes };
}

async function build(csvFile) {
  const { zones } = P.load();
  const { localities, communes } = wanted(zones);
  const municipalities = new Set([...communes.values(), ...[...localities.values()].map((l) => l.commune)]);
  /* municipality key -> postal name key -> street names */
  const found = new Map();
  let header = null,
    updated = "";
  const lines = readline.createInterface({ input: fs.createReadStream(csvFile, "utf8"), crlfDelay: Infinity });
  for await (const line of lines) {
    const row = cells(line);
    if (!header) {
      header = Object.fromEntries(row.map((name, i) => [name.replace(/^﻿/, ""), i]));
      for (const name of ["municipality_name_fr", "postname_fr", "streetname_fr", "status"])
        if (!(name in header)) throw Error("Colonne absente du fichier : " + name);
      continue;
    }
    if (row[header.status] !== "current") continue;
    const municipality = placeKey(row[header.municipality_name_fr]);
    if (!municipalities.has(municipality)) continue;
    const street = row[header.streetname_fr].normalize("NFC").replace(/\s+/g, " ").trim();
    const postal = placeKey(row[header.postname_fr]);
    if (!street || !postal) continue;
    let byPostal = found.get(municipality);
    if (!byPostal) found.set(municipality, (byPostal = new Map()));
    let names = byPostal.get(postal);
    if (!names) byPostal.set(postal, (names = new Set()));
    names.add(street);
  }
  updated = fs.statSync(csvFile).mtime.toISOString().slice(0, 10);

  /* Streets are stored once per postal name; a place lists the postal names
     it reads. Two communes never share a postal name in the covered area, but
     the key carries the commune so that it could not mix them. */
  const streets = {},
    places = {},
    missing = [];
  const keep = (municipality, postal) => {
    const names = found.get(municipality)?.get(postal);
    if (!names) return null;
    const id = municipality === postal ? postal : `${municipality}/${postal}`;
    streets[id] ||= [...names].sort((a, b) => a.localeCompare(b, "fr"));
    return id;
  };
  for (const [option, l] of localities) {
    const ids = l.postal.map((names) => names.map((postal) => keep(l.commune, postal))).find((list) => list.every(Boolean));
    if (ids) places[option] = ids;
    else missing.push(option);
  }
  /* A commune name wins over the locality of the same name: someone who lives
     in a village often gives the name of the commune. */
  for (const [option, municipality] of communes) {
    const ids = [...(found.get(municipality)?.keys() || [])].sort().map((postal) => keep(municipality, postal));
    if (ids.length) places[option] = ids;
    else missing.push(option);
  }
  if (missing.length) throw Error("Aucune rue trouvée pour : " + missing.join(", "));
  const sorted = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));
  return {
    source: "BeSt Address (ICAR, Service public de Wallonie ; SPF BOSA), licence CC BY 4.0",
    updatedOn: updated,
    places: sorted(places),
    streets: sorted(streets),
  };
}

module.exports = { build, cells, wanted };
if (require.main === module) {
  const csvFile = process.argv[2];
  if (!csvFile) {
    console.error("Usage : npm run streets -- <chemin de openaddress-bewal.csv>");
    process.exit(1);
  }
  build(csvFile).then(
    (data) => {
      const out = path.join(P.root, "public", "rues.json");
      fs.writeFileSync(out, JSON.stringify(data) + "\n");
      const count = Object.values(data.streets).reduce((n, list) => n + list.length, 0);
      console.log(JSON.stringify({ places: Object.keys(data.places).length, streets: count, bytes: fs.statSync(out).size }));
    },
    (error) => {
      console.error(error.message);
      process.exit(1);
    },
  );
}
