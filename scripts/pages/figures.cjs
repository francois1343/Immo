/* Official figures of data/statistics.json (Statbel), turned into facts and
   sentences. Every sentence states a figure and its comparison with Wallonia;
   nothing is extrapolated, and a missing figure leaves its sentence out. */
const P = require("../partials.cjs");
const { esc } = P;
const nf = new Intl.NumberFormat("fr-BE");
const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
const STATBEL_POP = "Population par village (Statbel)";
const STATBEL_STOCK = "Parc de bâtiments (Statbel, cadastre)";

/* ── Villages ──────────────────────────────────────────────────────── */
function village(ctx, c, l) {
  const S = ctx.data.stats;
  const v = S && S.communes[c.id] && S.communes[c.id].villages[l.name];
  return v ? { ...v, density: v.hectares ? Math.round((v.population * 100) / v.hectares) : null } : null;
}
/* Rows of the « en bref » list of a village page: 2 sourced facts. */
function villageRows(ctx, c, l, src) {
  const v = village(ctx, c, l),
    S = ctx.data.stats;
  if (!v) return { rows: [], facts: 0 };
  src.add(S.population.source, STATBEL_POP);
  const year = S.population.year;
  const rows = [
    ["Habitants du village", `${nf.format(v.population)} au 1er janvier ${year}${v.populationBefore ? ` (${nf.format(v.populationBefore)} un an plus tôt)` : ""}`],
    ["Superficie", `${nf.format(v.hectares)} hectares${v.density != null ? ` · ${nf.format(v.density)} habitants au km²` : ""}`],
  ];
  return { rows, facts: 2 };
}
/* A sentence that places the village within its commune. */
function villageSentence(ctx, c, l) {
  const v = village(ctx, c, l),
    C = ctx.data.stats && ctx.data.stats.communes[c.id];
  if (!v || !C) return "";
  const share = pct(v.population, C.population);
  const dens = C.hectares ? Math.round((C.population * 100) / C.hectares) : null;
  const rel =
    v.density == null || dens == null
      ? ""
      : v.density > dens * 1.25
        ? ` Avec ${nf.format(v.density)} habitants au km², ${l.name} est plus densément bâti que la moyenne de la commune (${nf.format(dens)}) : maisons proches les unes des autres, centre de village groupé.`
        : v.density < dens * 0.75
          ? ` Avec ${nf.format(v.density)} habitants au km², contre ${nf.format(dens)} pour l’ensemble de la commune, ${l.name} offre davantage d’espace : jardins, prairies et habitat plus dispersé.`
          : ` Sa densité, ${nf.format(v.density)} habitants au km², est proche de celle de la commune (${nf.format(dens)}).`;
  return `${l.name} compte ${nf.format(v.population)} habitants, soit ${share > 0 ? share + " %" : "moins de 1 %"} de la population de la commune ${ctx.de(c.commune)}.${rel}`;
}

/* ── Housing stock of a commune ────────────────────────────────────── */
function profile(o) {
  const h = o.houses,
    p = h.periods,
    b = o.buildings;
  const old = p.before1900 + p["1900to1918"],
    inter = p["1919to1945"],
    post = p["1946to1961"] + p["1962to1970"] + p["1971to1981"],
    recent = p["1982to1991"] + p["1992to2001"] + p["2002to2011"],
    fresh = p.after2011;
  return {
    houses: h.total,
    buildings: o.total,
    dwellings: o.dwellings,
    closed: pct(b.closed, h.total),
    semi: pct(b.semiDetached, h.total),
    detached: pct(b.detached, h.total),
    terraced: pct(b.closed + b.semiDetached, h.total),
    old: pct(old, h.total),
    inter: pct(inter, h.total),
    post: pct(post, h.total),
    recent: pct(recent, h.total),
    fresh: pct(fresh, h.total),
    since1982: pct(recent + fresh, h.total),
    freshCount: fresh,
    garages: pct(h.garages, h.total),
    heating: pct(h.centralHeating, h.total),
    large: pct(o.footprint.over104, h.total),
    small: pct(o.footprint.under45 + o.footprint["45to64"], h.total),
    apartmentBuildings: b.apartmentBuildings,
    shops: b.shops,
    raw: { detached: b.detached, closed: b.closed, semi: b.semiDetached, old },
  };
}
const stockOf = (ctx, c) => {
  const S = ctx.data.stats,
    C = S && S.communes[c.id];
  return C && C.stock ? { me: profile(C.stock), wal: profile(S.wallonia), year: S.stock.year, C, S } : null;
};
/* « 57 % des maisons (39 % en Wallonie) ». */
const vsm = (a, b) => `${a} % des maisons (${b} % en Wallonie)`;
const compare = (a, b, more, less, same) => (a >= b + 5 ? more : a <= b - 5 ? less : same);

/* The table of the housing stock: one row per indicator, the commune against Wallonia. */
function stockTable(x, place) {
  const rows = [
    ["Maisons (tous types)", nf.format(x.me.houses), nf.format(x.wal.houses)],
    ["Maisons de type ouvert (quatre façades, fermes, villas)", x.me.detached + " %", x.wal.detached + " %"],
    ["Maisons de type demi-fermé (trois façades)", x.me.semi + " %", x.wal.semi + " %"],
    ["Maisons de type fermé (deux façades, mitoyennes)", x.me.closed + " %", x.wal.closed + " %"],
    ["Maisons érigées avant 1919", x.me.old + " %", x.wal.old + " %"],
    ["Maisons érigées de 1919 à 1981", x.me.inter + x.me.post + " %", x.wal.inter + x.wal.post + " %"],
    ["Maisons érigées depuis 1982", x.me.since1982 + " %", x.wal.since1982 + " %"],
    ["Maisons avec garage ou emplacement couvert", x.me.garages + " %", x.wal.garages + " %"],
    ["Maisons avec chauffage central", x.me.heating + " %", x.wal.heating + " %"],
    ["Maisons de plus de 104 m² au sol", x.me.large + " %", x.wal.large + " %"],
  ];
  return `<div class="table-wrap"><table class="data-table">
<caption>Parc de maisons au 1er janvier ${x.year} : ${esc(place)} et Wallonie</caption>
<thead><tr><th scope="col">Indicateur</th><th scope="col">${esc(place)}</th><th scope="col">Wallonie</th></tr></thead>
<tbody>
${rows.map(([t, a, b]) => `<tr><th scope="row">${esc(t)}</th><td>${a}</td><td>${b}</td></tr>`).join("\n")}
</tbody></table></div>`;
}

/* What the figures mean for a seller, in sentences that follow the data. */
function readings(x, placeA) {
  const m = x.me,
    w = x.wal,
    out = [];
  out.push(
    compare(
      m.detached,
      w.detached,
      `Les maisons de type ouvert dominent ${placeA} : ${vsm(m.detached, w.detached)}. Quatre façades, fermettes et villas sont le cœur du marché local ; un acheteur vient ici chercher de l’espace et un jardin, et c’est ce que l’annonce montre en premier.`,
      `Les maisons mitoyennes et trois façades forment ${m.terraced} % des maisons ${placeA}, contre ${w.terraced} % en Wallonie. Ce sont souvent des maisons de centre, proches des commerces et des services : leur situation est un argument en soi.`,
      `Le parc ${placeA} mêle maisons de type ouvert (${m.detached} %), trois façades (${m.semi} %) et mitoyennes (${m.closed} %), dans des proportions proches de la moyenne wallonne. Chaque type a son public : la comparaison se fait avec des maisons du même type.`,
    ),
  );
  out.push(
    compare(
      m.old,
      w.old,
      `${m.old} % des maisons ont été érigées avant 1919, contre ${w.old} % en Wallonie : un patrimoine ancien, apprécié pour son caractère. Les acheteurs y regardent de près le certificat PEB, l’installation électrique, la toiture et l’humidité ; des factures de travaux et des attestations récentes rendent ces visites plus sereines.`,
      `Le parc est plus récent que la moyenne wallonne : ${m.since1982} % des maisons datent de 1982 ou après (${w.since1982} % en Wallonie). Pour ces maisons, le certificat PEB, les plans et le permis d’origine sont des pièces que l’acheteur demande vite : les avoir sous la main accélère le compromis.`,
      `${m.old} % des maisons datent d’avant 1919 et ${m.since1982} % de 1982 ou après, des proportions proches de la Wallonie (${w.old} % et ${w.since1982} %). L’âge de la maison guide les documents à préparer et les questions à anticiper.`,
    ),
  );
  out.push(
    m.heating <= w.heating - 5
      ? `Le chauffage central équipe ${vsm(m.heating, w.heating)}. Une maison déjà équipée, ou dont le chauffage a été modernisé, se démarque : mentionnez-le, avec l’attestation d’entretien.`
      : m.heating >= w.heating + 5
        ? `Le chauffage central équipe ${vsm(m.heating, w.heating)} : c’est la norme ici, et l’acheteur s’intéresse surtout à l’âge de la chaudière ou de la pompe à chaleur et à son entretien.`
        : `Le chauffage central équipe ${vsm(m.heating, w.heating)} ; l’âge de l’installation et son entretien sont les points que l’acheteur demande.`,
  );
  out.push(
    m.garages >= w.garages + 5
      ? `${m.garages} % des maisons disposent d’un garage ou d’un emplacement couvert (${w.garages} % en Wallonie) : l’acheteur s’y attend, et un garage spacieux ou un atelier mérite une photo.`
      : m.garages <= w.garages - 5
        ? `${m.garages} % des maisons disposent d’un garage ou d’un emplacement couvert (${w.garages} % en Wallonie) : une maison qui en a un tient là un vrai atout, à placer dans les premières lignes de l’annonce.`
        : `${m.garages} % des maisons disposent d’un garage ou d’un emplacement couvert, comme en moyenne en Wallonie (${w.garages} %).`,
  );
  return out;
}

/* Block shown on the local service pages. `focus` selects the angle. */
function stockBlock(ctx, s, c, src) {
  const x = stockOf(ctx, c);
  if (!x || !s.stock) return { html: "", facts: 0 };
  const place = ctx.placeOfCommune(c);
  src.add(x.S.stock.source, STATBEL_STOCK);
  const m = x.me,
    w = x.wal,
    p = [];
  if (s.stock === "detached")
    p.push(
      `Au 1er janvier ${x.year}, la commune ${ctx.de(c.commune)} compte ${nf.format(m.raw.detached)} maisons de type ouvert — quatre façades, villas, fermes —, soit ${vsm(m.detached, w.detached)}.`,
      `${m.large} % des maisons de la commune occupent plus de 104 m² au sol (${w.large} % en Wallonie), et ${m.garages} % disposent d’un garage ou d’un emplacement couvert. ${m.detached >= w.detached + 5 ? "Une villa s’y compare donc à de nombreuses maisons du même type : l’état, le terrain et l’orientation font la différence." : "Une villa y est un bien moins courant que la moyenne wallonne : elle se présente comme telle, à un public qui la cherche."}`,
    );
  else if (s.stock === "terraced")
    p.push(
      `Au 1er janvier ${x.year}, la commune ${ctx.de(c.commune)} compte ${nf.format(m.raw.closed)} maisons de type fermé (deux façades) et ${nf.format(m.raw.semi)} maisons de type demi-fermé (trois façades) : ${vsm(m.terraced, w.terraced)}.`,
      `${m.small} % des maisons ont moins de 65 m² au sol (${w.small} % en Wallonie). ${m.terraced >= w.terraced + 5 ? "La maison mitoyenne est ici un type courant : la comparaison se fait rue par rue, et un jardin, une cour ou un garage la distinguent." : "La maison mitoyenne est ici moins répandue que dans l’ensemble de la Wallonie : elle attire les acheteurs qui veulent vivre au centre du village, près des services."}`,
    );
  else if (s.stock === "farm")
    p.push(
      `Au 1er janvier ${x.year}, la commune ${ctx.de(c.commune)} compte ${nf.format(m.raw.detached)} maisons de type ouvert, catégorie qui regroupe dans le cadastre les fermes, les quatre façades et les châteaux, soit ${vsm(m.detached, w.detached)}.`,
      `${m.old} % des maisons y ont été érigées avant 1919 (${w.old} % en Wallonie) et ${m.large} % occupent plus de 104 m² au sol. ${m.old >= w.old + 5 ? "Les fermettes et anciennes fermes font partie du paysage bâti : les acheteurs qui les cherchent connaissent le secteur et comparent l’état des bâtiments, des dépendances et des terrains." : "Une fermette y est un bien moins répandu qu’ailleurs dans la région : son caractère rural est l’argument central de l’annonce."}`,
    );
  else if (s.stock === "land")
    p.push(
      `${nf.format(m.freshCount)} maisons de la commune ${ctx.de(c.commune)} ont été érigées après 2011, soit ${vsm(m.fresh, w.fresh)} au 1er janvier ${x.year}.`,
      `${x.C.population ? `La commune compte ${nf.format(x.C.population)} habitants au 1er janvier ${x.S.population.year} (${nf.format(x.C.populationBefore)} un an plus tôt) sur ${nf.format(x.C.hectares)} hectares.` : ""} ${m.fresh >= w.fresh ? "La construction récente y est soutenue : un terrain à bâtir bien situé et équipé y trouve des acquéreurs qui ont un projet." : "La construction neuve y reste mesurée : un terrain à bâtir équipé est un bien recherché par les acheteurs qui veulent construire dans le secteur."}`,
    );
  else if (s.stock === "shops")
    p.push(
      `Au 1er janvier ${x.year}, la commune ${ctx.de(c.commune)} compte ${nf.format(m.shops)} maisons de commerce, pour ${nf.format(m.houses)} maisons d’habitation.`,
      `${m.shops >= 100 ? "Le commerce de proximité y occupe une place importante : un rez commercial bien situé intéresse aussi bien un commerçant qu’un investisseur." : "Les maisons de commerce y sont peu nombreuses : un rez commercial avec logement est un bien rare, qui intéresse un commerçant, un indépendant ou un investisseur."}`,
    );
  else if (s.stock === "inherited")
    p.push(
      `Au 1er janvier ${x.year}, ${m.old} % des maisons de la commune ${ctx.de(c.commune)} ont été érigées avant 1919 (${w.old} % en Wallonie) et ${m.heating} % sont équipées du chauffage central (${w.heating} %).`,
      "Une maison reçue en succession a souvent été habitée longtemps par la même personne : un état des lieux technique (chauffage, électricité, toiture) permet aux héritiers de décider ensemble, en connaissant le bien.",
    );
  const html = `<section class="block"><h2>${esc(s.local.stockTitle ? ctx.fill(s.local.stockTitle, place, c) : "Le parc immobilier " + place.de)}</h2>
${p.map((t) => `<p>${esc(t)}</p>`).join("\n")}
<p class="section-more"><a href="${housingRoute(c)}">Le parc immobilier ${esc(place.de)} en chiffres</a></p>
</section>`;
  return { html, facts: 2 };
}

const housingRoute = (c) => `/secteurs/${c.id}/parc-immobilier/`;
module.exports = { village, villageRows, villageSentence, stockOf, stockTable, readings, stockBlock, housingRoute, profile, STATBEL_POP, STATBEL_STOCK, nf, pct };
