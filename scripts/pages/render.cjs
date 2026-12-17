/* HTML of the generated pages. Every local sentence is built from a value of
   data/zones.json or data/local.json; when a value is missing the sentence is
   left out, never replaced by a guess. */
const P = require("../partials.cjs");
const E = require("./emblems.cjs");
const T = require("./stories.cjs");
const F = require("./figures.cjs");
const { esc } = P;
const nf = new Intl.NumberFormat("fr-BE");
const TEL = { href: "tel:+32493057184", label: "0493 05 71 84" };
const GEOPORTAL = "https://geoportail.wallonie.be/walonmap";

/* ── Small components ──────────────────────────────────────────────── */
const ext = (href, label) =>
  `<a href="${esc(href)}" rel="noopener noreferrer" target="_blank">${esc(label)} <span aria-hidden="true">↗</span></a>`;
const list = (items, cls = "") =>
  items.length ? `<ul${cls ? ` class="${cls}"` : ""}>\n${items.map((i) => `<li>${i}</li>`).join("\n")}\n</ul>` : "";
const paragraphs = (ps = []) => ps.map((p) => `<p>${esc(p)}</p>`).join("\n");
const steps = (rows) =>
  `<ol class="step-list">\n${rows
    .map(([t, d], i) => `<li><span class="step-n" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span><div><strong>${esc(t)}</strong><p>${esc(d)}</p></div></li>`)
    .join("\n")}\n</ol>`;
const faq = (rows, title = "Questions fréquentes") =>
  rows.length
    ? `<section class="block faq"><h2>${esc(title)}</h2>\n${rows
        .map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${a}</p></details>`)
        .join("\n")}\n</section>`
    : "";
const linkGrid = (links, cls = "") =>
  `<ul class="link-grid${cls ? " " + cls : ""}">\n${links.map(([href, label, sub]) => `<li><a href="${href}"><strong>${esc(label)}</strong>${sub ? `<span>${esc(sub)}</span>` : ""}</a></li>`).join("\n")}\n</ul>`;
const chips = (links) =>
  `<ul class="zone-chips">\n${links.map(([href, label]) => `<li><a href="${href}">${esc(label)}</a></li>`).join("\n")}\n</ul>`;
function sections(rows = []) {
  return rows
    .map(
      (s) => `<section class="block"><h2>${esc(s.h2)}</h2>
${paragraphs(s.p)}
${s.steps ? steps(s.steps) : ""}
${s.list ? list(s.list.map(esc)) : ""}
${s.after ? `<p>${esc(s.after)}</p>` : ""}${s.link ? `
<p class="section-more">${ext(s.link[1], s.link[0])}</p>` : ""}${s.more ? `
<p class="section-more">À lire aussi : <a href="${s.more[1]}">${esc(s.more[0])}</a></p>` : ""}
</section>`,
    )
    .join("\n");
}
/* `mark` is the local emblem of a commune or village page, when a sourced landmark carries one. */
const intro = ({ eyebrow, h1, lead, mark = "" }) => `<section class="page-intro${mark ? " has-mark" : ""}">
<div>
<p class="eyebrow">${esc(eyebrow)}</p>
<h1>${esc(h1)}</h1>
<p class="intro">${esc(lead)}</p>
</div>${mark ? "\n" + mark : ""}
</section>`;
const localMark = (ctx, c, l) => E.mark(E.pick(knowledge(ctx, c).landmarks, l && l.name, P.key));
function cta(title, text, href, label) {
  return `<section class="callout">
<div><h2>${esc(title)}</h2><p class="intro">${esc(text)}</p></div>
<div class="callout-actions"><a class="button" href="${href}">${esc(label)} <span aria-hidden="true">↗</span></a><a class="button ghost" href="${TEL.href}">${TEL.label}</a></div>
</section>`;
}
const estimateLocality = (l) => "/estimation/?commune=" + encodeURIComponent(l.name);

/* ── Sourced local facts ───────────────────────────────────────────── */
const host = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};
class Sources {
  constructor(collectedOn) {
    this.rows = new Map();
    this.collectedOn = collectedOn;
  }
  add(url, label) {
    /* One line per kind of fact and per site, whatever the number of pages read. */
    if (!url || !/^https:\/\//.test(url)) return;
    const seen = [...this.rows].some(([u, l]) => l === label && host(u) === host(url));
    if (!seen) this.rows.set(host(url) === "fr.wikipedia.org" ? "https://fr.wikipedia.org/" + "#" + label : url, label);
  }
  html() {
    if (!this.rows.size) return "";
    const items = [...this.rows].map(([url, label]) => `<li>${esc(label)} : ${ext(url.split("#")[0], host(url) === "fr.wikipedia.org" ? "Wikipédia" : host(url))}</li>`);
    const date = this.collectedOn ? ` Informations relevées le ${esc(frDate(this.collectedOn))}.` : "";
    return `<section class="block sources"><h2>Sources</h2>\n<ul>\n${items.join("\n")}\n</ul>\n<p class="quiet">Ces repères proviennent de sources publiques.${date} Signalez-nous une information devenue inexacte.</p></section>`;
  }
}
const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
function frDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
  if (!m) return iso || "";
  return `${m[3] === "01" ? "1er" : Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
}
/* What is known and sourced about a commune, restricted to targeted
   localities: a station or a landmark of an excluded centre is never shown. */
function knowledge(ctx, c) {
  const L = ctx.data.local.communes[c.id] || {};
  const targeted = new Set(P.targetedLocalities(c).map((l) => P.key(l.name)));
  const inScope = (loc) => (loc ? targeted.has(P.key(loc)) : !c.publicLabel);
  return {
    L,
    stations: (L.stations || []).filter((s) => inScope(s.locality)),
    landmarks: (L.landmarks || []).filter((s) => inScope(s.locality)),
    beaux: (L.beauxVillages || []).filter((n) => targeted.has(P.key(n))),
    locality: (name) => {
      const hit = Object.entries(L.localities || {}).find(([n]) => P.key(n) === P.key(name));
      return hit ? hit[1] || {} : {};
    },
  };
}
function factRows(ctx, c, src) {
  const k = knowledge(ctx, c),
    L = k.L,
    rows = [];
  let facts = 0;
  const codes = c.postalCodes.filter((p) => P.targetedLocalities(c).some((l) => l.postalCode === p));
  rows.push(["Province", esc(c.province) + (L.arrondissement ? ` · arrondissement ${esc(ctx.de(L.arrondissement))}` : "")]);
  rows.push([codes.length > 1 ? "Codes postaux" : "Code postal", codes.join(" · ")]);
  if (L.population && L.population.value) {
    rows.push(["Population de la commune", `${nf.format(L.population.value)} habitants${L.population.date ? ` au ${esc(frDate(L.population.date))}` : ""}`]);
    src.add(L.population.source, "Population");
    facts++;
  }
  if (k.stations.length) {
    rows.push([k.stations.length > 1 ? "Gares SNCB" : "Gare SNCB", k.stations.map((s) => esc(s.name) + (s.line ? ` (ligne ${esc(String(s.line))})` : "")).join(", ")]);
    k.stations.forEach((s) => src.add(s.source, "Gares"));
    facts++;
  }
  if (k.beaux.length) {
    rows.push(["Plus Beaux Villages de Wallonie", k.beaux.map(esc).join(", ")]);
    facts++;
  }
  return { rows, facts, k };
}
const dl = (rows) => `<dl class="facts">\n${rows.map(([t, d]) => `<div><dt>${esc(t)}</dt><dd>${d}</dd></div>`).join("\n")}\n</dl>`;

function adminBlock(ctx, c, src, title) {
  const L = ctx.data.local.communes[c.id] || {};
  if (!L.adminAddress && !L.urbanismeUrl && !L.website) return { html: "", facts: 0 };
  const parts = [];
  if (L.adminAddress) parts.push(`<p><strong>Administration communale ${esc(ctx.de(c.commune))}</strong><br />${esc(L.adminAddress)}</p>`);
  const links = [];
  if (L.urbanismeUrl) links.push(ext(L.urbanismeUrl, "Service d’urbanisme de la commune"));
  if (L.website) links.push(ext(L.website, "Site officiel de la commune"));
  if (links.length) parts.push(`<p class="inline-links">${links.join(" ")}</p>`);
  src.add(L.urbanismeUrl || L.website, "Administration communale");
  return {
    html: `<section class="block"><h2>${esc(title)}</h2>
<p>Les renseignements urbanistiques d’un bien sont délivrés par la commune où il se situe. Ils indiquent notamment l’affectation au plan de secteur et les permis délivrés ; le notaire ou l’agent immobilier les demande en vue du compromis.</p>
<div class="note-card">${parts.join("\n")}</div>
</section>`,
    facts: (L.adminAddress ? 1 : 0) + (L.urbanismeUrl ? 1 : 0),
  };
}
function marketBlock(ctx, c, src, kind = "houses") {
  /* Official prices stay in data/local.json but are shown only once Martin has
     agreed: a commune-wide median must not be read as a personal estimate. */
  if (ctx.data.editorial.showMarketStatistics !== true) return { html: "", facts: 0 };
  const m = (ctx.data.local.communes[c.id] || {}).market;
  if (!m) return { html: "", facts: 0 };
  const rows = [];
  if (kind !== "apartments" && m.housesMedian)
    rows.push(["Maisons · prix médian", `${nf.format(m.housesMedian)} €${m.housesTransactions ? ` · ${nf.format(m.housesTransactions)} ventes` : ""}`]);
  if (kind !== "houses-only" && m.apartmentsMedian)
    rows.push(["Appartements · prix médian", `${nf.format(m.apartmentsMedian)} €${m.apartmentsTransactions ? ` · ${nf.format(m.apartmentsTransactions)} ventes` : ""}`]);
  if (!rows.length) return { html: "", facts: 0 };
  src.add(m.source, "Prix de l’immobilier (Statbel)");
  return {
    html: `<section class="block"><h2>Les chiffres officiels pour la commune ${esc(ctx.de(c.commune))}</h2>
<p>Statbel, l’office belge de statistique, publie les prix des ventes enregistrées par commune${m.period ? ` (${esc(m.period)})` : ""}.</p>
${dl(rows)}
<p class="quiet">Un prix médian sépare les ventes en deux moitiés : il décrit la commune entière, pas votre bien. Seule une visite permet d’estimer une adresse précise.</p>
</section>`,
    facts: rows.length,
  };
}
const presence = (c, l) =>
  l && P.key(l.name) === "barbençon"
    ? "Martin Snauwaert est installé à Barbençon : c’est ici son point d’attache."
    : c.anchor
      ? "Martin Snauwaert est installé à Barbençon, dans l’entité de Beaumont : c’est son secteur d’attache."
      : `Martin Snauwaert est installé à Barbençon (Beaumont), à proximité ${l ? near(l.name) : c.publicLabel ? "de ces villages" : near(c.commune)}, et se déplace chez vous sur rendez-vous.`;
/* « de Thuin », « d’Erquelinnes », « du Roux ». */
const near = (n) => (/^Le /.test(n) ? "du " + n.slice(3) : /^Les /.test(n) ? "des " + n.slice(4) : /^[aeiouyàâéèêëîïôöûü]/i.test(n) ? "d’" + n : "de " + n);

/* ── Service pages ─────────────────────────────────────────────────── */
function serviceHub(ctx, s) {
  const links = ctx.communes.map((c) => [ctx.has(`/${s.slug}/${c.id}/`) ? `/${s.slug}/${c.id}/` : P.communeRoute(c), P.publicName(c), c.province]);
  const others = ctx.data.services.filter((x) => x.id !== s.id).map((x) => [`/${x.slug}/`, x.label]);
  const guides = ctx.data.guides.filter((g) => (g.related || []).includes(s.id)).map((g) => [`/guides/${g.slug}/`, g.short || g.h1]);
  return `${intro({ eyebrow: s.hub.eyebrow, h1: s.hub.h1, lead: s.hub.intro })}
<div class="content wide">
${sections(s.hub.sections)}
<section class="block"><h2>${esc(s.label)} : par commune</h2>
<p>Martin est installé à Barbençon et se déplace dans les communes ci-dessous. Chaque page reprend les villages couverts et les repères utiles.</p>
${linkGrid(links)}
</section>
${faq(s.hub.faq)}
${guides.length ? `<section class="block"><h2>Pour aller plus loin</h2>\n${chips(guides)}\n</section>` : ""}
<section class="block"><h2>Autres prestations</h2>\n${chips(others)}\n</section>
${cta("Parlons de votre bien", "Un premier échange, sans document à préparer.", "/estimation/", "Votre projet")}
</div>`;
}

/* Local angle of a service: each line needs the matching local value. */
function angle(ctx, s, c, l, src) {
  const k = knowledge(ctx, c),
    L = k.L,
    items = [];
  const names = P.targetedLocalities(c).map((x) => x.name);
  const here = l ? "à " + l.name : c.publicLabel ? "dans ces villages" : "à " + c.commune;
  const loc = l ? k.locality(l.name) : null;
  const stations = l ? k.stations.filter((x) => P.key(x.locality || "") === P.key(l.name)) : k.stations;
  let facts = 0;
  const station = () => {
    if (!stations.length) return;
    stations.forEach((x) => src.add(x.source, "Gares"));
    facts++;
    return stations.map((x) => esc(x.name)).join(", ");
  };
  if (loc && loc.note) {
    items.push(`<strong>${esc(l.name)}</strong> : ${esc(loc.note)}.`);
    src.add(loc.source, "Repères du village");
    facts++;
  }
  const urb = L.urbanismeUrl ? ext(L.urbanismeUrl, `service d’urbanisme de la commune ${ctx.de(c.commune)}`) : `service d’urbanisme de la commune ${esc(ctx.de(c.commune))}`;
  if (L.urbanismeUrl) {
    src.add(L.urbanismeUrl, "Administration communale");
    facts++;
  }
  if (s.id === "estimation") {
    if (!l && names.length > 1)
      items.push(`L’adresse précise, parmi les ${names.length} villages couverts (${names.map(esc).join(", ")}). La demande n’est pas la même de l’un à l’autre.`);
    if (l) items.push(`L’adresse précise ${here} : rue, voisinage, accès et environnement immédiat.`);
    const st = station();
    if (st) items.push(`La proximité d’une gare SNCB (${st}), relevée parmi les éléments de situation.`);
    items.push(`La situation urbanistique, vérifiée auprès du ${urb}.`);
    items.push("L’état du bien, ses surfaces, son certificat PEB et les travaux à prévoir, constatés lors de la visite.");
  } else if (s.id === "vendre-maison") {
    items.push(`Les renseignements urbanistiques se demandent au ${urb}.`);
    items.push("Le certificat PEB, le procès-verbal de contrôle électrique et l’extrait conforme de la BDES se préparent avant la mise en vente : ce sont des obligations wallonnes, identiques dans toutes les communes.");
    const st = station();
    if (st) items.push(`La proximité d’une gare SNCB (${st}) peut figurer dans l’annonce lorsqu’elle est exacte pour votre maison.`);
    items.push(`La maison est présentée dans le <a href="${P.CATALOGUE_URL}" rel="noopener noreferrer" target="_blank">catalogue du réseau Connexion Immo <span aria-hidden="true">↗</span></a>.`);
  } else if (s.id === "vendre-terrain") {
    items.push(`L’affectation du terrain au plan de secteur se consulte sur ${ext(GEOPORTAL, "WalOnMap, le géoportail de la Wallonie")}.`);
    items.push(`Les renseignements urbanistiques et le certificat d’urbanisme se demandent au ${urb}.`);
    items.push("La même carte régionale indique l’aléa d’inondation, à vérifier avant d’annoncer un prix.");
    items.push("L’équipement de la parcelle (voirie, eau, électricité, égouttage) et ses limites se vérifient sur place.");
    src.add(GEOPORTAL, "Plan de secteur et aléa d’inondation");
  } else if (s.angleItems) {
    const place = l ? ctx.placeOfLocality(l) : ctx.placeOfCommune(c);
    s.angleItems.forEach((t) => items.push(esc(ctx.fill(t, place, c))));
    if (s.stock === "inherited" && L.justice) {
      const j = L.justice.justiceDePaix || {};
      const seats = (L.justice.cantonSeats || []).map((x) => esc(x.address || x.name)).join(" ou ");
      items.push(`Lorsqu’un héritier est mineur ou protégé, la vente demande l’autorisation de la ${j.url ? ext(j.url, j.name) : esc(j.name)}${j.address ? `, ${esc(j.address)}` : seats ? ` (greffes : ${seats})` : ""}, compétente pour la commune ${esc(ctx.de(c.commune))}.`);
      src.add(j.url || L.justice.source, "Justice de paix compétente");
      facts++;
    }
    items.push(`Les renseignements urbanistiques se demandent au ${urb}.`);
    const st = station();
    if (st) items.push(`Une gare SNCB dans la commune (${st}) : un atout pour les acheteurs qui travaillent en ville.`);
  } else if (s.id === "vendre-appartement") {
    items.push("Les informations de la copropriété se demandent au syndic de l’immeuble avant le compromis.");
    items.push(`Les renseignements urbanistiques se demandent au ${urb}.`);
    const st = station();
    if (st) items.push(`La proximité d’une gare SNCB (${st}) compte pour une partie des acheteurs d’appartements.`);
  } else {
    items.push(esc(presence(c, l)));
    items.push("Agent immobilier agréé IPI n° 513.699, membre du réseau Connexion Immo.");
    if (!l && names.length > 1) items.push(`Villages couverts : ${names.map(esc).join(", ")}.`);
    items.push(`Pour un bien ${here}, la situation urbanistique se vérifie auprès du ${urb}.`);
  }
  return { html: list(items), facts };
}

function localFaq(ctx, s, c, l) {
  const L = ctx.data.local.communes[c.id] || {};
  const place = l ? ctx.placeOfLocality(l) : ctx.placeOfCommune(c);
  const rows = [];
  if (l)
    rows.push([`À quelle commune appartient ${l.name} ?`, esc(`${l.name} fait partie de la commune ${ctx.de(c.commune)} (province ${c.province === "Hainaut" ? "de Hainaut" : "de Namur"}), code postal ${l.postalCode}${l.postalName ? `, libellé postal « ${l.postalName} »` : ""}. Les démarches d’urbanisme se font auprès de cette commune.`)]);
  if (L.adminAddress)
    rows.push([`Où demander les renseignements urbanistiques pour un bien ${place.a} ?`, esc(`À l’administration communale ${ctx.de(c.commune)}, ${L.adminAddress}. En pratique, le notaire ou l’agent immobilier s’en charge.`)]);
  if (!l && P.targetedLocalities(c).length > 1)
    rows.push([c.publicLabel ? `Quels villages de la commune ${ctx.de(c.commune)} sont couverts ?` : `Quels villages sont couverts dans la commune ${ctx.de(c.commune)} ?`, esc(P.targetedLocalities(c).map((x) => x.name).join(", ") + ".")]);
  return rows;
}

function serviceCommune(ctx, s, c) {
  const place = ctx.placeOfCommune(c),
    src = new Sources(ctx.data.local.collectedOn),
    f = (t) => ctx.fill(t, place, c);
  const a = angle(ctx, s, c, null, src);
  const fr = factRows(ctx, c, src);
  src.add((ctx.data.local.communes[c.id] || {}).adminAddressSource, "Administration communale");
  const market = s.id === "estimation" || s.id === "vendre-maison" ? marketBlock(ctx, c, src, "houses-only") : s.id === "vendre-appartement" ? marketBlock(ctx, c, src, "apartments") : { html: "", facts: 0 };
  const stock = F.stockBlock(ctx, s, c, src);
  const near = ctx.neighbours(ctx.data, c).filter((n) => ctx.has(`/${s.slug}/${n.id}/`)).map((n) => [`/${s.slug}/${n.id}/`, P.publicName(n)]);
  const villages = s.localityPages
    ? P.targetedLocalities(c).map((l) => [`/${s.slug}/${c.id}/${P.slug(l.name)}/`, l.name]).filter(([href]) => ctx.has(href))
    : [];
  const others = ctx.data.services.filter((x) => x.id !== s.id).map((x) => [ctx.best(x, c), x.label]);
  const html = `${intro({ eyebrow: f(s.local.eyebrow), h1: f(s.local.h1), lead: f(s.local.lead), mark: localMark(ctx, c) })}
<div class="content wide">
<section class="block"><h2>${esc(f(s.local.angleTitle))}</h2>
${a.html}
</section>
<section class="block"><h2>Repères : ${esc(place.lieu)}</h2>
${dl(fr.rows)}
<p>${s.id === "agent" ? "" : esc(presence(c)) + " "}<a href="${P.communeRoute(c)}">Le secteur ${esc(place.lieu)} en détail</a>.</p>
</section>
${market.html}
${stock.html}
<section class="block"><h2>${esc(s.local.summaryTitle)}</h2>
${list(s.local.summary.map(esc), "check-list")}
<p><a href="/${s.slug}/">${esc(s.label)} : la prestation en détail</a>.</p>
</section>
${villages.length ? `<section class="block"><h2>${esc(s.label)} : village par village</h2>\n${chips(villages)}\n</section>` : ""}
${faq(localFaq(ctx, s, c, null))}
${near.length ? `<section class="block"><h2>${esc(s.label)} dans les communes voisines</h2>\n${chips(near)}\n</section>` : ""}
<section class="block"><h2>Autres prestations ${esc(place.a)}</h2>\n${chips(others)}\n</section>
${src.html()}
${cta(f(s.local.cta), "Un premier échange, sans document à préparer.", P.estimateHref(c), "Votre projet")}
</div>`;
  /* The address of the commune administration, given in the questions above,
     is a sourced local fact like the others. */
  const admin = (ctx.data.local.communes[c.id] || {}).adminAddress ? 1 : 0;
  return { html, facts: a.facts + fr.facts + market.facts + stock.facts + admin };
}

function serviceLocality(ctx, s, c, l) {
  const place = ctx.placeOfLocality(l),
    cplace = ctx.placeOfCommune(c),
    src = new Sources(ctx.data.local.collectedOn),
    f = (t) => ctx.fill(t, place, c);
  const a = angle(ctx, s, c, l, src);
  const lf = localityFacts(ctx, c, l, src);
  const siblings = P.targetedLocalities(c)
    .filter((x) => x.name !== l.name)
    .map((x) => [`/${s.slug}/${c.id}/${P.slug(x.name)}/`, x.name])
    .filter(([href]) => ctx.has(href));
  const html = `${intro({ eyebrow: f(s.local.eyebrow), h1: f(s.local.h1), lead: f(s.local.lead), mark: localMark(ctx, c, l) })}
<div class="content wide">
<section class="block"><h2>${esc(f(s.local.angleTitle))}</h2>
${a.html}
</section>
<section class="block"><h2>Repères : ${esc(l.name)}</h2>
${dl(lf.rows)}
${F.villageSentence(ctx, c, l) ? `<p>${esc(F.villageSentence(ctx, c, l))}</p>` : ""}
<p>${esc(presence(c, l))} <a href="${P.localityRoute(c, l)}">${esc(l.name)} en détail</a>.</p>
</section>
<section class="block"><h2>${esc(s.local.summaryTitle)}</h2>
${list(s.local.summary.map(esc), "check-list")}
<p><a href="/${s.slug}/${c.id}/">${esc(s.label)} ${esc(cplace.a)}</a> · <a href="/${s.slug}/">la prestation en détail</a>.</p>
</section>
${faq(localFaq(ctx, s, c, l))}
${siblings.length ? `<section class="block"><h2>${esc(s.label)} dans les villages voisins</h2>\n${chips(siblings)}\n</section>` : ""}
${src.html()}
${cta(f(s.local.cta), "Un premier échange, sans document à préparer.", estimateLocality(l), "Votre projet")}
</div>`;
  /* Only what is specific to the village counts here. */
  return { html, facts: lf.facts };
}

/* ── Sector pages ──────────────────────────────────────────────────── */
function localityFacts(ctx, c, l, src) {
  const k = knowledge(ctx, c),
    info = k.locality(l.name),
    rows = [];
  let facts = 0;
  rows.push(["Commune", `<a href="${P.communeRoute(c)}">${esc(c.commune === P.publicName(c) ? c.commune : c.commune)}</a> · province ${c.province === "Hainaut" ? "de Hainaut" : "de Namur"}`]);
  rows.push(["Code postal", esc(l.postalCode) + (l.postalName ? ` (libellé postal : ${esc(l.postalName)})` : "")]);
  if (info.formerCommune === true) {
    rows.push(["Statut", `Ancienne commune, aujourd’hui section de la commune ${esc(ctx.de(c.commune))}`]);
    src.add(info.source, "Repères du village");
    facts++;
  } else if (l.kind === "hameau" || info.formerCommune === false) {
    rows.push(["Statut", `Hameau de la commune ${esc(ctx.de(c.commune))}`]);
  }
  if (info.note) {
    rows.push(["À savoir", esc(info.note)]);
    src.add(info.source, "Repères du village");
    facts++;
  }
  const st = k.stations.filter((x) => P.key(x.locality || "") === P.key(l.name));
  if (st.length) {
    rows.push(["Gare SNCB", st.map((s) => esc(s.name) + (s.line ? ` (ligne ${esc(String(s.line))})` : "")).join(", ")]);
    st.forEach((s) => src.add(s.source, "Gares"));
    facts++;
  }
  if (k.beaux.some((n) => P.key(n) === P.key(l.name))) {
    rows.push(["Label", "Membre des Plus Beaux Villages de Wallonie"]);
    src.add("https://www.beauxvillages.be/", "Plus Beaux Villages de Wallonie");
    facts++;
  }
  const vr = F.villageRows(ctx, c, l, src);
  rows.push(...vr.rows);
  facts += vr.facts;
  const lm = k.landmarks.filter((x) => P.key(x.locality || "") === P.key(l.name));
  if (lm.length) {
    rows.push(["Repères", lm.map((x) => esc(x.text)).join(" ; ")]);
    lm.forEach((x) => src.add(x.source, "Repères locaux"));
    facts += lm.length;
  }
  return { rows, facts };
}

function commune(ctx, c) {
  const place = ctx.placeOfCommune(c),
    src = new Sources(ctx.data.local.collectedOn);
  const fr = factRows(ctx, c, src),
    k = fr.k;
  const villages = P.targetedLocalities(c).map((l) => [P.localityRoute(c, l), l.name, l.postalCode]);
  const own = villages.filter(([href]) => href !== P.communeRoute(c));
  k.landmarks.forEach((x) => src.add(x.source, "Repères locaux"));
  const admin = adminBlock(ctx, c, src, `Urbanisme : à qui s’adresser ${place.a}`);
  const market = marketBlock(ctx, c, src);
  const near = ctx.neighbours(ctx.data, c).map((n) => [P.communeRoute(n), P.publicName(n)]);
  const services = ctx.data.services.map((s) => {
    const href = ctx.best(s, c);
    return [href, s.label, href === `/${s.slug}/` ? "La prestation" : place.lieu];
  });
  const lead = c.anchor
    ? "Beaumont est le secteur d’attache de Martin Snauwaert, installé à Barbençon. Voici les villages couverts, les repères utiles à un vendeur et les démarches locales."
    : `${presence(c)} Voici les villages couverts, les repères utiles à un vendeur et les démarches locales.`;
  const html = `${intro({ eyebrow: `Secteur · ${place.lieu}`, h1: `Vendre ou faire estimer un bien ${place.a}`, lead, mark: localMark(ctx, c) })}
<div class="content wide">
<section class="block"><h2>${esc(own.length ? "Les villages couverts" : "Le périmètre couvert")}</h2>
${c.publicLabel ? `<p>Dans la commune ${esc(ctx.de(c.commune))}, Martin intervient dans les villages ci-dessous.</p>` : ""}
${own.length ? linkGrid(own.map(([h, n, cp]) => [h, n, cp]), "compact") : ""}
${dl(fr.rows)}
</section>
${ctx.has(F.housingRoute(c)) ? `<p class="section-more"><a href="${F.housingRoute(c)}">Villages, maisons et logements ${esc(ctx.de(c.commune))} : le parc immobilier en chiffres</a></p>` : ""}
${k.landmarks.length ? `<section class="block"><h2>Repères du secteur</h2>\n${list(k.landmarks.map((x) => esc(x.text) + (x.locality ? ` <span class="quiet">(${esc(x.locality)})</span>` : "")))}\n</section>` : ""}
${admin.html}
${market.html}
<section class="block"><h2>Les prestations ${esc(place.a)}</h2>
${linkGrid(services)}
</section>
${faq(localFaq(ctx, { id: "sector" }, c, null))}
${near.length ? `<section class="block"><h2>Communes voisines couvertes</h2>\n${chips(near)}\n</section>` : ""}
${src.html()}
${cta(`Un bien ${place.a} ?`, "Indiquez sa localité et votre calendrier : Martin vous rappelle.", P.estimateHref(c), "Votre projet")}
</div>`;
  return { html, facts: fr.facts + k.landmarks.length + admin.facts + market.facts + (near.length ? 1 : 0) };
}

function locality(ctx, c, l) {
  const place = ctx.placeOfLocality(l),
    cplace = ctx.placeOfCommune(c),
    src = new Sources(ctx.data.local.collectedOn);
  const lf = localityFacts(ctx, c, l, src);
  const admin = adminBlock(ctx, c, src, `Urbanisme : à qui s’adresser pour un bien ${place.a}`);
  const siblings = P.targetedLocalities(c)
    .filter((x) => x.name !== l.name)
    .map((x) => [P.localityRoute(c, x), x.name]);
  const services = ctx.data.services.map((s) => {
    const href = ctx.best(s, c, l);
    return [href, s.label, href === `/${s.slug}/` ? "La prestation" : href.endsWith(`/${P.slug(l.name)}/`) ? l.name : cplace.lieu];
  });
  const html = `${intro({ eyebrow: `${cplace.lieu} · ${l.postalCode}`, h1: `Vendre ou faire estimer un bien ${place.a}`, mark: localMark(ctx, c, l), lead: `${presence(c, l)} Voici les repères utiles pour un bien situé ${place.a}.` })}
<div class="content wide">
<section class="block"><h2>${esc(l.name)} en bref</h2>
${dl(lf.rows)}
${F.villageSentence(ctx, c, l) ? `<p>${esc(F.villageSentence(ctx, c, l))} <a href="${F.housingRoute(c)}">Les villages et les maisons ${esc(ctx.de(c.commune))} en chiffres</a>.</p>` : ""}
</section>
${admin.html}
<section class="block"><h2>Les prestations pour un bien ${esc(place.a)}</h2>
${linkGrid(services)}
</section>
${faq(localFaq(ctx, { id: "sector" }, c, l))}
${siblings.length ? `<section class="block"><h2>Autres localités : ${esc(cplace.lieu)}</h2>\n${chips(siblings)}\n</section>` : ""}
${src.html()}
${cta(`Un bien ${place.a} ?`, "Indiquez votre calendrier : Martin vous rappelle.", estimateLocality(l), "Votre projet")}
</div>`;
  return { html, facts: lf.facts };
}

/* ── Guides ────────────────────────────────────────────────────────── */
function urbanismeTable(ctx) {
  const rows = ctx.communes
    .map((c) => ({ c, L: ctx.data.local.communes[c.id] || {} }))
    .filter(({ L }) => L.adminAddress || L.urbanismeUrl);
  if (!rows.length) return "";
  return `<div class="table-wrap"><table class="data-table">
<thead><tr><th scope="col">Commune</th><th scope="col">Administration communale</th><th scope="col">Service</th></tr></thead>
<tbody>
${rows
  .map(
    ({ c, L }) =>
      `<tr><th scope="row"><a href="${P.communeRoute(c)}">${esc(c.commune)}</a></th><td>${esc(L.adminAddress || "—")}</td><td>${L.urbanismeUrl ? ext(L.urbanismeUrl, "Urbanisme") : L.website ? ext(L.website, "Site communal") : "—"}</td></tr>`,
  )
  .join("\n")}
</tbody></table></div>`;
}
/* A photograph of a section: the three files of public/assets (jpg, and webp
   in two widths), its text alternative, and the credit its licence asks for. */
const figure = (g) => `<figure class="photo">
<picture>
<source type="image/webp" srcset="${g.src}-640.webp 640w, ${g.src}-1120.webp 1120w" sizes="(max-width: 760px) 100vw, 720px" />
<img src="${g.src}.jpg" width="${g.width}" height="${g.height}" loading="lazy" decoding="async" alt="${esc(g.alt)}" />
</picture>
<figcaption>${esc(g.caption)} Photo : ${ext(g.credit[1], g.credit[0])}, ${ext(g.licence[1], g.licence[0])}${g.change ? `, ${esc(g.change)}` : ""}.</figcaption>
</figure>`;
/* Body of a guide or of an article. `more` is a contextual link to a page of the site. */
const editorialBody = (ctx, rows = []) =>
  rows
    .map(
      (s) => `<section class="block"><h2>${esc(s.h2)}</h2>
${paragraphs(s.p)}
${s.figure ? figure(s.figure) : ""}
${s.steps ? steps(s.steps) : ""}
${s.list ? list(s.list.map(esc)) : ""}
${s.table === "urbanisme" ? urbanismeTable(ctx) : ""}
${s.after ? `<p>${esc(s.after)}</p>` : ""}${s.more ? `
<p class="section-more">À lire aussi : <a href="${ctx.internal(s.more[1])}">${esc(s.more[0])}</a></p>` : ""}
</section>`,
    )
    .join("\n");
/* Date line of a dated content. No author is named before their role is validated. */
const dateline = (x) =>
  `<p class="dateline">${esc(T.CATEGORIES[x.category])} · publié le <time datetime="${x.publishedOn}">${esc(frDate(x.publishedOn))}</time>${
    x.updatedOn && x.updatedOn > x.publishedOn ? ` · mis à jour le <time datetime="${x.updatedOn}">${esc(frDate(x.updatedOn))}</time>` : ""
  }</p>`;
/* Themes of the library of practical guides (data/guides-library.json). */
const THEMES = {
  documents: "Documents, PEB et urbanisme",
  prix: "Prix, estimation et négociation",
  vente: "Mise en vente et signature",
  famille: "Famille et situations de vie",
  cas: "Les cas particuliers",
  fiscalite: "Fiscalité, frais et financement",
  biens: "Biens particuliers",
  acheteurs: "Les acheteurs et vos choix de vente",
};
/* A theme may introduce itself and point to guides of other themes that
   belong to it as well: the guides keep their own theme, nothing moves. */
const THEME_LEADS = {
  cas: "Un décès ou une séparation avant l’acte, un sinistre, un droit de préemption : des situations rares, que le compromis et la loi ont prévues. Voici comment chacune se règle.",
};
const THEME_ALSO = {
  cas: [
    "acheteur-se-retire",
    "droit-preemption-wallonie",
    "conjoint-survivant-logement",
    "renoncer-succession-maison",
    "vendre-bien-heritier-mineur",
    "vendre-bien-personne-protegee",
    "vendre-bien-indivision",
    "vendre-maison-viager",
    "vendre-apres-sinistre",
  ],
};
const alsoOf = (ctx, theme) =>
  (THEME_ALSO[theme] || []).map((slug) => ctx.data.guides.find((x) => x.slug === slug)).filter(Boolean);
function guide(ctx, g) {
  const src = (g.sources || []).map(([label, url]) => `<li>${ext(url, label)}</li>`);
  const related = ctx.data.services.filter((s) => (g.related || []).includes(s.id)).map((s) => [`/${s.slug}/`, s.label]);
  /* A guide of the library links to its own theme; the first guides keep linking to each other. */
  const others = ctx.data.guides
    .filter((x) => x.slug !== g.slug && (x.theme || null) === (g.theme || null))
    .concat(alsoOf(ctx, g.theme).filter((x) => x.slug !== g.slug))
    .map((x) => [`/guides/${x.slug}/`, x.short || x.h1]);
  const body = editorialBody(ctx, g.sections);
  return `${intro({ eyebrow: g.eyebrow || "Guide vendeur", h1: g.h1, lead: g.intro })}
<div class="content wide">
${g.publishedOn ? dateline(g) + "\n" : ""}${g.weather ? T.weatherBlock({ link: false }) + "\n" : ""}${body}
${faq((g.faq || []).map(([q, a]) => [q, esc(a)]))}
${src.length ? `<section class="block sources"><h2>Sources officielles</h2>\n<ul>\n${src.join("\n")}\n</ul>\n<p class="quiet">Guide d’information générale, mis à jour le ${esc(frDate(g.updatedOn))}. Il ne remplace pas l’avis de votre notaire pour votre situation.</p></section>` : ""}
${related.length ? `<section class="block"><h2>Prestations liées</h2>\n${chips(related)}\n</section>` : ""}
${others.length ? `<section class="block"><h2>${g.theme ? "Dans le même thème : " + esc(THEMES[g.theme][0].toLowerCase() + THEMES[g.theme].slice(1)) : "Autres guides"}</h2>\n${chips(others)}\n${g.theme ? '<p class="section-more"><a href="/guides/">Tous les guides</a></p>' : ""}\n</section>` : ""}
${cta("Une question sur votre vente ?", "Martin fait le point avec vous, sans engagement de vendre.", "/estimation/", "Votre projet")}
</div>`;
}
function guideIndex(ctx) {
  return `${intro({ eyebrow: "Guides vendeurs", h1: "Guides pour préparer une vente immobilière en Wallonie", lead: "Des réponses pratiques, appuyées sur des sources officielles, aux questions qui reviennent avant une vente." })}
<div class="content wide">
${linkGrid(ctx.data.guides.filter((g) => !g.theme).map((g) => [`/guides/${g.slug}/`, g.short || g.h1, g.teaser || ""]), "guides")}
</div>
${Object.entries(THEMES)
  .map(([id, label]) => [id, label, ctx.data.guides.filter((g) => g.theme === id)])
  .filter(([, , rows]) => rows.length)
  .map(([id, label, rows]) => `<div class="content wide"><section class="block" aria-labelledby="theme-${id}"><h2 id="theme-${id}">${esc(label)}</h2>
${THEME_LEADS[id] ? `<p>${esc(THEME_LEADS[id])}</p>
` : ""}${linkGrid(rows.map((g) => [`/guides/${g.slug}/`, g.short || g.h1, g.teaser || ""]), "guides")}
${alsoOf(ctx, id).length ? `<p class="section-more">Aussi dans ces situations :</p>
${chips(alsoOf(ctx, id).map((g) => [`/guides/${g.slug}/`, g.short || g.h1]))}
` : ""}</section></div>`)
  .join("\n")}
${
  ctx.has(T.INDEX)
    ? `<section class="block stories-block" aria-labelledby="stories-title"><h2 id="stories-title">Actualités &amp; conseils</h2>
<p>Ce qui change pour les propriétaires, et des conseils au fil des saisons.</p>
${T.cards(T.latest(ctx.data))}
<p class="section-more"><a href="${T.INDEX}">Toutes les actualités et tous les conseils</a></p>
</section>`
    : ""
}
<div class="content wide">
${cta("Une question sur votre vente ?", "Martin fait le point avec vous, sans engagement de vendre.", "/estimation/", "Votre projet")}
</div>`;
}

/* ── Actualités & conseils ─────────────────────────────────────────── */
function article(ctx, a) {
  const src = a.sources.map(([label, url]) => `<li>${ext(url, label)}</li>`);
  const related = ctx.data.services.filter((s) => (a.related || []).includes(s.id)).map((s) => [`/${s.slug}/`, s.label]);
  const others = T.stories(ctx.data)
    .filter((x) => x.route !== T.articleRoute(a))
    .map((x) => [x.route, x.title]);
  return `${intro({ eyebrow: "Actualités & conseils", h1: a.h1, lead: a.intro })}
<div class="content wide">
${dateline(a)}
${editorialBody(ctx, a.sections)}
${faq((a.faq || []).map(([q, r]) => [q, esc(r)]))}
<section class="block sources"><h2>Sources officielles</h2>
<ul>
${src.join("\n")}
</ul>
<p class="quiet">Article d’information générale, publié le ${esc(frDate(a.publishedOn))} d’après les sources ci-dessus${a.updatedOn && a.updatedOn > a.publishedOn ? ` et mis à jour le ${esc(frDate(a.updatedOn))}` : ""}. Les règles et les montants peuvent évoluer : vérifiez votre situation auprès des organismes cités. Il ne remplace pas l’avis de votre notaire.</p></section>
${related.length ? `<section class="block"><h2>Prestations liées</h2>\n${chips(related)}\n</section>` : ""}
${others.length ? `<section class="block"><h2>À lire aussi</h2>\n${chips(others)}\n</section>` : ""}
${cta("Une question sur votre bien ?", "Martin fait le point avec vous, sans engagement de vendre.", "/estimation/", "Votre projet")}
</div>`;
}
function articleIndex(ctx) {
  const all = T.stories(ctx.data);
  const groups = Object.keys(T.CATEGORIES)
    .map((id) => [id, all.filter((s) => s.category === id)])
    .filter(([, rows]) => rows.length)
    .map(([id, rows]) => `<section class="block stories-block" aria-labelledby="cat-${id}"><h2 id="cat-${id}">${esc(T.CATEGORIES[id])}</h2>\n${T.cards(rows)}\n</section>`);
  return `${intro({ eyebrow: "Actualités & conseils", h1: "Actualités immobilières et conseils de saison en Wallonie", lead: "Ce qui change pour les propriétaires, expliqué simplement et daté, et des conseils pratiques au fil des saisons. Chaque article cite ses sources." })}
${groups.join("\n")}
<div class="content wide">
<section class="block"><h2>Les guides permanents</h2>
<p>Documents, étapes, frais, urbanisme : les règles qui ne dépendent ni de l’actualité ni de la saison sont dans les <a href="/guides/">guides vendeurs</a>.</p>
</section>
${cta("Une question sur votre bien ?", "Martin fait le point avec vous, sans engagement de vendre.", "/estimation/", "Votre projet")}
</div>`;
}
/* ── Housing stock of a commune ────────────────────────────────────── */
/* Links that follow the figures: the guides and services that answer what the
   local housing stock implies for a sale. Only pages of this build. */
function housingLinks(ctx, c, x) {
  const m = x.me,
    w = x.wal,
    out = [];
  const add = (href, label) => ctx.has(href) && !out.some(([h]) => h === href) && out.push([href, label]);
  if (m.detached >= w.detached) add(`/vendre-villa/${c.id}/`, "Vendre une villa quatre façades");
  if (m.terraced >= w.terraced - 10) add(`/vendre-maison-mitoyenne/${c.id}/`, "Vendre une maison mitoyenne");
  if (m.old >= w.old) {
    add(`/vendre-fermette/${c.id}/`, "Vendre une fermette");
    add("/guides/ameliorer-label-peb/", "Améliorer le label PEB avant de vendre");
    add("/guides/vendre-maison-humidite/", "Vendre une maison qui a connu l’humidité");
  }
  if (m.since1982 >= w.since1982) add("/guides/vendre-maison-recente/", "Vendre une maison récente");
  if (m.heating < w.heating) add("/guides/chaudiere-entretien-vente/", "Chauffage : les attestations utiles");
  add("/guides/trouver-certificateur-peb/", "Trouver un certificateur PEB");
  add(`/vendre-terrain/${c.id}/`, "Vendre un terrain");
  add(`/estimation-immobiliere/${c.id}/`, "Faire estimer un bien");
  return out;
}
function housing(ctx, c) {
  const x = F.stockOf(ctx, c);
  const place = ctx.placeOfCommune(c),
    src = new Sources(ctx.data.local.collectedOn);
  const S = x.S,
    C = x.C;
  src.add(S.population.source, F.STATBEL_POP);
  src.add(S.stock.source, F.STATBEL_STOCK);
  const name = ctx.de(c.commune);
  const villages = P.targetedLocalities(c)
    .map((l) => ({ l, v: F.village(ctx, c, l) }))
    .filter(({ v }) => v)
    .sort((a, b) => b.v.population - a.v.population);
  const dens = C.hectares ? Math.round((C.population * 100) / C.hectares) : null;
  const change = C.population - C.populationBefore;
  const vRows = villages
    .map(({ l, v }) => {
      const href = P.localityRoute(c, l);
      const d = v.populationBefore != null ? v.population - v.populationBefore : null;
      return `<tr><th scope="row"><a href="${href}">${esc(l.name)}</a></th><td>${F.nf.format(v.population)}</td><td>${d == null ? "—" : (d > 0 ? "+" : "") + F.nf.format(d)}</td><td>${F.nf.format(v.hectares)}</td><td>${v.density == null ? "—" : F.nf.format(v.density)}</td></tr>`;
    })
    .join("\n");
  const biggest = villages[0],
    densest = [...villages].sort((a, b) => (b.v.density || 0) - (a.v.density || 0))[0],
    widest = [...villages].sort((a, b) => b.v.hectares - a.v.hectares)[0];
  const villageText = [];
  if (villages.length > 1) {
    villageText.push(
      `${biggest.l.name} est le village le plus peuplé du périmètre couvert, avec ${F.nf.format(biggest.v.population)} habitants${densest.l.name !== biggest.l.name ? `, et ${densest.l.name} le plus densément bâti (${F.nf.format(densest.v.density)} habitants au km²)` : ""}. ${widest.l.name !== biggest.l.name ? `${widest.l.name}, avec ${F.nf.format(widest.v.hectares)} hectares, est le plus étendu : l’habitat y est plus dispersé, entre bois, prairies et hameaux.` : ""}`,
    );
  }
  const readings = F.readings(x, place.a === "à " + c.commune ? "à " + c.commune : "dans la commune " + name);
  const links = housingLinks(ctx, c, x);
  const scope = c.publicLabel
    ? `Les chiffres du parc de bâtiments portent sur la commune ${name} entière ; le tableau des villages ne reprend que les villages où Martin intervient.`
    : `Les chiffres portent sur la commune ${name} entière, villages compris.`;
  const html = `${intro({ eyebrow: `Secteur · ${place.lieu} · chiffres officiels`, h1: `Maisons et villages ${name} : le parc immobilier en chiffres`, lead: `Combien d’habitants dans chaque village, quels types de maisons, de quelle époque, avec quels équipements : les chiffres officiels de Statbel pour la commune ${name}, et ce qu’ils changent pour une vente.`, mark: localMark(ctx, c) })}
<div class="content wide">
<section class="block"><h2>Les villages en chiffres</h2>
<p>La commune ${name} compte ${F.nf.format(C.population)} habitants au 1er janvier ${S.population.year}, ${change === 0 ? "autant qu’un an plus tôt" : `pour ${F.nf.format(C.populationBefore)} un an plus tôt`}, sur ${F.nf.format(C.hectares)} hectares${dens != null ? `, soit ${F.nf.format(dens)} habitants au km²` : ""}.</p>
${villages.length ? `<div class="table-wrap"><table class="data-table">
<caption>Population par village au 1er janvier ${S.population.year}</caption>
<thead><tr><th scope="col">Village</th><th scope="col">Habitants</th><th scope="col">Sur un an</th><th scope="col">Hectares</th><th scope="col">Habitants au km²</th></tr></thead>
<tbody>
${vRows}
</tbody></table></div>` : ""}
${villageText.map((t) => `<p>${esc(t)}</p>`).join("\n")}
</section>
<section class="block"><h2>Les maisons ${esc(name)} : types, âge et équipements</h2>
<p>Au 1er janvier ${x.year}, le cadastre recense ${F.nf.format(x.me.buildings)} bâtiments dans la commune, dont ${F.nf.format(x.me.houses)} maisons d’habitation, et ${F.nf.format(x.me.dwellings)} logements.</p>
${F.stockTable(x, c.commune)}
${readings.map((t) => `<p>${esc(t)}</p>`).join("\n")}
</section>
<section class="block"><h2>Ce que ces chiffres changent pour votre vente</h2>
<p>Un acheteur compare toujours votre maison à celles du même type et de la même époque dans le secteur. Ces chiffres situent votre bien ; seule une visite permet de l’estimer.</p>
${chips(links)}
</section>
<section class="block"><h2>Lire ces chiffres</h2>
<p>${esc(scope)} Les habitants sont comptés par Statbel au 1er janvier, par section statistique : chaque village correspond à la section de l’ancienne commune qui porte son nom. Le parc de bâtiments provient de la statistique cadastrale (SPF Finances) : une maison y est classée selon sa construction (fermée, demi-fermée ou ouverte), et les fermes et châteaux sont comptés avec les maisons de type ouvert.</p>
<p><a href="${P.communeRoute(c)}">Le secteur ${esc(place.lieu)} en détail</a> · <a href="/estimation-immobiliere/">L’estimation immobilière</a></p>
</section>
${src.html()}
${cta(`Votre maison ${place.a}`, "Martin situe votre bien parmi ceux du secteur, sur place.", P.estimateHref(c), "Votre projet")}
</div>`;
  return { html, facts: 2 + Math.min(villages.length, 4) + 4 };
}
module.exports = { THEMES, THEME_ALSO, housing, serviceHub, serviceCommune, serviceLocality, commune, locality, guide, guideIndex, article, articleIndex, frDate, esc, faq, linkGrid, chips, intro, cta };
