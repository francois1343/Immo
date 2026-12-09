# SEO local — état au 25 novembre 2026

Le site est **en ligne et indexable** sur `https://immobiliermartin.be` depuis le 25 novembre 2026 : mode `live`, `robots.txt` ouvert (seul `/api/` est fermé), sitemap de toutes les pages approuvées, plus d’en-tête `X-Robots-Tag`. Toutes les familles de pages sont approuvées dans `data/editorial.json` ; les pages légales, le plan du site et la page 404 restent `noindex`.

## Pages générées

`npm run build` rend les pages locales avec Next.js à partir de `data/` ; aucun fichier HTML n'est entretenu à la main.

| Source | Rôle |
|---|---|
| `data/zones.json` | Communes, villages ciblés, exclusions (géographie validée) |
| `data/services.json` | Prestations : page principale et déclinaisons locales |
| `data/guides.json` | Guides vendeurs, avec leurs sources officielles |
| `data/local.json` | Repères locaux, chacun avec l'adresse de sa source |
| `data/editorial.json` | Validation éditoriale : familles ou pages approuvées, pages retenues |
| `data/reviews.json` | Lien vers les avis ; note et citations seulement si relevées et autorisées |

Familles de routes : `/{prestation}/`, `/secteurs/{commune}/`, `/secteurs/{commune}/{village}/`, `/{prestation}/{commune}/`, `/{prestation}/{commune}/{village}/` (estimation et vente de maison), `/guides/{guide}/`, plus `/plan-du-site/` et `404.html`.

Un village qui porte le nom de sa commune n'a pas de page propre. Un centre exclu (Couvin, Erquelinnes) n'a ni page ni mention « à … ». Aucune page n'attribue à Martin un bureau ailleurs qu'à Barbençon.

## Ce qui est publié, ce qui est mis de côté

Sur 363 déclinaisons possibles, le build en écrit 156. Les autres ne sont pas publiées, et aucune page n'y renvoie :

- **consolidées** dans leur page mère, parce qu'elles n'auraient fait que la répéter : « Agent immobilier » et « Vendre un terrain » par commune (la page de la commune en tient lieu), « Vendre une maison » par village (la page du village en tient lieu) ;
- **brouillons** : « Estimation » pour un village sans repères propres suffisants, « Vendre un appartement » dans une commune sans prix d'appartement publié par Statbel.

Le réglage est dans `data/services.json` (`communePages`, `localityPages`). Un village enrichi dans `data/local.json` retrouve sa page d'estimation au build suivant.

## Publication par phases

Chaque page complète porte une phase : 1 = prestations, guides, communes ; 2 = prestations par commune ; 3 = villages. L'approbation se donne **page par page** dans `approvedRoutes` de `data/editorial.json`, après relecture. `npm run editorial` résume l'avancement ; `npm run editorial -- --phase 1` liste les pages de la phase encore à approuver. Une page non approuvée reste `noindex` et hors du sitemap, même après le lancement.

## Contrôle qualité

`scripts/pages/quality.cjs` classe chaque page :

- `complete` : texte suffisant, assez de repères locaux sourcés qui lui sont propres, pas de quasi-copie d'une page de la même famille (similarité mesurée sur des suites de quatre mots) ;
- `to-review` : tout le reste. Une page à revoir n'est jamais proposée aux moteurs.

Une page n'est indexable que si elle est `complete`, **approuvée** dans `data/editorial.json`, et que le site est en mode `live`. Titre, H1, description ou adresse en double, lien interne cassé, image sans texte alternatif : le build échoue.

Rapports écrits dans `reports/` (hors dépôt, hors export) : `pages.csv` et `pages.json` (une ligne par page : statut, score, mots, repères, similarité, liens entrants, points à traiter), `summary.json`, `indexnow-urls.txt`.

## Passage en mode live

Un seul changement relu, dans le même commit :

1. `seo.config.json` : `origin` définitive, `mode: "live"`, chaque entrée de `publicationChecks` à `true` ;
2. `server.config.json` : retrait de l'en-tête `X-Robots-Tag` ;
3. `data/editorial.json` : familles ou pages approuvées, avec relecteur et date.

Le build refuse le mode `live` tant qu'une validation manque ou que l'en-tête est présent. Il écrit alors le sitemap (pages indexables seulement), un `robots.txt` ouvert et retire le bandeau d'aperçu.

## Données structurées

Chaque page porte un seul bloc JSON-LD : un graphe dont les nœuds se référencent par `@id` (`scripts/seo.cjs`).

| Nœud | Pages | Contenu |
|---|---|---|
| `WebSite` | toutes | nom du site, langue `fr-BE`, éditeur = l'agent |
| `WebPage` (`ContactPage` pour `/estimation/`, `CollectionPage` pour les index) | toutes | titre, description, adresse canonique, fil d'Ariane, dates d'un contenu daté |
| `RealEstateAgent` | toutes | les seules valeurs `verified` de `data/professional.json` : nom, adresse, téléphone, e-mail, TVA, IPI, réseau, profils sociaux (`sameAs`), communes et villages desservis |
| `BreadcrumbList` | toutes sauf l'accueil | le fil d'Ariane de la page |
| `Service` | prestations, communes, villages et leurs déclinaisons | prestation, prestataire, lieu desservi (le village, la commune, ou les villages ciblés quand le centre est exclu) |
| `Article` | actualités et guides datés | dates réelles, image, aucun auteur tant que `author` vaut `null` |
| `FAQPage` | pages qui affichent des questions | les questions et réponses lues dans la page elle-même, jamais d'autres |

Ni note, ni avis, ni horaires, ni coordonnées GPS : aucun n'est établi. `FAQPage` ne donne plus de résultat enrichi dans Google pour ce type de site, mais reste lu par Bing et par les moteurs de réponse. Open Graph : `og:type` `article` et dates pour les contenus datés, dimensions de l'image sociale (`socialImageSize` dans `seo.config.json`). Le sitemap ne porte `lastmod` que pour les contenus datés. La langue déclarée des pages est `fr-BE`.

## IndexNow et Search Console

La clé IndexNow est dans `seo.config.json` (`indexNow.key`, publique par nature) ; le build publie `/<clé>.txt` à la racine du site. `npm run indexnow` liste ce qui serait envoyé et n'envoie rien. `-- --send` n'envoie que si le site est en mode live, avec une clé configurée dont le fichier répond en ligne. IndexNow sert Bing et les moteurs participants. Google passe par Search Console, le sitemap et l'exploration normale ; l'API Indexing de Google ne concerne pas ces pages.

## Mise à jour des données locales

Population et prix : Statbel (annuel). Avant chaque mise à jour, vérifier aussi le statut de l'obligation amiante en Wallonie et les textes cités dans les guides.

Validation : `npm test`, puis `npm run build`.

## Actualités & conseils (lot du 23 novembre 2026)

| Source | Rôle |
|---|---|
| `data/articles.json` | Actualités datées (`/actualites/{article}/`) : date de publication réelle, sources officielles, pas d'auteur nommé avant validation |
| `data/guides.json` | Un guide qui porte `category` et `publishedOn` (guide de saison) apparaît aussi dans la rubrique |
| `data/seasons.json` | Les quatre « conseils de saison » de l'accueil |

`/actualites/` liste les contenus datés par catégorie ; une catégorie sans contenu n'est pas affichée. L'entrée de menu reste « Guides » : la page des guides présente les derniers contenus et le pied de page y mène.

Règles : `updatedOn` n'est rempli que si le fond a changé ; les données structurées `Article` reprennent ces dates et ne nomment aucun auteur tant que `author` vaut `null` ; un lien `more` d'une section doit pointer vers une page du site, sinon le build échoue. Les nouvelles pages suivent la règle commune : complètes, phase 1, jamais indexables sans approbation dans `data/editorial.json`.

Conseil de saison : saison du calendrier (hiver de décembre à février), jamais la météo ; le build refuse un texte qui décrit le temps qu'il fait. Les quatre conseils sont dans la page ; le build marque la saison de son jour (visible sans JavaScript) et `site.js` choisit celle du jour de la visite, sans déplacement de mise en page.

## Vie locale (24 novembre 2026)

Un guide de catégorie `local` présente un atout du secteur et le relie à la vente : `/guides/vendre-maison-lacs-eau-dheure/` (Lacs de l’Eau d’Heure). Chaque chiffre vient du site du domaine, cité dans `sources` ; les activités sont nommées par famille, sans horaires ni prix, qui changent. Les repères correspondants (barrage de la Plate Taille, lac, sentiers) sont dans `data/local.json` et nourrissent les pages de Froidchapelle, Boussu-lez-Walcourt, Erpion et Cerfontaine.

## Météo des lacs (24 novembre 2026)

Le bloc « Aux Lacs de l’Eau d’Heure » (accueil, sous le conseil de saison, et guide des lacs) affiche un pictogramme, la température et un message selon le temps de l’heure. Les prévisions viennent de MET Norway (CC BY 4.0, source créditée dans le bloc) et sont lues par le serveur (`pages/api/meteo.js`, logique dans `lib/weather.mjs`) : le navigateur ne parle qu’au site, la politique de sécurité reste fermée, la réponse est gardée trois heures comme le demande le service. Sans script ou sans réponse, le bloc garde sa ligne par défaut, qui mène au guide. Le conseil de saison, lui, reste celui du calendrier. Les messages sont dans `messageOf` ; un guide reçoit le bloc avec `"weather": true`.

## Lot de pages d’atterrissage (7 décembre 2026, branche `feat/landing-300`)

Environ 300 pages de plus, chacune portée par une information qu’aucune autre page du site ne donne. Rien n’est en production avant la vérification du patron.

| Source | Rôle |
|---|---|
| `data/statistics.json` | Chiffres officiels Statbel : habitants de chaque village au 1er janvier (et un an plus tôt), superficie, parc de bâtiments de chaque commune (types, époque, garages, chauffage) et de la Wallonie. Généré par `npm run open-data -- <secteurs N.txt> <secteurs N-1.txt> <building_stock_open_data.txt>` ; le build ne télécharge rien. |
| `data/local.json` (`justice`) | Justice de paix et tribunal compétents par commune (tribunaux-rechtbanken.be). Pour les communes namuroises, le canton de Philippeville a deux greffes (Couvin, Florennes) : les deux sont affichés. |
| `data/services.json` | Nouvelles prestations par commune : villa, maison mitoyenne, fermette, maison héritée, maison de commerce ; « Vendre un terrain » par commune rétabli. Le champ `stock` choisit l’angle des chiffres, `angleItems` les vérifications locales. |
| `data/guides-library.json` | Bibliothèque de guides pratiques classés par `theme` (documents et PEB, prix, vente, famille, fiscalité, biens particuliers, acheteurs). Un guide renvoie aux guides de son thème ; la page `/guides/` les présente par thème. |

Familles nouvelles ou rouvertes :

- `housing` : `/secteurs/{commune}/parc-immobilier/`, habitants par village et parc de maisons comparé à la Wallonie, avec ce que ces chiffres changent pour une vente. **Famille non approuvée** dans `data/editorial.json` : ces pages restent `noindex` jusqu’à l’accord du patron.
- `service-locality` (estimation par village) : les villages ont désormais leurs habitants et leur superficie officiels ; les déclinaisons qui manquaient de repères propres passent le contrôle qualité.
- `service-commune` pour les nouvelles prestations : un bloc de chiffres du parc immobilier propre à chaque commune.

Un village sans section statistique propre (Fourbechies, Beignée) n’a pas de chiffre. Le réseau professionnel de Martin (certificateur PEB, contrôle électrique, géomètre, notaire, entrepreneurs) est mentionné là où il sert, sans nommer de partenaire.

## Les cas particuliers (9 décembre 2026, branche `feat/landing-300`)

Un thème `cas` (« Les cas particuliers ») rejoint la bibliothèque de guides, avec cinq guides : décès de l’acheteur avant l’acte, décès du vendeur avant l’acte, les ayants droit, un sinistre entre le compromis et l’acte, la séparation des acheteurs avant l’acte. Les guides sur un décès traitent aussi le décès entre l’offre acceptée et le compromis ; ceux qui concernent une succession sont reliés à la prestation « Vendre une maison héritée ». Chaque règle vient du modèle de compromis wallon des notaires (V.15) ou de notaire.be, cités dans `sources`.

Sur `/guides/`, le thème porte une phrase d’introduction (`THEME_LEADS` dans `scripts/pages/render.cjs`) et renvoie aussi à des guides d’autres thèmes qui relèvent des mêmes situations (`THEME_ALSO` : préemption, acheteur qui se retire, conjoint survivant, héritier mineur, etc.), sans les déplacer. Le build refuse un guide inconnu dans cette liste.
