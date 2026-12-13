"use strict";

const TYPES = {
  P: "Pick / écran", T: "Triangle", L: "Tir de loin", R: "Rebond",
  E: "Échappée", D: "Déviation", FC: "Fille de coin", A: "Autre"
};
const ZONES = [["HG", "HC", "HD"], ["CG", "C", "CD"], ["BG", "BC", "BD"]];
const PERIODES = [["p1", "P1"], ["p2", "P2"], ["p3", "P3"], ["p4", "P4"], ["prol", "Prol."]];

const etat = { matchs: [], calendrier: [], tournois: [], saison: null, equipe: "U19AA" };
const $ = (s, r = document) => r.querySelector(s);
const el = $("#contenu");

/* ---------- Utilitaires */
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pct = (n, d) => (d ? (100 * n / d).toFixed(1).replace(".", ",") + " %" : "–");
// Sans « % » : rangées « % » des tableaux par période (l'étiquette le dit ; sinon trop large sur téléphone)
const pctN = (n, d) => pct(n, d).replace(" %", "");
// « % » masqué sur téléphone seulement (colonnes « % … » de la liste des matchs)
const pctC = (n, d) => pct(n, d).replace(" %", '<span class="pc">&nbsp;%</span>');
const moy = (n, d, dec = 2) => (d ? (n / d).toFixed(dec).replace(".", ",") : "–");
const dateFr = iso => new Date(iso + "T12:00").toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric" });
const dateHeure = d => d.toLocaleString("fr-CA", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
// Pied de page : date longue sur ordi, abrégée sur téléphone (« 2026/11/16 - 17h34 ») ; heure = false : date seule
function datePied(d, heure = true) {
  const z = n => String(n).padStart(2, "0");
  const court = `${d.getFullYear()}/${z(d.getMonth() + 1)}/${z(d.getDate())}${heure ? ` - ${d.getHours()}h${z(d.getMinutes())}` : ""}`;
  const long = heure ? dateHeure(d) : d.toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric" });
  return `<span class="d-long">${long}</span><span class="d-court">${court}</span>`;
}
const dateCourte =iso => new Date(iso + "T12:00").toLocaleDateString("fr-CA", { day: "numeric", month: "short" });
const resultat = m => (m.buts.nous > m.buts.adv ? "V" : m.buts.nous < m.buts.adv ? "D" : "N");
const cleGardienne = g => (g.numero != null ? "#" + g.numero : g.nom || "?");
const nomGardienne = g => [g.nom, g.numero != null ? "#" + g.numero : ""].filter(Boolean).join(" ") || "Non indiquée";
const svArret = m => (m.tirs.adv ? (m.tirs.adv - m.buts.adv) / m.tirs.adv : null);
// Gardiennes d'un match (extract.py, parts_gardiennes) : une entrée par gardienne qui a joué, avec ses minutes,
// buts accordés, tirs reçus, décision (V, D, N ou null) et blanchissage. Repli pour un ancien matchs.json.
const partsG = m => m.gardiennes || [{ ...m.gardienne, debut: null, minutes: 40, buts: m.buts.adv, tirs: m.tirs.adv,
  decision: resultat(m), blanchissage: m.buts.adv === 0 }];
const nomsGardiennes = m => partsG(m).map(nomGardienne).join(" / ");
// Tableau de marque d'un match : la ou les gardiennes BLL (nom = lien vers sa fiche) et le % d'arrêts de chacune
function gardiennesScore(m) {
  const ps = partsG(m).filter(p => p.nom || p.numero != null);
  if (!ps.length) return "";
  const per = x => (/^\d$/.test(x) ? "P" + x : x);
  const une = p => {
    const tirs = ps.length > 1 ? p.tirs : m.tirs.adv, ba = ps.length > 1 ? p.buts : m.buts.adv;
    const pc = tirs != null ? ` <span class="g-pct">${pct(tirs - ba, tirs)} d’arrêts</span>` : "";
    return `<a href="#/gardiennes" data-vers-g="${esc(cleGardienne(p))}">${esc(nomGardienne(p))}</a>${p.debut ? ` <span class="g-pct">dès ${esc(per(p.debut.periode))} ${esc(p.debut.temps)}</span>` : ""}${pc}`;
  };
  return `<div class="g-score"><span class="g-titre">${ps.length > 1 ? "Gardiennes" : "Gardienne"}</span>${ps.map(une).join('<span class="g-sep">puis</span>')}</div>`;
}
// Fiche de match : la gardienne et son % d'arrêts ; s'il y a eu un changement, la part de chacune et la décision
function gardiennesMatch(m) {
  const ps = partsG(m);
  if (ps.length === 1) return `Gardienne : ${esc(nomGardienne(ps[0]))}, ${pct(m.tirs.adv - m.buts.adv, m.tirs.adv)} d’arrêts`;
  const per = x => (/^\d$/.test(x) ? "P" + x : x);
  const dec = { V: "victoire", D: "défaite", N: "nul" };
  return "Gardiennes : " + ps.map(p => `${esc(nomGardienne(p))}${p.debut ? ` (à partir de ${esc(per(p.debut.periode))} ${esc(p.debut.temps)})` : ""} :
    ${p.buts} but${p.buts > 1 ? "s" : ""} accordé${p.buts > 1 ? "s" : ""}${p.tirs != null ? `, ${pct(p.tirs - p.buts, p.tirs)} d’arrêts` : ""}${p.decision ? `, ${dec[p.decision]}` : ""}`).join(" ; ") + ".";
}
// Temps de glace (minutes) en « mm:ss » et moyenne de buts accordés par 40 minutes (un match complet)
const tg = min => { const s = Math.round(min * 60); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const moy40 = (buts, min) => (min ? (buts * 40 / min).toFixed(2).replace(".", ",") : "–");

function filtres() {
  return etat.matchs.filter(m => m.saison === etat.saison && m.equipe === etat.equipe);
}

/* ---------- Composants */
let nbFilets = 0;   // identifiant unique des dégradés (plusieurs filets par page)
// Mailles en losange qui se creusent vers le centre (effet de poche du filet) : chemin SVG, découpé ensuite à l'ouverture
function maillesCourbes(x0, y0, w, h, pas, k) {
  const cx = x0 + w / 2, cy = y0 + h * .55, ex = w * .3, eh = h * .3;
  const tr = (X, Y) => {
    const dx = (X - cx) / (w / 2), dy = (Y - cy) / (h / 2), f = 1 - k * Math.max(0, 1 - (dx * dx + dy * dy) / 2.5);
    return `${(cx + (X - cx) * f).toFixed(1)} ${(cy + (Y - cy) * f).toFixed(1)}`;
  };
  let d = "";
  for (const s of [1, -1]) for (let c = -(w + h); c <= w + h; c += pas) {
    const pts = [];
    for (let X = x0 - ex; X <= x0 + w + ex; X += 5) {
      const Y = cy + s * (X - cx) - c;
      if (Y >= y0 - eh && Y <= y0 + h + eh) pts.push(tr(X, Y));
    }
    if (pts.length > 1) d += "M" + pts.join("L");
  }
  return d;
}
let maillesFilet = null;   // même dessin pour tous les filets : calculé une seule fois

function filet(valeurs, mode, nous = false) {
  // mode "numeros" : valeurs[zone] = [1, 4] (en bleu pour nos buts) ; mode "chaleur" : valeurs[zone] = nombre
  // Filet d'aréna vu de face (variante E2 choisie le 2026-11-17) : ouverture 6 pi × 4 pi (ratio 1,5), fond ombré,
  // couleurs des zones derrière des mailles très légères, poteau blanc au centre, bourrelet blanc en U, glace devant
  const W = 360, H = 262, x0 = 20, y0 = 18, w = W - 40, h = 214, cw = w / 3, ch = h / 3, yb = y0 + h, r = 14, cx = x0 + w / 2;
  const max = mode === "chaleur" ? Math.max(1, ...Object.values(valeurs)) : 1;
  const id = `filet-${++nbFilets}`;
  maillesFilet = maillesFilet || maillesCourbes(x0, y0, w, h, 16, .38);
  const cadre = `M${x0} ${yb} V${y0 + r} Q${x0} ${y0} ${x0 + r} ${y0} H${x0 + w - r} Q${x0 + w} ${y0} ${x0 + w} ${y0 + r} V${yb}`;
  const bourrelet = `M${x0 + 5} ${yb} C${x0 + 7} ${yb - 14} ${x0 + 30} ${yb - 16} ${x0 + 62} ${yb - 16} H${x0 + w - 62} C${x0 + w - 30} ${yb - 16} ${x0 + w - 7} ${yb - 14} ${x0 + w - 5} ${yb}`;
  let s = `<svg class="filet" viewBox="0 0 ${W} ${H}" role="img" aria-label="Filet vu de face">
    <defs>
      <clipPath id="${id}-o"><rect x="${x0}" y="${y0}" width="${w}" height="${h}"/></clipPath>
      <radialGradient id="${id}-i" cx="50%" cy="55%" r="70%"><stop offset="0" class="s-int-centre"/><stop offset="1" class="s-int-bord"/></radialGradient>
      <linearGradient id="${id}-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="s-glace-haut"/><stop offset="1" class="s-glace-bas"/></linearGradient>
      <linearGradient id="${id}-p" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#AEB9C9"/><stop offset=".45" stop-color="#FFFFFF"/><stop offset="1" stop-color="#C3CCDA"/></linearGradient>
      <filter id="${id}-f" x="-10%" y="-200%" width="120%" height="500%"><feGaussianBlur stdDeviation="5"/></filter>
    </defs>
    <rect x="0" y="${yb - 14}" width="${W}" height="${H - yb + 14}" fill="url(#${id}-g)"/>
    <ellipse class="ombre-filet" cx="${W / 2}" cy="${yb + 4}" rx="${w / 2 + 8}" ry="7" filter="url(#${id}-f)"/>
    <line class="ligne-but" x1="0" y1="${yb + 1}" x2="${W}" y2="${yb + 1}"/>
    <g clip-path="url(#${id}-o)"><rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="url(#${id}-i)"/>`;
  let etiquettes = "";
  ZONES.forEach((ligne, i) => ligne.forEach((z, k) => {
    const x = x0 + k * cw, y = y0 + i * ch;
    let fond = "transparent", op = 0, txt = "", coul = "var(--rouge)", halo = "var(--surface)", codeCoul = "";
    if (mode === "chaleur") {
      const n = valeurs[z] || 0, niv = n ? Math.min(4, Math.ceil(4 * n / max)) : 0;
      if (niv) { fond = `var(--chaleur-${niv})`; op = .7; }
      txt = n ? n : "";
      coul = niv >= 3 ? "#fff" : "var(--encre)";
      if (niv >= 3) { halo = "var(--chaleur-4)"; codeCoul = ' style="fill:#C9D6EE"'; }
    } else {
      const l = valeurs[z] || [];
      txt = l.join(", ");
      if (l.length) { fond = nous ? "var(--marine)" : "var(--rouge)"; op = .16; }
    }
    // data-buts : buts de la zone, pour l'allumer quand on touche un but ailleurs dans la fiche
    const ids = mode === "chaleur" ? "" : (valeurs[z] || []).map(n => `${nous ? "nous" : "adv"}-${n}`).join(" ");
    s += `<rect x="${x}" y="${y}" width="${cw}" height="${ch}" fill="${fond}" fill-opacity="${op}"${ids ? ` data-buts="${ids}"` : ""}/>`;
    etiquettes += `<text class="code" x="${x + 9}" y="${y + 19}"${codeCoul}>${z}</text>`;
    // Rangée du bas un peu remontée : le bourrelet est juste dessous
    if (txt !== "") etiquettes += `<text class="val${nous && mode !== "chaleur" ? " nous" : ""}" x="${x + cw / 2}" y="${y + ch / 2 - (i === 2 ? 6 : 0)}" fill="${coul}" stroke="${halo}"${String(txt).length > 6 ? ' style="font-size:20px"' : ""}>${txt}</text>`;
  }));
  // Poteau du centre (atténué, derrière les mailles), mailles, bourrelet
  s += `<rect x="${cx - 4.5}" y="${y0 + 4}" width="9" height="${h - 20}" fill="url(#${id}-p)" opacity=".6"/>
    <path class="mailles" d="${maillesFilet}"/>
    <path class="bourrelet-o" d="${bourrelet}"/><path class="bourrelet" d="${bourrelet}"/><path class="bourrelet-r" d="${bourrelet}" transform="translate(0 -3)"/></g>`;
  for (let k = 1; k < 3; k++) {
    s += `<line class="maille" x1="${x0 + k * cw}" y1="${y0}" x2="${x0 + k * cw}" y2="${y0 + h}"/>`;
    s += `<line class="maille" x1="${x0}" y1="${y0 + k * ch}" x2="${x0 + w}" y2="${y0 + k * ch}"/>`;
  }
  // Poteaux et barre horizontale : tube rouge avec ombre et reflet
  s += etiquettes + `<path class="cadre-ombre" d="${cadre}" transform="translate(1 1.5)"/><path class="cadre" d="${cadre}"/><path class="cadre-reflet" d="${cadre}" transform="translate(-2 -2)"/></svg>`;
  if (mode === "chaleur") {
    s += `<div class="legende-chaleur">moins ${[0, 1, 2, 3, 4].map(i => `<i style="background:var(--chaleur-${i})"></i>`).join("")} plus</div>`;
  }
  return s;
}

// nous = nos buts (barres bleues) ; sinon buts accordés (barres rouges)
function barresTypes(compte, total, nous = false) {
  const lignes = Object.keys(TYPES).filter(c => compte[c]).sort((a, b) => compte[b] - compte[a]);
  if (!lignes.length) return `<p class="vide">${nous ? "Aucun de nos buts n’a de type de jeu noté." : "Aucun but accordé détaillé."}</p>`;
  return `<div class="barres">${lignes.map(c => `
    <div class="barre-l"><span><span class="code-t">${c}</span>${TYPES[c]}</span>
      <div class="piste"><div class="rempli${nous ? "" : " r"}" style="width:${100 * compte[c] / total}%"></div></div>
      <b>${compte[c]}</b></div>`).join("")}</div>`;
}

// Explication repliée : un petit « i » à toucher (méthode de calcul, source, matchs comptés) ; label = texte à côté
const note = (texte, label = "") => `<details class="note"><summary><span class="i" aria-hidden="true">i</span>${label
  ? esc(label) : `<span class="sr">Explication</span>`}</summary><p>${texte}</p></details>`;
// Matchs de tournoi dans les tableaux par match (« T » après la date, légende sous le tableau) et les graphiques
// (bande dorée derrière la colonne du match, nom du tournoi dans la ligne d'info)
const tagT = m => (m.tournoi ? ` <span class="tag-t" title="${esc(m.tournoi.nom)}">T</span>` : "");
const legendeT = ms => (ms.some(m => m.tournoi) ? `<p class="sous leg-t" style="font-size:.85rem"><i></i><span class="tag-t">T</span> match de tournoi</p>` : "");
const titreMatch = m => `${dateCourte(m.date)} · ${m.adversaire} (${m.buts.nous}–${m.buts.adv})${m.tournoi ? ` · ${m.tournoi.nom}` : ""}`;
const bandesT = (ms, X, lg, y, h) => ms.map((m, i) => (m.tournoi
  ? `<rect class="bande-t" x="${Math.max(0, X(i) - lg / 2)}" y="${y}" width="${lg}" height="${h}"/>` : "")).join("");

// Séquence actuelle : les 5 derniers résultats en pastilles (du plus vieux au plus récent, chacune mène au match)
// et la série en cours si au moins 2 résultats pareils de suite
function forme(ms) {
  const chrono = [...ms].sort((a, b) => (a.date + (a.heure_debut || "")).localeCompare(b.date + (b.heure_debut || "")));
  if (chrono.length < 2) return "";
  const der = chrono.slice(-5), r = resultat(chrono[chrono.length - 1]);
  let n = 0; while (n < chrono.length && resultat(chrono[chrono.length - 1 - n]) === r) n++;
  const mot = { V: ["victoire", "victoires"], D: ["défaite", "défaites"], N: ["nulle", "nulles"] }[r][1];
  return `<div class="forme"><span class="forme-t">Séquence actuelle</span>${der.map(m =>
    `<a class="res ${resultat(m)}" href="#/match/${encodeURIComponent(m.id)}" title="${esc(titreMatch(m))}">${resultat(m)}</a>`).join("")}${
    n >= 2 ? `<span class="serie">${n} ${mot} de suite</span>` : ""}</div>`;
}

function tendance(points) {
  // points : [{date, v (0-1), m (le match), tirs, buts (de cette gardienne)}] ; survol ou toucher = valeurs du match
  if (points.length < 2) return "";
  const W = 640, H = 130, px = 38, py = 14;
  const vals = points.map(p => p.v), lo = Math.max(0, Math.min(.85, ...vals) - .03), hi = 1;
  const X = i => px + i * (W - px - 8) / (points.length - 1);
  const Y = v => py + (hi - v) / (hi - lo) * (H - 2 * py);
  const d = points.map((p, i) => `${i ? "L" : "M"}${X(i).toFixed(1)} ${Y(p.v).toFixed(1)}`).join(" ");
  const ref = .9;
  const lg = (W - px) / points.length;
  return `<div class="prog"><svg class="tendance progression" viewBox="0 0 ${W} ${H}" role="img" aria-label="Pourcentage d’arrêts match après match">
    ${bandesT(points.map(p => p.m), X, lg, 0, H)}
    <line class="ref" x1="${px}" x2="${W}" y1="${Y(ref)}" y2="${Y(ref)}"/>
    <text x="0" y="${Y(ref) + 4}">90 %</text>
    <path class="ligne" d="${d}"/>
    ${points.map((p, i) => `<circle class="pt" cx="${X(i)}" cy="${Y(p.v)}" r="5"/>`).join("")}
    ${points.map((p, i) => `<rect class="survol" x="${Math.max(0, X(i) - lg / 2)}" y="0" width="${lg}" height="${H}" data-match="${esc(p.m.id)}"
      data-titre="${esc(titreMatch(p.m))}"
      data-vals="${esc(`${pct(p.tirs - p.buts, p.tirs)} d’arrêts (${p.buts} buts sur ${p.tirs} tirs)`)}"/>`).join("")}
  </svg><p class="prog-info" aria-live="polite">Toucher un match pour voir ses valeurs.</p></div>
  ${points.some(p => p.m.tournoi) ? `<div class="legende-l"><span><i class="t"></i>Match de tournoi</span></div>` : ""}`;
}

// Progression match après match (onglet Équipe). series : [{lab, cls ("nous" | "adv"), val: m => nombre | null}].
// Un match sans valeur coupe la ligne ; survol d'une colonne = valeurs du match.
// nom : ce que montre le graphique, pour la ligne d'info (« Tirs cadrés : 13–37 ») ; vide = rien de plus que le score
function progression(ms, series, unite = "", nom = "") {
  if (!series.some(se => ms.filter(m => se.val(m) != null).length >= 2))
    return `<p class="vide">Pas encore assez de matchs avec cette donnée (il en faut au moins 2).</p>`;
  // Largeur réelle de l'écran : le texte garde sa taille sur téléphone (redessiné si la fenêtre change)
  // dx : marge de droite pour les étiquettes au bout des lignes (« BLL U19AA »)
  const W = Math.max(320, Math.min(1000, el.clientWidth - 70)), H = 200, gx = 38, hy = 14, by = H - 30;
  const dx = 16 + 7 * Math.max(...series.map(se => se.lab.length));
  const vals = series.flatMap(s => ms.map(s.val)).filter(v => v != null);
  const pas = unite === "%" ? 25 : [1, 2, 5, 10, 20].find(p => Math.max(...vals) / p <= 5) || 50;
  const hi = unite === "%" ? 100 : Math.max(pas, Math.ceil(Math.max(...vals) / pas) * pas);
  const X = i => gx + 8 + i * (W - gx - 8 - dx) / (ms.length - 1), Y = v => by - v / hi * (by - hy);
  const fmt = v => v == null ? "–" : `${unite === "%" ? Math.round(v) : v}${unite === "%" ? " %" : ""}`;
  const chaque = Math.ceil(ms.length / Math.floor((W - gx - dx) / 55)), etiq = [];   // dates espacées d'au moins 55 px
  const lg = (W - gx - dx) / ms.length;
  let s = `<svg class="progression" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(series.map(x => x.lab).join(" et "))}, match après match">`
    + bandesT(ms, X, lg, hy, by - hy);
  for (let v = 0; v <= hi; v += pas) s += `<line class="grille-l" x1="${gx}" x2="${W - dx + 8}" y1="${Y(v)}" y2="${Y(v)}"/><text class="axe" x="${gx - 6}" y="${Y(v) + 4}" text-anchor="end">${v}${unite === "%" ? " %" : ""}</text>`;
  // dates : une sur « chaque », plus la dernière (l'avant-dernière affichée saute si elle la toucherait)
  const dates = ms.map((m, i) => i).filter(i => i % chaque === 0);
  if (dates[dates.length - 1] !== ms.length - 1) { if (dates.length > 1 && ms.length - 1 - dates[dates.length - 1] < chaque) dates.pop(); dates.push(ms.length - 1); }
  dates.forEach(i => { s += `<text class="axe" x="${X(i)}" y="${H - 10}" text-anchor="middle">${dateCourte(ms[i].date)}</text>`; });
  for (const se of series) {
    // segments continus entre matchs qui ont une valeur
    const d = ms.map((m, i) => [i, se.val(m)]).reduce((a, [i, v], k, arr) =>
      v == null ? a : a + `${k && arr[k - 1][1] != null ? "L" : "M"}${X(i).toFixed(1)} ${Y(v).toFixed(1)} `, "");
    s += `<path class="ligne ${se.cls}" d="${d}"/>`;
    ms.forEach((m, i) => { const v = se.val(m); if (v != null) s += `<circle class="pt ${se.cls}" cx="${X(i)}" cy="${Y(v)}" r="4.5"/>`; });
    const dern = ms.length - 1 - [...ms].reverse().findIndex(m => se.val(m) != null);
    if (dern < ms.length) etiq.push({ x: X(dern) + 9, y: Y(se.val(ms[dern])) + 4, lab: se.lab });
  }
  // étiquettes au bout des lignes, écartées si elles se chevauchent
  etiq.sort((a, b) => a.y - b.y).forEach((e, k) => { if (k && e.y - etiq[k - 1].y < 13) e.y = etiq[k - 1].y + 13; });
  etiq.forEach(e => { s += `<text class="etiq" x="${e.x}" y="${e.y}">${esc(e.lab)}</text>`; });
  // Zones de survol (plus larges que les points) : survol à la souris ou toucher sur téléphone = valeurs du match
  // dans la ligne d'info sous le graphique (infoProgression() ; une info-bulle <title> n'existe pas au toucher)
  ms.forEach((m, i) => { s += `<rect class="survol" x="${X(i) - lg / 2}" y="${hy}" width="${lg}" height="${by - hy}" data-i="${i}"
    data-match="${esc(m.id)}" data-titre="${esc(titreMatch(m))}"
    data-vals="${esc(nom ? `${nom} : ${series.map(se => fmt(se.val(m))).join("–")}` : "")}"/>`; });
  // Valeurs à côté des points, cachées : affichées pour le match touché (la plus haute au-dessus de son point,
  // l'autre en dessous si les deux points sont proches)
  ms.forEach((m, i) => {
    const pts = series.map(se => ({ se, v: se.val(m) })).filter(p => p.v != null).map(p => ({ ...p, y: Y(p.v) })).sort((a, b) => a.y - b.y);
    pts.forEach((p, k) => {
      const dessous = k > 0 && p.y - pts[k - 1].y < 22;
      s += `<text class="val-pt v-${p.se.cls}" data-i="${i}" x="${X(i)}" y="${(dessous ? p.y + 19 : p.y - 10).toFixed(1)}" text-anchor="middle">${fmt(p.v)}</text>`;
    });
  });
  return `<div class="prog">${s}</svg><p class="prog-info" aria-live="polite">Toucher un match pour voir ses valeurs.</p></div>`
    + (series.length > 1 || ms.some(m => m.tournoi) ? `<div class="legende-l">${series.length > 1 ? series.map(se => `<span><i class="${se.cls}"></i>${esc(se.lab)}</span>`).join("") : ""}${
      ms.some(m => m.tournoi) ? `<span><i class="t"></i>Match de tournoi</span>` : ""}</div>` : "");
}
// Progression de la saison (Équipe) : un seul graphique à la fois, choisi par les boutons Buts / Tirs / Sorties
// (tous dessinés, les autres cachés ; tous imprimés). Le choix est gardé en changeant d'onglet.
function progressionSaison(chrono) {
  const nous = `BLL ${etat.equipe}`;
  const graphes = [
    ["buts", "Buts", "Buts par match", progression(chrono, [{ lab: nous, cls: "nous", val: m => m.buts.nous }, { lab: "Contre", cls: "adv", val: m => m.buts.adv }])],
    ["tirs", "Tirs", "Tirs cadrés par match", progression(chrono, [{ lab: nous, cls: "nous", val: m => m.tirs.nous }, { lab: "Contre", cls: "adv", val: m => m.tirs.adv }], "", "Tirs cadrés")],
  ];
  if (chrono.filter(m => m.sorties_zone.tentatives).length > 1)
    graphes.push(["sz", "Sorties", "Sorties de zone réussies", progression(chrono, [{ lab: "Réussies", cls: "nous",
      val: m => m.sorties_zone.tentatives ? 100 * m.sorties_zone.reussies / m.sorties_zone.tentatives : null }], "%", "Sorties de zone réussies")]);
  const choix = graphes.some(g => g[0] === etat.graphe) ? etat.graphe : "buts";
  return `<section class="panneau" id="progression" style="margin-top:1rem">
    <div class="titre-graphe"><h3>Progression de la saison</h3>
      <div class="choix-g" role="group" aria-label="Graphique">${graphes.map(([k, b]) =>
        `<button type="button" data-graphe="${k}" aria-pressed="${k === choix}">${b}</button>`).join("")}</div></div>
    ${graphes.map(([k, , titre, html]) => `<div class="graphe" data-graphe-de="${k}"${k === choix ? "" : " hidden"}>
      <h4 class="titre-g">${titre}</h4>${html}</div>`).join("")}
    ${note("Match après match, du plus vieux au plus récent.")}
  </section>`;
}
function choisirGraphe(b) {
  etat.graphe = b.dataset.graphe;
  const s = b.closest("section");
  s.querySelectorAll("[data-graphe]").forEach(x => x.setAttribute("aria-pressed", x === b));
  s.querySelectorAll("[data-graphe-de]").forEach(x => { x.hidden = x.dataset.grapheDe !== etat.graphe; });
}
// Tuiles d'Équipe cliquables (2026-11-18, demande de Christian) : mènent au graphique Buts / Tirs / Sorties de la
// Progression et le choisissent ; sans Progression (1 match) ou sans ce graphique : tableau par période correspondant.
function tuileVers(val, lab, vers, accent) {
  const cls = `chiffre${accent ? " accent" : ""}`;
  if (!vers) return `<div class="${cls}"><b>${val}</b><span>${lab}</span></div>`;
  return `<button type="button" class="${cls} vers" data-vers="${vers}"><b>${val}</b><span>${lab}</span>`
    + `<svg class="fl" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5l3 3 3-3"/></svg></button>`;
}
function allerVers(vers) {
  const b = document.querySelector(`#progression [data-graphe="${vers}"]`);
  if (b) choisirGraphe(b);
  const cible = b ? document.getElementById("progression") : document.getElementById(`par-periode-${vers}`);
  cible?.scrollIntoView({ behavior: "smooth", block: "start" });
}

// Tableau triable (gardiennes) : un clic sur un en-tête trie les lignes du corps selon data-v de la colonne
// (nombres : du plus grand au plus petit d'abord ; texte : alphabétique) ; un 2e clic inverse. Le pied (Équipe) ne bouge pas.
function trierTableau(th) {
  const table = th.closest("table"), i = th.cellIndex, corps = table.tBodies[0];
  const lignes = [...corps.rows], val = r => r.cells[i]?.dataset.v ?? "";
  const nombres = lignes.every(r => val(r) === "" || !isNaN(Number(val(r))));
  const avant = th.getAttribute("aria-sort");
  const sens = avant === "none" ? (nombres ? "descending" : "ascending") : avant === "descending" ? "ascending" : "descending";
  table.querySelectorAll("thead th").forEach(x => x.setAttribute("aria-sort", "none"));
  th.setAttribute("aria-sort", sens);
  const k = sens === "ascending" ? 1 : -1;
  lignes.sort((a, b) => {
    const x = val(a), y = val(b);
    if (x === "" || y === "") return (x === "") - (y === "");   // valeur inconnue toujours à la fin
    return k * (nombres ? Number(x) - Number(y) : x.localeCompare(y, "fr"));
  }).forEach(r => corps.append(r));
}
function infoProgression(r) {
  const p = r.closest(".prog");
  p.querySelectorAll(".survol.actif").forEach(x => x.classList.remove("actif"));
  r.classList.add("actif");
  p.querySelectorAll(".val-pt").forEach(t => t.classList.toggle("on", t.dataset.i === r.dataset.i));
  p.querySelector(".prog-info").innerHTML = `<b>${esc(r.dataset.titre)}</b> ${esc(r.dataset.vals)}
    <a href="#/match/${encodeURIComponent(r.dataset.match)}">Voir le match →</a>`;
}

// cle : "buts_accordes" (buts contre) ou "buts_marques" (nos buts, zone = filet adverse)
function agregerButs(matchs, cle = "buts_accordes") {
  const zones = {}, types = {};
  let n = 0;
  matchs.forEach(m => (m[cle] || []).forEach(b => {
    if (b.zone) zones[b.zone] = (zones[b.zone] || 0) + 1;
    if (b.type) types[b.type] = (types[b.type] || 0) + 1;
    n++;
  }));
  return { zones, types, n };
}

// D'où partent les buts (saisie téléphone) : points sur la demi-patinoire, filet en haut, vue de la tireuse.
// cle : "buts_accordes" (rouge) ou "buts_marques" (bleu) ; un seul match : numéros des buts, liés au Sommaire.
function ptsLieux(ms, cle, unMatch = false) {
  const cls = cle === "buts_marques" ? "nous" : "adv";
  return ms.flatMap(m => (m[cle] || []).filter(b => b.lieu).map(b => ({
    x: b.lieu[0], y: b.lieu[1], cls,
    lab: unMatch ? b.no : null, but: unMatch ? `${cls}-${b.no}` : null,
    titre: esc(`${unMatch ? "" : `${dateCourte(m.date)}, ${m.adversaire} : `}${cls === "nous" ? "but BLL" : "but accordé"} ${b.no}${b.periode ? `, P${b.periode}` : ""}${b.temps ? ` ${b.temps}` : ""}${b.type ? ` (${TYPES[b.type] || b.type})` : ""}`),
  })));
}
function carteButs(ms, cle, vide) {
  const pts = ptsLieux(ms, cle);
  const n = ms.reduce((s, m) => s + (m[cle] || []).length, 0);
  // Plusieurs matchs : petits points sans numéro et zones de chaleur (plus foncé = plus de buts)
  return pts.length ? `${patinoire(pts, undefined, 11, true)}${note(`${pts.length} but${pts.length > 1 ? "s" : ""} placé${pts.length > 1 ? "s" : ""} sur ${n}. Filet en haut, vu de la tireuse ; plus la zone est foncée, plus il en part de buts.`)}`
    : `<p class="vide">${vide}</p>`;
}
const aLieux = (ms, cle) => ms.some(m => (m[cle] || []).some(b => b.lieu));

// Situation au moment du but, du point de vue du BLL (EG égalité, AN avantage, DN désavantage numérique,
// 5v3 / 3v5 double avantage / désavantage)
const SITS = [["EG", "À égalité"], ["AN", "BLL en avantage numérique"], ["5v3", "BLL à 5 contre 3"],
  ["DN", "BLL en désavantage numérique"], ["3v5", "BLL à 3 contre 5"]];
const nomSit = k => (SITS.find(s => s[0] === k) || [k, k])[1];
const aSits = ms => ms.some(m => [...m.buts_accordes, ...(m.buts_marques || [])].some(b => b.sit));
function situations(ms) {
  const compte = (cle, s) => ms.reduce((t, m) => t + (m[cle] || []).filter(b => b.sit === s).length, 0);
  const lignes = SITS.map(([k, l]) => ({ l, pour: compte("buts_marques", k), contre: compte("buts_accordes", k) }));
  const pour = lignes.reduce((s, x) => s + x.pour, 0), contre = lignes.reduce((s, x) => s + x.contre, 0);
  const bp = ms.reduce((s, m) => s + m.buts.nous, 0), bc = ms.reduce((s, m) => s + m.buts.adv, 0);
  return `<table><thead><tr><th>Situation</th><th class="n">BLL</th><th class="n">Contre</th></tr></thead>
    <tbody>${lignes.map(x => `<tr><td class="txt">${x.l}</td><td class="n">${x.pour}</td><td class="n">${x.contre}</td></tr>`).join("")}</tbody></table>
    ${note(`Situation notée pour ${pour} de nos ${bp} buts et ${contre} des ${bc} buts accordés.
      « Contre » en désavantage numérique : buts accordés pendant une punition au BLL.`)}`;
}

/* ---------- Vues */
// ---------- Analyse (2026-11-22, idées 1, 2, 3 choisies par Christian)
const vdnDe = ms => ["V", "D", "N"].map(r => ms.filter(m => resultat(m) === r).length);
// Équipe qui a marqué le premier but : "nous", "adv" ou null (0-0 ou ordre inconnu).
// Blanchissage : l'autre équipe ; sinon 1re période où une seule équipe a marqué, ou temps connus dans cette période.
function premierBut(m) {
  if (!m.buts.nous && !m.buts.adv) return null;
  if (!m.buts.nous) return "adv";
  if (!m.buts.adv) return "nous";
  const bpp = m.buts_par_periode;
  if (!bpp?.nous || !bpp?.adv) return null;
  for (const [k] of PERIODES) {
    const n = bpp.nous[k] || 0, a = bpp.adv[k] || 0;
    if (n && !a) return "nous";
    if (a && !n) return "adv";
    if (n && a) {
      const i = PERIODES.findIndex(p => p[0] === k);
      const dans = [...m.buts_accordes.map(b => ({ eq: "adv", ...b })), ...(m.buts_marques || []).map(b => ({ eq: "nous", ...b }))]
        .map(b => ({ eq: b.eq, i: idxP(b.periode), s: sec(b.temps) })).filter(b => b.i === i);
      return dans.length === n + a && dans.every(b => b.s != null) ? dans.sort((x, y) => y.s - x.s)[0].eq : null;
    }
  }
  return null;
}
// Écart après 3 périodes (avant la 4e) : >0 en avance ; null si les buts par période ne sont pas connus
const ecartP3 = m => {
  const b = m.buts_par_periode;
  if (!b?.nous || !b?.adv) return null;
  const s = o => ["p1", "p2", "p3"].reduce((t, k) => t + (o[k] || 0), 0);
  return s(b.nous) - s(b.adv);
};
// Domicile, visiteur ou tournoi (terrain neutre), d'après le calendrier ; null si le match n'y est pas
function lieuMatch(m) {
  if (m.tournoi) return "tournoi";
  const c = etat.calendrier.find(c => c.equipe === m.equipe && !c.tournoi && c.no && String(c.no) === String(m.no_match));
  return c ? (c.domicile ? "dom" : "vis") : null;
}
// Facteurs de victoire : bilan V-D-N selon la situation ; une ligne n'apparaît que si au moins un match y entre
function facteurs(ms) {
  const groupes = [
    ["Premier but", [["Le BLL marque le premier but", m => premierBut(m) === "nous"], ["L’adversaire marque le premier but", m => premierBut(m) === "adv"]]],
    ["Après 3 périodes", [["En avance", m => ecartP3(m) > 0], ["À égalité", m => ecartP3(m) === 0], ["En retard", m => ecartP3(m) < 0]]],
    ["Tirs cadrés", [["Plus de tirs que l’adversaire", m => m.tirs.nous != null && m.tirs.adv != null && m.tirs.nous > m.tirs.adv],
      ["Autant de tirs", m => m.tirs.nous != null && m.tirs.adv != null && m.tirs.nous === m.tirs.adv],
      ["Moins de tirs que l’adversaire", m => m.tirs.nous != null && m.tirs.adv != null && m.tirs.nous < m.tirs.adv]]],
    ["Sorties de zone", [["50 % ou plus de réussite", m => m.sorties_zone.tentatives > 0 && m.sorties_zone.reussies / m.sorties_zone.tentatives >= .5],
      ["Moins de 50 %", m => m.sorties_zone.tentatives > 0 && m.sorties_zone.reussies / m.sorties_zone.tentatives < .5]]],
    ["Lieu", [["À domicile", m => lieuMatch(m) === "dom"], ["À l’étranger", m => lieuMatch(m) === "vis"], ["En tournoi", m => lieuMatch(m) === "tournoi"]]],
  ];
  const corps = groupes.map(([titre, lignes]) => {
    const rs = lignes.map(([lab, f]) => [lab, ms.filter(f)]).filter(([, l]) => l.length);
    if (!rs.length) return "";
    return `<tr class="sec-f"><th colspan="4">${titre}</th></tr>${rs.map(([lab, l]) => {
      const [v, d, n] = vdnDe(l), t = l.length;
      const pc = x => (100 * x / t).toFixed(1);
      return `<tr><td class="txt">${lab}</td><td class="n">${t}</td><td class="n fort">${v}-${d}-${n}</td>
        <td class="barre-f" aria-hidden="true"><div>${[["v", v], ["nn", n], ["d", d]].filter(([, x]) => x).map(([c, x]) => `<span class="${c}" style="width:${pc(x)}%"></span>`).join("")}</div></td></tr>`;
    }).join("")}`;
  }).join("");
  if (!corps) return "";
  return `<section class="panneau" style="margin-top:1rem">
    <h3>Facteurs de victoire</h3>
    <div class="defile"><table class="facteurs"><thead><tr><th>Situation</th><th class="n">PJ</th><th class="n">V-D-N</th><th><span class="leg-f"><i class="v"></i>V <i class="nn"></i>N <i class="d"></i>D</span></th></tr></thead>
    <tbody>${corps}</tbody></table></div>
    ${note("Bilan des matchs selon la situation. Un match n’entre dans une ligne que si l’information est connue : ordre des buts (premier but), buts par période (après 3 périodes), tirs ou sorties de zone notés, match retrouvé au calendrier LERQ (domicile ou étranger).")}
  </section>`;
}
// Moment des buts : minute de la période (1re = 10:00 à 9:00, le chrono descend), toutes périodes réglementaires réunies
function minuteParMinute(ms) {
  const comptes = { nous: Array(10).fill(0), adv: Array(10).fill(0) };
  ms.forEach(m => [["nous", m.buts_marques || []], ["adv", m.buts_accordes]].forEach(([eq, l]) => l.forEach(b => {
    const i = idxP(b.periode), s = sec(b.temps);
    if (i < 0 || i > 3 || s == null || s > DUREE_P) return;
    comptes[eq][Math.min(9, Math.floor((DUREE_P - s) / 60))]++;
  })));
  const tn = comptes.nous.reduce((a, b) => a + b, 0), ta = comptes.adv.reduce((a, b) => a + b, 0);
  if (tn + ta < 3) return "";
  // Même échelle en haut et en bas ; chaque côté prend la hauteur de son plus grand compte (pas de vide)
  const mN = Math.max(...comptes.nous), mA = Math.max(...comptes.adv), u = Math.max(8, 130 / Math.max(1, mN + mA));
  const x0 = 14, lc = 37.2, lb = 22, yN = 22 + mN * u, yA = yN + 30, Ht = yA + mA * u + 24;
  const col = (eq, k) => {
    const v = comptes[eq][k], h = v * u, x = x0 + k * lc + (lc - lb) / 2;
    const haut = eq === "nous";
    const y = haut ? yN - h : yA;
    return (v ? `<rect class="mb-${eq}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${lb}" height="${h.toFixed(1)}" rx="3"/>` : "")
      + (v ? `<text class="mb-val" x="${(x + lb / 2).toFixed(1)}" y="${(haut ? y - 6 : y + h + 17).toFixed(1)}" text-anchor="middle">${v}</text>` : "");
  };
  const fin = eq => comptes[eq][8] + comptes[eq][9], deb = eq => comptes[eq][0] + comptes[eq][1];
  const part = (x, t) => (t ? ` (${Math.round(100 * x / t)} %)` : "");
  return `<section class="panneau" style="margin-top:1rem">
    <h3>Moment des buts dans la période</h3>
    <div class="legende-l" style="margin:0 0 .4rem"><span><i class="pt nous"></i>Buts BLL ${esc(etat.equipe)} (${tn})</span><span><i class="pt adv"></i>Buts accordés (${ta})</span></div>
    <svg class="minutes" viewBox="0 0 400 ${Ht.toFixed(0)}" role="img" aria-label="Buts pour et contre selon la minute de la période">
      <line class="mb-axe" x1="${x0}" x2="${x0 + 10 * lc}" y1="${yN}" y2="${yN}"/><line class="mb-axe" x1="${x0}" x2="${x0 + 10 * lc}" y1="${yA}" y2="${yA}"/>
      ${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => `${col("nous", k)}${col("adv", k)}<text class="mb-min" x="${(x0 + k * lc + lc / 2).toFixed(1)}" y="${yN + 20}" text-anchor="middle">${k + 1}</text>`).join("")}
    </svg>
    <p class="sous" style="margin:.2rem 0 0;font-size:.85rem;text-align:center">Minute de la période (1 = de 10:00 à 9:00 au chrono)</p>
    <ul class="faits-min">
      <li>2 premières minutes : ${deb("nous")} but${deb("nous") > 1 ? "s" : ""} pour${part(deb("nous"), tn)}, ${deb("adv")} contre${part(deb("adv"), ta)}.</li>
      <li>2 dernières minutes : ${fin("nous")} but${fin("nous") > 1 ? "s" : ""} pour${part(fin("nous"), tn)}, ${fin("adv")} contre${part(fin("adv"), ta)}.</li>
    </ul>
    ${note("Buts dont la période et le temps sont notés, périodes 1 à 4 réunies (prolongation exclue).")}
  </section>`;
}
// Fiche de match : chaque chiffre comparé à la moyenne des autres matchs de la saison (même équipe)
function compareSaison(m) {
  const autres = etat.matchs.filter(x => x.equipe === m.equipe && x.saison === m.saison && x.id !== m.id);
  if (autres.length < 2) return "";
  const moyDe = f => { const v = autres.map(f).filter(x => x != null); return v.length >= 2 ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const sv = x => (x.tirs.adv ? 100 * (x.tirs.adv - x.buts.adv) / x.tirs.adv : null);
  const sz = x => (x.sorties_zone.tentatives ? 100 * x.sorties_zone.reussies / x.sorties_zone.tentatives : null);
  const elems = [
    ["Buts pour", m.buts.nous, moyDe(x => x.buts.nous), 1, false],
    ["Buts contre", m.buts.adv, moyDe(x => x.buts.adv), -1, false],
    ["Tirs cadrés pour", m.tirs.nous, moyDe(x => x.tirs.nous), 1, false],
    ["Tirs cadrés contre", m.tirs.adv, moyDe(x => x.tirs.adv), -1, false],
    ["% d’arrêts", sv(m), moyDe(sv), 1, true],
    ["Sorties de zone réussies", sz(m), moyDe(sz), 1, true],
  ].filter(([, v, mo]) => v != null && mo != null);
  if (!elems.length) return "";
  const f1 = x => x.toFixed(1).replace(".", ",");
  return `<section class="panneau" style="margin-top:1rem">
    <h3>Par rapport à la saison</h3>
    <div class="comp-s">${elems.map(([lab, v, mo, sens, pc]) => {
      const ecart = v - mo, seuil = pc ? 3 : Math.max(1, .15 * mo);
      const dir = Math.abs(ecart) < seuil ? 0 : Math.sign(ecart);
      const bon = dir * sens > 0, cls = dir === 0 ? "egal" : bon ? "mieux" : "moins";
      const fl = dir > 0 ? "▲" : dir < 0 ? "▼" : "≈";
      const mot = dir === 0 ? "dans la moyenne" : dir > 0 ? "au-dessus de la moyenne" : "sous la moyenne";
      return `<div class="cs ${cls}" title="${lab} : ${mot}"><span class="lab">${lab}</span><b>${pc ? f1(v) + " %" : v}</b>
        <span class="moy"><i aria-hidden="true">${fl}</i> moy. ${pc ? f1(mo) + " %" : f1(mo)}<span class="vh"> (${mot})</span></span></div>`;
    }).join("")}</div>
    ${note(`Moyenne des ${autres.length} autres matchs ${esc(m.equipe)} de la saison ${esc(m.saison)} (matchs où la donnée est notée). ▲ ▼ : écart d’au moins 15 % (3 points pour les pourcentages) ; vert = mieux que d’habitude, rouge = moins bien.`)}
  </section>`;
}

// Calendrier LERQ (data/calendrier.json, tools/lerq.py) : matchs de l'équipe et de la saison choisies,
// à partir d'aujourd'hui, sauf ceux déjà publiés (même numéro de match)
const saisonDe = iso => { const [a, m] = iso.split("-").map(Number); return m >= 8 ? `${a}-${a + 1}` : `${a - 1}-${a}`; };
const aujourdhui = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const dateJour = iso => new Date(iso + "T12:00").toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long" });
const heureFr = h => (h ? h.replace(/^0/, "").replace(":00", " h").replace(":", " h ") : "");   // 12 h, 12 h 30
function aVenir() {
  const auj = aujourdhui();
  return etat.calendrier.filter(c => c.equipe === etat.equipe && saisonDe(c.date) === etat.saison && c.date >= auj
    && !etat.matchs.some(m => m.equipe === c.equipe && m.no_match === c.no))
    .sort((a, b) => (a.date + (a.heure || "")).localeCompare(b.date + (b.heure || "")));
}
// Dossier de l'adversaire s'il existe (au moins un match contre elles cette saison)
const aDossier = nom => !!nom && filtres().some(m => cleAdv(m.adversaire) === cleAdv(nom));
// Tournois (data/tournois.json, recopiés dans calendrier.json) : nom, dates « 20–22 nov. », icône de trophée
const tournoi = id => (etat.tournois || []).find(t => t.id === id);
const nomTournoi = c => tournoi(c.tournoi)?.nom || "Tournoi";
function joursTournoi(t, ms) {
  const [d, f] = t ? [t.debut, t.fin] : [ms[0].date, ms[ms.length - 1].date];
  const j = iso => new Date(iso + "T12:00").getDate();
  return d === f ? dateCourte(d) : d.slice(0, 7) === f.slice(0, 7) ? `${j(d)}–${dateCourte(f)}` : `${dateCourte(d)} – ${dateCourte(f)}`;
}
// ---------- Onglet Tournois (2026-11-20 : choix N1, L1, B de Christian)
const parDate = (a, b) => (a.date + (a.heure_debut || a.heure || "")).localeCompare(b.date + (b.heure_debut || b.heure || ""));
const debutC = c => new Date(`${c.date}T${c.heure || "12:00"}`);
function jourRelatif(iso) {
  const j = Math.round((new Date(iso + "T12:00") - new Date(aujourdhui() + "T12:00")) / 864e5);
  return j === 0 ? "aujourd’hui" : j === 1 ? "demain" : j === -1 ? "hier" : dateJour(iso);
}
// Le tournoi concerne l'équipe : equipes (calendrier.json, tools/tournois.py) ; liste vide = pas encore connu (les deux) ;
// vieux calendrier sans equipes : un match au calendrier ou publié
const tournoiPour = (t, eq) => (Array.isArray(t.equipes) ? !t.equipes.length || t.equipes.includes(eq)
  : etat.calendrier.some(c => c.tournoi === t.id && c.equipe === eq) || etat.matchs.some(m => m.tournoi?.id === t.id && m.equipe === eq));
const statutT = t => { const a = aujourdhui(); return a < t.debut ? "avenir" : a > t.fin ? "fini" : "encours"; };
// Tout ce qu'on sait d'un tournoi pour l'équipe choisie : matchs publiés, horaire, prochain match, résultat final
function infoTournoi(t, eq = etat.equipe) {
  const ms = etat.matchs.filter(m => m.tournoi?.id === t.id && m.equipe === eq).sort(parDate);
  const cal = etat.calendrier.filter(c => c.tournoi === t.id && c.equipe === eq).sort(parDate);
  const publie = c => (c.no ? ms.find(m => String(m.no_match) === String(c.no)) : null);
  const restants = cal.filter(c => !publie(c));
  const now = new Date();
  const futurs = restants.filter(c => debutC(c) > now);
  // Résultat final : inscrit à la main dans tournois.json (resultats), sinon d'après la dernière ronde jouée ;
  // « Ronde préliminaire » déduite seulement quand le tournoi est fini et tout est publié
  const fin = ms.find(m => m.ronde === "Finale"), demi = ms.find(m => m.ronde === "Demi-finale");
  const final = t.resultats?.[eq]
    || (fin ? { V: "Championnes", D: "Finalistes", N: "Finale" }[resultat(fin)]
      : demi && resultat(demi) === "D" ? "Demi-finalistes"
      : statutT(t) === "fini" && ms.length && !demi && !restants.some(c => !c.eventuel) ? "Ronde préliminaire" : null);
  const vdn = ["V", "D", "N"].map(r => ms.filter(m => resultat(m) === r).length).join("-");
  // Résultat connu : plus de prochain match possible (rondes éventuelles = non qualifiées)
  const prochain = futurs.find(c => !c.eventuel) || null, possible = prochain || final ? null : futurs[0] || null;
  const podium = ["Championnes", "Finalistes"].includes(final);
  return { t, ms, cal, publie, restants, prochain, possible, final, podium, vdn, statut: statutT(t) };
}
function tournoisEquipe() {
  return (etat.tournois || []).filter(t => saisonDe(t.debut) === etat.saison && tournoiPour(t, etat.equipe));
}
// Étiquette d'état : résultat final (or), en cours (rouge), dans N jours, terminé
function etiquetteT(i) {
  if (i.final) return `<span class="etat-t${i.podium ? " final" : ""}">${esc(i.final)}</span>`;
  if (i.statut === "encours") return `<span class="etat-t direct">En cours</span>`;
  if (i.statut === "avenir") {
    const j = Math.round((new Date(i.t.debut + "T12:00") - new Date(aujourdhui() + "T12:00")) / 864e5);
    return `<span class="etat-t">${j === 1 ? "Demain" : `Dans ${j} jours`}</span>`;
  }
  return `<span class="etat-t">Terminé</span>`;
}
// Bandeau doré dans Matchs pendant un tournoi (de la veille au dernier jour)
function bandeauEnCours() {
  const veille = new Date(Date.now() + 864e5), dem = `${veille.getFullYear()}-${String(veille.getMonth() + 1).padStart(2, "0")}-${String(veille.getDate()).padStart(2, "0")}`;
  const t = tournoisEquipe().find(t => t.debut <= dem && aujourdhui() <= t.fin);
  if (!t) return "";
  const i = infoTournoi(t), c = i.prochain;
  const suite = i.final ? ` · ${esc(i.final)}` : c ? ` · prochain match ${jourRelatif(c.date)}${c.heure ? ` ${heureFr(c.heure)}` : ""}${c.adversaire ? ` contre ${esc(c.adversaire)}` : ""}` : "";
  return `<a class="bandeau-t" href="#/tournoi/${encodeURIComponent(t.id)}">${TROPHEE}<span><b>${esc(t.nom)}</b> ${i.final ? "terminé" : i.statut === "encours" ? "en cours" : "commence demain"}${
    i.ms.length ? ` · ${i.vdn}` : ""}${suite}</span><span class="vers">Voir →</span></a>`;
}
// Portée des stats d'Équipe et de Gardiennes : tous les matchs, saison (hors tournois) ou tournois seulement
const PORTEES = [["tous", "Tous les matchs"], ["saison", "Saison"], ["tournois", "Tournois"]];
const aTournoi = () => filtres().some(m => m.tournoi);
function filtresP() {
  const ms = filtres();
  if (!ms.some(m => m.tournoi)) return ms;
  return etat.portee === "saison" ? ms.filter(m => !m.tournoi) : etat.portee === "tournois" ? ms.filter(m => m.tournoi) : ms;
}
const choixPortee = () => (aTournoi() ? `<div class="choix-g portee" role="group" aria-label="Matchs comptés">${PORTEES.map(([k, l]) =>
  `<button type="button" data-portee="${k}" aria-pressed="${k === (etat.portee || "tous")}">${l}</button>`).join("")}</div>` : "");
const motPortee = () => (aTournoi() ? { saison: ", hors tournois", tournois: ", matchs de tournoi seulement" }[etat.portee] || "" : "");
const videPortee = () => `<p class="vide">Aucun match ${etat.equipe}${motPortee()} pour la saison ${etat.saison}.</p>`;

const TROPHEE = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10v2h3v3a4 4 0 0 1-4 4h-.3A5 5 0 0 1 13 14.9V18h3v3H8v-3h3v-3.1A5 5 0 0 1 8.3 12H8a4 4 0 0 1-4-4V5h3zm0 4H6v1a2 2 0 0 0 1 1.7zm10 0v2.7A2 2 0 0 0 18 8V7z"/></svg>`;
// Bandeau au-dessus des matchs d'un même tournoi (liste des matchs, À venir) ; bilan V-D-N si matchs joués.
// Le bandeau mène à la page du tournoi (résumé si des matchs sont joués, sinon horaire) ; pas sur cette page même.
function bandeauTournoi(id, nom, ms, col, bilan) {
  const t = tournoi(id);
  const vdn = bilan && ms.length ? ` · ${["V", "D", "N"].map(r => ms.filter(m => resultat(m) === r).length).join("-")}` : "";
  const lien = !location.hash.startsWith("#/tournoi/");
  const joue = etat.matchs.some(m => m.tournoi?.id === id && m.equipe === etat.equipe);
  return `<tr class="groupe-t${lien ? " lien" : ""}"${lien ? ` tabindex="0" data-tournoi="${esc(id)}"` : ""}><td colspan="${col}">${TROPHEE}${esc(nom)} <span>· ${joursTournoi(t, ms)}${vdn}</span>${
    lien ? `<b class="vers-t">${joue ? "Résumé" : "Horaire"} →</b>` : ""}</td></tr>`;
}
// Lignes d'une liste, avec un bandeau avant chaque suite de matchs du même tournoi.
// avant : tournoi de la ligne qui précède (liste coupée en deux corps de tableau : pas de 2e bandeau) ;
// tout : liste complète, pour les dates du bandeau
function lignesGroupees(liste, idDe, nomDe, col, ligne, bilan, avant = null, tout = liste) {
  return liste.map(x => {
    const id = idDe(x), h = id && id !== avant ? bandeauTournoi(id, nomDe(x), tout.filter(y => idDe(y) === id), col, bilan) : "";
    avant = id;
    return h + ligne(x);
  }).join("");
}
// Adversaire d'un match du calendrier ; ronde éliminatoire sans adversaire connu : « Demi-finale (2e c. 3e) »
const advCal = c => c.adversaire ? esc(c.adversaire)
  : `<span class="eventuel">${esc(c.ronde || "Ronde éliminatoire")}${c.libelle ? ` (${esc(c.libelle)})` : ""}</span>`;
// Aréna cliquable : ouvre Google Maps (2026-11-21, demande de Christian). Recherche sur le nom sans la glace
// (« - Pad A », « - Arena 2 », « - West »…) ; « aréna » ajouté aux noms courts de la LERQ (« Blainville », « Mascouche »)
function rechercheArena(nom) {
  let q = String(nom || "").replace(/\s*-\s*BLL$/i, "");
  for (let k = 0; k < 2; k++) q = q.replace(/\s*-\s*(Pad|Arena|Rink|Glace|Patinoire|Surface)\b[^-]*$|\s*-\s*(West|East|North|South|Est|Ouest|Nord|Sud)$/i, "");
  return /ar[eé]na|centre|complex|sportsplex|colis[eé]e|place|glaces/i.test(q) ? q : `${q} aréna`;
}
const lienArena = nom => (nom ? `<a class="lieu-lien" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(rechercheArena(nom))}" target="_blank" rel="noopener" title="Ouvrir dans Google Maps">${esc(nom)}</a>` : "");

// tag : « Prochain match » ; dansT : page du tournoi (pas de rappel du nom du tournoi, jour relatif)
function carteProchain(c, tag = "Prochain match", dansT = false) {
  const dossier = aDossier(c.adversaire);
  const lieu = c.tournoi ? `${lienArena(c.endroit)}${c.ronde ? ` · ${esc(c.ronde)}` : ""}` : `${lienArena(c.endroit)} · BLL ${c.domicile ? "à domicile" : "visiteur"}`;
  // Carte = div (le lien de l'aréna ne peut pas être dans un lien) ; data-adv : un clic ailleurs ouvre le dossier
  return `<div class="panneau vedette prochain${c.tournoi ? " en-t" : ""}${dossier ? " lien" : ""}"${dossier ? ` tabindex="0" data-adv="${esc(cleAdv(c.adversaire))}"` : ""}>
    <span class="ved-tag">${tag} · ${dansT ? jourRelatif(c.date) : dateJour(c.date)}${c.heure ? `, ${heureFr(c.heure)}` : ""}</span>
    ${c.tournoi && !dansT ? `<span class="ligne-t" style="margin:0"><span class="tag-t">Tournoi</span>${esc(nomTournoi(c))}</span>` : ""}
    <span class="ved-score"><span class="eq">BLL ${esc(c.equipe)}</span><span class="contre">contre</span><span class="eq">${advCal(c)}</span></span>
    <span class="sous">${lieu} · match no ${esc(c.no)}</span>
    <span class="ved-lien">${dossier ? "Dossier de l’adversaire →" : c.adversaire ? "Premier affrontement de la saison" : ""}</span>
  </div>`;
}
// Les 5 prochains matchs ; les autres dans un 2e corps de tableau, ouvert par « Voir tout le calendrier »
const NB_A_VENIR = 5;
// titre, nb : page d'un tournoi (« Horaire », tous les matchs)
function tableauAVenir(cs, titre = "À venir", NB_A_VENIR = 5) {
  if (!cs.length) return "";
  const t = cs.some(c => c.tournoi);
  const lignes = (liste, avant = null) => lignesGroupees(liste, c => c.tournoi, nomTournoi, 5, c => `<tr class="${aDossier(c.adversaire) ? "lien" : ""}${c.tournoi ? " en-t" : ""}"${aDossier(c.adversaire) ? ` tabindex="0" data-adv="${esc(cleAdv(c.adversaire))}"` : ""}>
      <td>${dateCourte(c.date)}</td><td>${esc(c.heure || "–")}</td>
      <td class="txt">${advCal(c)}${c.tournoi || c.domicile ? "" : ` <span class="vis">(visiteur)</span>`}${c.eventuel ? ` <span class="vis">si qualifiées</span>` : ""}${
        c.endroit ? `<span class="lieu-tel">${lienArena(c.endroit)}</span>` : ""}</td>
      <td class="opt txt">${lienArena(c.endroit)}</td><td class="opt">${esc(c.no)}</td></tr>`, false, avant, cs);
  const reste = cs.slice(NB_A_VENIR);
  return `<h2>${titre}</h2><div class="panneau defile"><table class="a-venir">
    <thead><tr><th>Date</th><th>Heure</th><th>Adversaire</th><th class="opt">Aréna</th><th class="opt">No</th></tr></thead>
    <tbody>${lignes(cs.slice(0, NB_A_VENIR))}</tbody>
    ${reste.length ? `<tbody class="reste-cal"${etat.toutCal ? "" : " hidden"}>${lignes(reste, cs[NB_A_VENIR - 1].tournoi)}</tbody>` : ""}</table>
    ${reste.length ? `<button type="button" class="tout-cal" data-tout-cal>${etat.toutCal ? "Voir moins" : `Voir tout le calendrier (${reste.length} autres)`}</button>` : ""}</div>
    ${note(`Calendrier de la LERQ${t ? " et horaires des tournois" : ""}, relus chaque nuit.`)}`;
}

function toutCalendrier(b) {
  etat.toutCal = !etat.toutCal;
  const r = b.closest(".panneau").querySelector(".reste-cal");
  r.hidden = !etat.toutCal;
  b.textContent = etat.toutCal ? "Voir moins" : `Voir tout le calendrier (${r.rows.length - r.querySelectorAll(".groupe-t").length} autres)`;
}

function vueMatchs() {
  // Du plus vieux au plus récent
  const ms = filtres().sort((a, b) => (a.date + (a.heure_debut || "")).localeCompare(b.date + (b.heure_debut || "")));
  // Prochain match : jamais une ronde éliminatoire dont BLL n'est pas encore sûre (« éventuel »)
  // (la liste À venir le reprend aussi : le calendrier complet)
  const venir = aVenir(), pro = venir.find(c => !c.eventuel);
  if (!ms.length) return `<h1>Matchs ${etat.equipe}</h1><p class="vide">Aucun match ${etat.equipe} pour la saison ${etat.saison}.</p>
    ${bandeauEnCours()}${pro ? carteProchain(pro) : ""}${tableauAVenir(venir)}`;
  // Dernier match en vedette : score et quelques faits saillants, un clic ouvre sa fiche
  const der = ms[ms.length - 1], faits = faitsSaillants(der, true).slice(0, 3);
  const nT = ms.filter(m => m.tournoi).length;
  const rd = resultat(der);
  return `<h1>Matchs ${etat.equipe}</h1><p class="sous">Saison ${etat.saison}, ${ms.length} match${ms.length > 1 ? "s" : ""}${nT ? `, dont ${nT} en tournoi` : ""}</p>
  ${forme(ms)}
  ${bandeauEnCours()}
  <div class="grille g2 vedettes">
  <a class="panneau vedette faits${der.tournoi ? " en-t" : ""}" href="#/match/${encodeURIComponent(der.id)}">
    <span class="ved-tag">Dernier match · ${dateFr(der.date)}</span>
    ${der.tournoi ? `<span class="ligne-t" style="margin:0"><span class="tag-t">Tournoi</span>${esc(der.tournoi.nom)}${der.ronde ? ` · ${esc(der.ronde)}` : ""}</span>` : ""}
    <span class="mini-score" aria-label="BLL ${esc(der.equipe)} ${der.buts.nous}, ${esc(der.adversaire)} ${der.buts.adv}">
      <span class="eq nous${rd === "V" ? " gagne" : ""}">BLL ${esc(der.equipe)}</span><b class="cb${rd === "V" ? " gagne" : ""}">${der.buts.nous}</b>
      <span class="res ${rd}">${rd}</span>
      <span class="eq${rd === "D" ? " gagne" : ""}">${esc(der.adversaire)}</span><b class="cb${rd === "D" ? " gagne" : ""}">${der.buts.adv}</b></span>
    ${faits.length ? `<ul>${faits.map(t => `<li>${t}</li>`).join("")}</ul>` : ""}
    <span class="ved-lien">Voir le match →</span>
  </a>
  ${pro ? carteProchain(pro) : ""}
  </div>
  <div class="panneau defile" style="margin-top:1rem"><table class="liste-matchs">
    <thead><tr><th class="opt">No</th><th>Date</th><th>Adversaire</th><th>Rés.</th><th class="n">Score</th><th class="n opt">Tirs</th><th class="opt">Gardienne</th><th class="n" title="Sorties de zone réussies">% sorties</th><th class="n">% arrêts</th></tr></thead>
    <tbody>${lignesGroupees(ms, m => m.tournoi?.id, m => m.tournoi.nom, 9, m => `
      <tr class="lien${m.tournoi ? " en-t" : ""}" tabindex="0" data-id="${esc(m.id)}">
        <td class="opt">${esc(m.no_match || "–")}</td><td>${dateCourte(m.date)}</td><td class="txt">${esc(m.adversaire)}</td>
        <td><span class="res ${resultat(m)}">${resultat(m)}</span></td>
        <td class="n">${m.buts.nous}–${m.buts.adv}</td>
        <td class="n opt">${m.tirs.nous == null && m.tirs.adv == null ? "–" : `${m.tirs.nous ?? "?"}–${m.tirs.adv ?? "?"}`}</td>
        <td class="opt">${esc(nomsGardiennes(m))}</td>
        <td class="n">${pctC(m.sorties_zone.reussies, m.sorties_zone.tentatives)}</td>
        <td class="n">${svArret(m) == null ? "–" : pctC(m.tirs.adv - m.buts.adv, m.tirs.adv)}</td>
      </tr>`, true)}</tbody></table></div>
  ${tableauAVenir(venir)}`;
}

// Index dans PERIODES (0 à 4, -1 si inconnue) et temps au chrono en secondes
const idxP = p => { const v = String(p ?? "").trim().toLowerCase().replace(/^p/, "").replace(/\.$/, "");
  return v.startsWith("rol") || v.startsWith("prol") ? 4 : ["1", "2", "3", "4"].indexOf(v); };
const sec = t => { const x = /^(\d+):(\d{2})$/.exec(t || ""); return x ? 60 * x[1] + Number(x[2]) : null; };

// Buts des deux équipes dans l'ordre du match : période, puis temps décroissant (le chrono descend).
// Score après chaque but seulement si tous les buts ont leur période et leur temps (sinon l'ordre est incertain).
function deroulement(m) {
  const adv = m.buts_accordes.map(b => ({ eq: "adv", ...b }));
  let nous = (m.buts_marques || []).map(b => ({ eq: "nous", ...b }));
  if (!nous.length && m.buts_par_periode?.nous)   // vieux matchs : seulement le nombre de buts par période
    nous = PERIODES.flatMap(([k], i) => Array.from({ length: m.buts_par_periode.nous[k] || 0 }, () => ({ eq: "nous", periode: String(i + 1), temps: null })));
  const tous = [...adv, ...nous].map(b => ({ ...b, i: idxP(b.periode), s: sec(b.temps) }));
  if (!tous.length) return m.buts.nous + m.buts.adv ? `<p class="vide">Détail des buts non disponible.</p>` : `<p class="vide">Aucun but.</p>`;
  tous.sort((a, b) => ((a.i < 0 ? 9 : a.i) - (b.i < 0 ? 9 : b.i)) || ((b.s ?? -1) - (a.s ?? -1)));
  const complet = adv.length === m.buts.adv && nous.length === m.buts.nous && tous.every(b => b.i >= 0 && b.s != null);
  const sc = { nous: 0, adv: 0 };
  const lignes = tous.map(b => {
    sc[b.eq]++;
    return `<tr class="${b.eq === "nous" ? "but-nous" : "but-adv"}"${b.no != null ? ` data-but="${b.eq}-${b.no}"` : ""}>
      <td>${b.i >= 0 ? PERIODES[b.i][1] : "?"}</td><td>${esc(b.temps || "–")}</td>
      <td class="txt equipe">${b.eq === "nous" ? `BLL ${esc(m.equipe)}` : esc(m.adversaire)}${b.sit && b.sit !== "EG" ? ` <span class="sit" title="${nomSit(b.sit)}">${b.sit}</span>` : ""}</td>
      <td class="txt">${b.type ? `<span class="code-t">${b.type}</span><span class="opt">${TYPES[b.type] || ""}</span>` : "–"}</td>
      <td>${esc(b.zone || "")}</td>${complet ? `<td class="n score-c">${sc.nous}–${sc.adv}</td>` : ""}</tr>`;
  }).join("");
  const manque = m.buts.nous + m.buts.adv - tous.length;
  return `<div class="defile"><table class="deroulement">
    <thead><tr><th>Pér.</th><th>Temps</th><th>But</th><th>Type de jeu</th><th>Zone</th>${complet ? `<th class="n">Score</th>` : ""}</tr></thead>
    <tbody>${lignes}</tbody></table></div>
    ${tous.some(b => b.sit && b.sit !== "EG") ? `<p class="sous" style="font-size:.85rem">${SITS.filter(([k]) => k !== "EG" && tous.some(b => b.sit === k)).map(([k, l]) => `${k} : ${l}`).join(" ; ")}.</p>` : ""}
    ${complet ? "" : `<p class="sous" style="font-size:.85rem">${manque > 0 ? `${manque} but${manque > 1 ? "s" : ""} sans détail. ` : ""}Ordre approximatif : période ou temps manquant pour certains buts.</p>`}`;
}

// Déroulement du match : une bande par période, nos buts au-dessus (bleu), ceux de l'adversaire en dessous (rouge).
// Seuls les buts avec période et temps sont placés ; score à la fin de chaque période si tous le sont.
const DUREE_P = 600;   // périodes de 10 minutes
function ligneTemps(m) {
  const buts = [...m.buts_accordes.map(b => ({ eq: "adv", ...b })), ...(m.buts_marques || []).map(b => ({ eq: "nous", ...b }))]
    .map(b => ({ ...b, i: idxP(b.periode), s: sec(b.temps) })).filter(b => b.i >= 0 && b.s != null);
  if (!buts.length) return "";
  const duree = Math.max(DUREE_P, ...buts.map(b => b.s));
  const complet = buts.length === m.buts.nous + m.buts.adv;
  const prol = buts.some(b => b.i === 4) || [m.tirs_par_periode?.nous, m.tirs_par_periode?.adv].some(o => o && o.prol != null);
  buts.sort((a, b) => a.i - b.i || b.s - a.s);
  const sc = { nous: 0, adv: 0 };
  buts.forEach(b => { sc[b.eq]++; b.score = `${sc.nous}–${sc.adv}`; b.x = (duree - b.s) / duree; });
  // Buts rapprochés de la même équipe : empilés vers l'extérieur
  let voies = 1;
  const bandes = PERIODES.slice(0, prol ? 5 : 4).map(([, lab], i) => {
    const bp = buts.filter(b => b.i === i);
    ["nous", "adv"].forEach(eq => {
      const fins = [];
      bp.filter(b => b.eq === eq).forEach(b => {
        let v = fins.findIndex(x => b.x - x >= 0.15);
        if (v < 0) v = fins.length;
        fins[v] = b.x; b.v = v; voies = Math.max(voies, v + 1);
      });
    });
    const fin = buts.filter(b => b.i <= i);
    const score = complet ? `${fin.filter(b => b.eq === "nous").length}–${fin.filter(b => b.eq === "adv").length}` : "";
    return `<div class="lt-per"><div class="lt-piste">${bp.map(b => `<button type="button" class="lt-but ${b.eq}" data-but="${b.eq}-${b.no}" style="left:calc(8px + (100% - 16px) * ${b.x.toFixed(3)});--v:${b.v}"
      title="${lab} ${esc(b.temps)} – ${b.eq === "nous" ? `BLL ${esc(m.equipe)}` : esc(m.adversaire)}${b.type ? ` (${esc(TYPES[b.type] || b.type)})` : ""}${complet ? `, ${b.score}` : ""}"></button>`).join("")}</div>
      <div class="lt-lab"><span>${lab}</span>${score ? `<b>${score}</b>` : ""}</div></div>`;
  }).join("");
  const manque = m.buts.nous + m.buts.adv - buts.length;
  return `<section class="panneau" style="margin-top:1rem">
    <h3>Déroulement du match</h3>
    <div class="legende-l" style="margin:0 0 .6rem"><span><i class="pt nous"></i>BLL ${esc(m.equipe)}</span><span><i class="pt adv"></i>${esc(m.adversaire)}</span></div>
    <div class="ligne-temps" style="--voies:${voies}">${bandes}</div>
    ${complet ? `<p class="sous" style="font-size:.85rem;margin-top:.4rem">Score à la fin de chaque période.</p>`
      : `<p class="sous" style="font-size:.85rem;margin-top:.4rem">${manque} but${manque > 1 ? "s" : ""} sans période ou sans temps, non placé${manque > 1 ? "s" : ""}.</p>`}
  </section>`;
}

// Faits saillants : quelques phrases neutres tirées des données (retournement, séries de buts, but gagnant,
// période décisive, gardienne, tirs, records de la saison). Les records exigent au moins 3 matchs comparables.
function faitsSaillants(m, liste = false) {
  const saison = etat.matchs.filter(x => x.saison === m.saison && x.equipe === m.equipe);
  const nomEq = eq => (eq === "nous" ? `BLL ${esc(m.equipe)}` : esc(m.adversaire));
  const ord = i => (i === 4 ? "la prolongation" : `la ${i + 1}<sup>${i ? "e" : "re"}</sup> période`);
  const duree = s => [Math.floor(s / 60) ? `${Math.floor(s / 60)} min` : "", s % 60 ? `${s % 60} s` : ""].filter(Boolean).join(" ");
  const record = (val, liste) => liste.length >= 3 && val(m) != null && liste.every(x => x === m || val(x) == null || val(x) < val(m));
  const f = [];
  const buts = [...m.buts_accordes.map(b => ({ eq: "adv", ...b })), ...(m.buts_marques || []).map(b => ({ eq: "nous", ...b }))]
    .map(b => ({ ...b, i: idxP(b.periode), s: sec(b.temps) })).filter(b => b.i >= 0 && b.s != null)
    .sort((a, b) => a.i - b.i || b.s - a.s);
  const r = resultat(m);
  if (buts.length && buts.length === m.buts.nous + m.buts.adv) {
    const sc = { nous: 0, adv: 0 };
    let pire = 0, meilleur = 0;
    buts.forEach(b => {
      b.avant = `${sc.nous}–${sc.adv}`; sc[b.eq]++; b.apres = `${sc.nous}–${sc.adv}`;
      b.t = b.i * DUREE_P + (DUREE_P - b.s);   // temps écoulé dans le match
      pire = Math.min(pire, sc.nous - sc.adv); meilleur = Math.max(meilleur, sc.nous - sc.adv);
    });
    if (pire <= -2 && r !== "D") f.push(`BLL ${esc(m.equipe)} efface un retard de ${-pire} buts et ${r === "V" ? "gagne" : "obtient la nulle"}.`);
    if (meilleur >= 2 && r !== "V") f.push(`${nomEq("adv")} efface une avance de ${meilleur} buts de BLL ${esc(m.equipe)}.`);
    if (r === "V") {
      const gb = buts.filter(b => b.eq === "nous")[m.buts.adv];
      f.push(`But gagnant à ${esc(gb.temps)} dans ${ord(gb.i)}${gb.type ? ` (${esc(TYPES[gb.type] || gb.type)})` : ""}.`);
    }
    // Plus longue série de buts d'une même équipe (sauf si elle a marqué tous les buts du match)
    let serie = null;
    for (let a = 0; a < buts.length;) {
      let z = a; while (z + 1 < buts.length && buts[z + 1].eq === buts[a].eq) z++;
      if (!serie || z - a > serie.n - 1) serie = { eq: buts[a].eq, n: z - a + 1, de: buts[a].avant, a: buts[z].apres };
      a = z + 1;
    }
    if (serie.n >= 3 && serie.n < buts.length) f.push(`${serie.n} buts de suite pour ${nomEq(serie.eq)}, de ${serie.de} à ${serie.a}.`);
    // Rafale : au moins 3 buts d'une même équipe en 5 minutes de jeu ou moins
    ["nous", "adv"].forEach(eq => {
      const t = buts.filter(b => b.eq === eq);
      let best = null;
      for (let a = 0; a < t.length; a++) for (let z = a + 2; z < t.length && t[z].t - t[a].t <= 300; z++)
        if (!best || z - a + 1 > best.n || (z - a + 1 === best.n && t[z].t - t[a].t < best.duree)) best = { n: z - a + 1, duree: t[z].t - t[a].t, i: t[a].i, j: t[z].i };
      if (best) f.push(`${best.n} buts de ${nomEq(eq)} en ${duree(best.duree)}${best.i === best.j ? ` dans ${ord(best.i)}` : ""}.`);
    });
  }
  // Période décisive : écart de 3 buts ou plus dans une période
  const bp = m.buts_par_periode;
  if (bp?.nous && bp?.adv) PERIODES.forEach(([k], i) => {
    const n = bp.nous[k] ?? 0, a = bp.adv[k] ?? 0;
    if (Math.abs(n - a) >= 3) f.push(`${nomEq(n > a ? "nous" : "adv")} remporte ${ord(i)} ${Math.max(n, a)}–${Math.min(n, a)}.`);
  });
  const g = m.gardienne?.nom ? esc(m.gardienne.nom) : "La gardienne";
  if (partsG(m).length > 1) f.push(`Changement de gardienne : ${partsG(m).map(p => esc(p.nom || "?")).join(", puis ")}.`);
  else if (m.tirs.adv) {
    const rec = record(x => svArret(x), saison.filter(x => x.tirs.adv));
    f.push(m.buts.adv === 0 ? `Blanchissage pour ${g} : ${m.tirs.adv} arrêts.`
      : `${g} arrête ${m.tirs.adv - m.buts.adv} des ${m.tirs.adv} tirs (${pct(m.tirs.adv - m.buts.adv, m.tirs.adv)})${rec ? " : meilleur % d’arrêts de la saison" : ""}.`);
  }
  if (m.tirs.nous != null && m.tirs.adv != null) {
    const [hi, lo, eq] = m.tirs.nous >= m.tirs.adv ? [m.tirs.nous, m.tirs.adv, "nous"] : [m.tirs.adv, m.tirs.nous, "adv"];
    if (hi - lo >= 10 || (lo && hi >= 2 * lo)) f.push(`${nomEq(eq)} domine aux tirs cadrés, ${hi} à ${lo}.`);
    if (record(x => x.tirs.nous, saison.filter(x => x.tirs.nous != null))) f.push(`${m.tirs.nous} tirs cadrés : sommet de la saison pour BLL ${esc(m.equipe)}.`);
  }
  const sz = m.sorties_zone;
  if (sz.tentatives && record(x => x.sorties_zone.tentatives ? x.sorties_zone.reussies / x.sorties_zone.tentatives : null, saison.filter(x => x.sorties_zone.tentatives)))
    f.push(`Meilleur taux de sorties de zone de la saison : ${pct(sz.reussies, sz.tentatives)} (${sz.reussies} sur ${sz.tentatives}).`);
  if (liste) return f;   // carte du dernier match (liste des matchs)
  if (!f.length) return "";
  return `<section class="panneau faits" style="margin-top:1rem"><h3>Faits saillants</h3>
    <ul>${f.slice(0, 6).map(t => `<li>${t}</li>`).join("")}</ul></section>`;
}

// Titre de page avec ses boutons : Partager (si texte de partage) et Imprimer
const ICONE_IMP = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 9V3h10v6M7 17H4v-6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v6h-3M7 14h10v7H7z"/></svg>`;
const ICONE_PART = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="M8.3 10.8l7.4-4.4M8.3 13.2l7.4 4.4"/></svg>`;
function titreActions(titre, partage) {
  return `<div class="titre-imp"><h1>${titre}</h1><div class="actions">
    ${partage ? `<button type="button" class="imprimer" data-act="partager" data-texte="${esc(partage)}">${ICONE_PART}<span>Partager</span></button>` : ""}
    <button type="button" class="imprimer" data-act="imprimer">${ICONE_IMP}<span>Imprimer</span></button></div></div>`;
}
// Partage du téléphone (Messenger, texto…) ; sur ordi sans partage : lien copié
async function partager(b) {
  const url = location.href, texte = b.dataset.texte;
  if (navigator.share) { try { await navigator.share({ title: texte, text: texte, url }); } catch (e) { /* annulé */ } return; }
  try { await navigator.clipboard.writeText(`${texte}\n${url}`); } catch (e) { prompt("Lien du match :", url); return; }
  const s = b.querySelector("span"); s.textContent = "Lien copié";
  setTimeout(() => { s.textContent = "Partager"; }, 2000);
}

function vueMatch(id) {
  const m = etat.matchs.find(x => x.id === id);
  if (!m) return `<a class="retour" href="#/matchs">← Matchs</a><p class="vide">Ce match n’existe pas ou n’a pas encore été publié.</p>`;
  const nums = {}, numsN = {};
  m.buts_accordes.forEach(b => { if (b.zone) (nums[b.zone] = nums[b.zone] || []).push(b.no); });
  (m.buts_marques || []).forEach(b => { if (b.zone) (numsN[b.zone] = numsN[b.zone] || []).push(b.no); });
  const tp = m.tirs_par_periode;
  const ligneP = (lab, o, tot) => `<div class="l">${lab}</div>${PERIODES.map(([k]) => `<div>${o ? o[k] ?? "–" : "–"}</div>`).join("")}<div class="tot">${tot ?? "–"}</div>`;
  const sz = m.sorties_zone, szp = sz.par_periode;
  const pctP = k => szp && szp.tentatives[k] ? pctN(szp.reussies[k], szp.tentatives[k]) : "–";
  const partage = `BLL ${m.equipe} ${m.buts.nous} – ${m.buts.adv} ${m.adversaire}, ${dateCourte(m.date)}`;
  // Tableau de marque : chiffre de la gagnante en blanc vif, « prol. » si un but est venu en prolongation
  const r = resultat(m), prol = [...m.buts_accordes, ...(m.buts_marques || [])].some(b => idxP(b.periode) === 4)
    || !!(m.buts_par_periode?.nous?.prol || m.buts_par_periode?.adv?.prol);
  return `<a class="retour" href="#/matchs">← Matchs</a>
  ${titreActions(`${esc(m.equipe)} contre ${esc(m.adversaire)}`, partage)}
  <p class="sous">${dateFr(m.date)}${m.heure_debut ? `, ${m.heure_debut}${m.heure_fin ? "–" + m.heure_fin : ""}` : ""}${m.no_match ? `, match no ${esc(m.no_match)}` : ""}</p>
  ${m.tournoi ? `<p class="ligne-t"><span class="tag-t">Tournoi</span><a href="#/tournoi/${encodeURIComponent(m.tournoi.id)}">${esc(m.tournoi.nom)}</a>${m.ronde ? ` · ${esc(m.ronde)}` : ""}</p>` : ""}
  <div class="score" role="group" aria-label="Score final : BLL ${esc(m.equipe)} ${m.buts.nous}, ${esc(m.adversaire)} ${m.buts.adv}">
    <div class="eq nous">BLL ${esc(m.equipe)}<small>${m.tirs.nous ?? "–"} tirs cadrés</small></div>
    <div class="pts"><b class="cb${r === "V" ? " gagne" : ""}">${m.buts.nous}</b>
      <span class="fin">Final${prol ? "<br>prol." : ""}</span><b class="cb${r === "D" ? " gagne" : ""}">${m.buts.adv}</b></div>
    <div class="eq droite">${esc(m.adversaire)}<small>${m.tirs.adv ?? "–"} tirs cadrés</small></div>
    ${gardiennesScore(m)}
  </div>
  ${faitsSaillants(m)}
  ${compareSaison(m)}
  ${ligneTemps(m)}

  <div class="grille g2" style="margin-top:1rem">
    <section class="panneau">
      <h3>Sommaire</h3>
      ${deroulement(m)}
    </section>
    <section class="panneau">
      <h3>Par période</h3>
      <div class="periodes">
        <div></div>${PERIODES.map(([, l]) => `<div class="t">${l}</div>`).join("")}<div class="t">Total</div>
        <div class="sec">Buts</div>
        ${ligneP("BLL", m.buts_par_periode?.nous, m.buts.nous)}${ligneP("Adv.", m.buts_par_periode?.adv, m.buts.adv)}
        <div class="sec">Tirs cadrés</div>
        ${ligneP("BLL", tp.nous, m.tirs.nous)}${ligneP("Adv.", tp.adv, m.tirs.adv)}
      </div>
      ${m.buts_par_periode?.nous && m.buts_par_periode?.adv && tp.nous && tp.adv ? "" : `<p class="sous" style="font-size:.85rem">– : donnée non disponible pour ce match.</p>`}
    </section>
  </div>

  <div class="grille g2" style="margin-top:1rem">
    <section class="panneau">
      <h3>Buts accordés</h3>
      <p class="sous" style="margin-bottom:.75rem">${gardiennesMatch(m)}</p>
      ${filet(nums, "numeros")}
    </section>
    <section class="panneau">
      <h3>Où entrent nos buts</h3>
      ${Object.keys(numsN).length ? `<p class="sous" style="margin-bottom:.75rem">Numéros des buts BLL dans le filet adverse</p>${filet(numsN, "numeros", true)}`
        : `<p class="vide">${m.buts.nous ? "Zone non notée pour nos buts." : "Aucun but marqué."}</p>`}
    </section>
  </div>
  ${aLieux([m], "buts_marques") || aLieux([m], "buts_accordes") ? `<section class="panneau carte-m" style="margin-top:1rem">
    <h3>D’où partent les buts</h3>
    <div class="legende-l" style="margin:0 0 .6rem"><span><i class="pt nous"></i>BLL ${esc(m.equipe)} (dans leur zone)</span><span><i class="pt adv"></i>${esc(m.adversaire)} (dans notre zone)</span></div>
    ${patinoire([...ptsLieux([m], "buts_marques", true), ...ptsLieux([m], "buts_accordes", true)], undefined, 21)}
    ${note("Filet en haut, vu de la tireuse ; numéros des buts. Toucher un point allume sa ligne dans le Sommaire et sa zone dans le filet.")}
  </section>` : ""}

  <div class="grille g2" style="margin-top:1rem">
    <section class="panneau">
      <h3>Sorties de zone</h3>
      <div class="chiffres">
        <div class="chiffre"><b>${sz.reussies ?? "–"}</b><span>réussies</span></div>
        <div class="chiffre"><b>${sz.tentatives ?? "–"}</b><span>tentatives</span></div>
        <div class="chiffre accent"><b>${pct(sz.reussies, sz.tentatives)}</b><span>taux de réussite</span></div>
      </div>
      ${szp ? `<div class="periodes" style="margin-top:1rem">
        <div></div>${PERIODES.map(([, l]) => `<div class="t">${l}</div>`).join("")}<div class="t">Total</div>
        ${ligneP("Réussies", szp.reussies, sz.reussies)}${ligneP("Tentées", szp.tentatives, sz.tentatives)}
        <div class="l">%</div>${PERIODES.map(([k]) => `<div>${pctP(k)}</div>`).join("")}<div class="tot">${pctN(sz.reussies, sz.tentatives)}</div>
      </div>` : sz.tentatives ? `<p class="sous" style="font-size:.85rem">Détail par période non disponible pour ce match.</p>` : ""}
    </section>
    ${m.notes ? `<section class="panneau"><h3>Observations et notes</h3><p class="notes">${esc(m.notes)}</p></section>` : ""}
    ${m.responsable ? `<p class="saisi-par">Statistiques saisies par <b>${esc(m.responsable.trim().replace(/^\p{Ll}/u, c => c.toUpperCase()))}</b> lors du match.</p>` : ""}
  </div>`;
}

function vueGardiennes() {
  const ms = filtresP();
  if (!ms.length) return `<h1>Gardiennes ${etat.equipe}</h1>${choixPortee()}${videPortee()}`;
  // Une « apparition » par gardienne et par match : copie du match réduite à sa part (buts accordés pendant
  // qu'elle était dans le filet, tirs reçus) ; _p = sa part (minutes, décision, blanchissage), _complet = seule du match
  const groupes = {};
  ms.forEach(m => partsG(m).forEach((p, i) => {
    const k = cleGardienne(p);
    (groupes[k] = groupes[k] || { g: p, ms: [] }).ms.push({ ...m, _p: p, _complet: partsG(m).length === 1,
      buts: { ...m.buts, adv: p.buts }, tirs: { ...m.tirs, adv: p.tirs },
      buts_accordes: m.buts_accordes.filter(b => (b.gardienne ?? 0) === i) });
  }));
  const tries = Object.entries(groupes).sort(([, a], [, b]) => b.ms.length - a.ms.length);
  const choix = tries.some(([k]) => k === etat.gardienne) ? etat.gardienne : tries[0]?.[0];   // fiche affichée
  // Ligne Équipe : par match (décision du match, blanchissage d'équipe, minutes de toutes les gardiennes)
  const equipe = ms.map(m => ({ ...m, _p: { decision: resultat(m), blanchissage: m.buts.adv === 0,
    minutes: partsG(m).reduce((s, p) => s + p.minutes, 0) } }));
  const minutes = ms => ms.reduce((s, m) => s + m._p.minutes, 0);
  // Tableau comparatif : une ligne par gardienne (un clic descend à sa fiche détaillée)
  const ligneG = (nom, ms, cle) => {
    const avecTirs = ms.filter(m => m.tirs.adv != null);
    const tc = avecTirs.reduce((s, m) => s + m.tirs.adv, 0), baT = avecTirs.reduce((s, m) => s + m.buts.adv, 0);
    const ba = ms.reduce((s, m) => s + m.buts.adv, 0);
    const dec = x => ms.filter(m => m._p.decision === x).length;
    const bl = ms.filter(m => m._p.blanchissage).length;   // blanchissages : seule dans le filet, aucun but accordé
    // data-v : valeur brute pour le tri par colonne (trierTableau)
    const min = minutes(ms), cell = (v, txt, cls = "n") => `<td class="${cls}" data-v="${v ?? ""}">${txt}</td>`;
    return `<tr${cle ? ` class="lien" tabindex="0" data-g="${esc(cle)}"` : ""}>
      <td class="txt nom-g" data-v="${esc(nom.replace(/<[^>]+>/g, ""))}">${nom}</td>${cell(ms.length, ms.length)}
      ${cell(dec("V"), dec("V"), "n v")}${cell(dec("D"), dec("D"), "n d")}${cell(dec("N"), dec("N"))}
      ${cell(ba, ba)}${cell(bl, bl)}${cell(tc, tc)}
      ${cell(tc ? (tc - baT) / tc : null, pct(tc - baT, tc), "n fort")}${cell(min ? ba * 40 / min : null, moy40(ba, min))}${cell(min, tg(min), "n opt")}</tr>`;
  };
  const th = (lab, cls = "n") => `<th class="${cls}" tabindex="0" aria-sort="none" title="Trier">${lab}</th>`;
  const tableau = `<section class="panneau sommaire-g" style="margin-top:1rem"><div class="defile"><table class="triable">
    <thead><tr>${th("Gardienne", "")}${th("MJ")}${th("V")}${th("D")}${th("N")}
      ${th("BA")}${th("BL")}${th("TC")}${th("% arr.")}${th("MOY")}${th("TG", "n opt")}</tr></thead>
    <tbody>${tries.map(([cle, { g, ms }]) => ligneG(`${esc(g.nom || "Non indiquée")}${g.numero != null ? ` <span class="no">#${g.numero}</span>` : ""}`, ms, cle)).join("")}</tbody>
    ${tries.length > 1 ? `<tfoot>${ligneG("Équipe", equipe)}</tfoot>` : ""}
  </table></div>
  <div class="legende-g">${note(`<b>MJ</b> matchs joués · <b>V/D/N</b> victoires, défaites, nulles (la décision va à la gardienne dans le filet au
    but gagnant, ou au dernier but d’un nul) · <b>BA</b> buts accordés · <b>BL</b> blanchissages (seule dans le filet, aucun but accordé) ·
    <b>TC</b> tirs cadrés contre · <b>% arr.</b> pourcentage d’arrêts · <b>MOY</b> buts accordés par 40 minutes de jeu (un match) ·
    <b>TG</b> temps de glace. TC et % arr. : matchs où les tirs sont notés. Toucher un en-tête pour trier (deux fois : ordre inverse).`,
    "Abréviations")}</div></section>`;
  const cartes = tries.map(([cle, { g, ms }]) => {
    const avecTirs = ms.filter(m => m.tirs.adv != null);
    const tirs = avecTirs.reduce((s, m) => s + m.tirs.adv, 0);
    const ba = ms.reduce((s, m) => s + m.buts.adv, 0);
    const baTirs = avecTirs.reduce((s, m) => s + m.buts.adv, 0);
    const ag = agregerButs(ms);
    const v = ms.filter(m => m._p.decision === "V").length, d = ms.filter(m => m._p.decision === "D").length;
    const n = ms.filter(m => m._p.decision === "N").length, min = minutes(ms);
    const pts = [...avecTirs].filter(m => m.tirs.adv).sort((a, b) => a.date.localeCompare(b.date))
      .map(m => ({ date: m.date, v: svArret(m), m, tirs: m.tirs.adv, buts: m.buts.adv }));
    // Par période : matchs joués au complet (seule dans le filet) où chaque but accordé a sa période ;
    // % d'arrêts si les tirs par période sont connus aussi. Prolongation null = pas jouée.
    const avecBP = ms.filter(m => m._complet && m.buts_par_periode?.adv), avecTP = avecBP.filter(m => m.tirs_par_periode.adv);
    const parP = k => {
      const b = avecBP.map(m => m.buts_par_periode.adv[k]).filter(v => v != null);
      const t = avecTP.filter(m => m.tirs_par_periode.adv[k] != null && m.buts_par_periode.adv[k] != null);
      const tirsP = t.reduce((s, m) => s + m.tirs_par_periode.adv[k], 0), butsT = t.reduce((s, m) => s + m.buts_par_periode.adv[k], 0);
      return { buts: b.length ? b.reduce((s, v) => s + v, 0) : null, n: b.length,
               arrets: pctN(tirsP - butsT, tirsP) };   // 1 décimale : l'écart entre gardiennes est souvent minime
    };
    const P = Object.fromEntries(PERIODES.map(([k]) => [k, parP(k)]));
    const totBP = PERIODES.reduce((s, [k]) => s + (P[k].buts ?? 0), 0);
    const tirsTP = avecTP.reduce((s, m) => s + m.tirs.adv, 0), butsTP = avecTP.reduce((s, m) => s + m.buts.adv, 0);
    const blocP = avecBP.length ? `
      <h3 style="margin-top:1.25rem">Buts accordés par période</h3>
      <div class="periodes">
        <div></div>${PERIODES.map(([, l]) => `<div class="t">${l}</div>`).join("")}<div class="t">Total</div>
        <div class="l">Buts</div>${PERIODES.map(([k]) => `<div>${P[k].buts ?? "–"}</div>`).join("")}<div class="tot">${totBP}</div>
        <div class="l">Moy.</div>${PERIODES.map(([k]) => `<div>${P[k].n ? moy(P[k].buts, P[k].n) : "–"}</div>`).join("")}<div class="tot">${moy(totBP, avecBP.length)}</div>
        <div class="l">% arr.</div>${PERIODES.map(([k]) => `<div>${P[k].arrets}</div>`).join("")}<div class="tot">${pctN(tirsTP - butsTP, tirsTP)}</div>
      </div>
      ${note(`Moy. = buts accordés par match. Buts et moyenne : ${avecBP.length} sur ${ms.length} match${ms.length > 1 ? "s" : ""}
        (joués au complet, où la période de chaque but est connue). % d’arrêts : ${avecTP.length} match${avecTP.length > 1 ? "s" : ""} où les tirs par période sont connus aussi.`)}` : "";
    // Tableau match par match, du plus vieux au plus récent ; la moyenne de la saison n'apparaît qu'au total
    const lignes = [...ms].sort((a, b) => (a.date + (a.heure_debut || "")).localeCompare(b.date + (b.heure_debut || ""))).map(m => `
      <tr class="lien${m.tournoi ? " en-t" : ""}" tabindex="0" data-id="${esc(m.id)}">
        <td>${dateCourte(m.date)}${tagT(m)}</td><td class="txt">${esc(m.adversaire)}</td>
        <td>${m._p.decision ? `<span class="res ${m._p.decision}">${m._p.decision}</span>` : "–"}</td>
        <td class="n">${m.tirs.adv ?? "–"}</td><td class="n">${m.buts.adv}</td>
        <td class="n">${svArret(m) == null ? "–" : pct(m.tirs.adv - m.buts.adv, m.tirs.adv)}</td>
        <td class="n opt">${tg(m._p.minutes)}</td></tr>`).join("");
    return `<section class="panneau gardienne" id="g-${esc(cle.replace(/[^\w-]/g, "_"))}" data-gcarte="${esc(cle)}"${cle === choix ? "" : " hidden"}>
      <header class="entete-g">
        ${g.numero != null ? `<span class="filigrane" aria-hidden="true">${g.numero}</span><span class="dossard">${g.numero}</span>` : ""}
        <h2>${esc(g.nom || "Gardienne")}</h2>
        <span class="bilan-g">${ms.length} MJ · ${v}-${d}-${n} · ${pct(tirs - baTirs, tirs)}</span>
      </header>
      <div class="chiffres">
        <div class="chiffre accent"><b>${pct(tirs - baTirs, tirs)}</b><span>% d’arrêts</span></div>
        <div class="chiffre"><b>${moy40(ba, min)}</b><span>buts accordés / 40 min</span></div>
        <div class="chiffre"><b>${ms.length}</b><span>matchs (${v}-${d}-${n})</span></div>
        <div class="chiffre"><b>${tirs}</b><span>tirs reçus</span></div>
        <div class="chiffre"><b>${ba}</b><span>buts accordés</span></div>
        <div class="chiffre"><b>${tg(min)}</b><span>temps de glace</span></div>
      </div>
      <h3 style="margin-top:1.25rem">Buts accordés match par match</h3>
      <div class="defile"><table class="serre">
        <thead><tr><th>Date</th><th>Adversaire</th><th>Déc.</th><th class="n">Tirs</th><th class="n">BA</th><th class="n">% arr.</th><th class="n opt">TG</th></tr></thead>
        <tbody>${lignes}</tbody>
        <tfoot><tr><td>Total</td><td>${ms.length} match${ms.length > 1 ? "s" : ""}</td><td>${v}-${d}-${n}</td>
          <td class="n">${tirs}</td><td class="n">${ba}</td><td class="n">${pct(tirs - baTirs, tirs)}</td><td class="n opt">${tg(min)}</td></tr></tfoot>
      </table></div>
      ${legendeT(ms)}
      ${blocP}
      ${pts.length > 1 ? `<h3 style="margin-top:1.25rem">% d’arrêts match après match</h3>${tendance(pts)}` : ""}
      <div class="grille g2" style="margin-top:1.25rem">
        <div><h3>Où entrent les buts</h3>${filet(ag.zones, "chaleur")}</div>
        <div><h3>Types de jeu</h3>${barresTypes(ag.types, ag.n)}</div>
      </div>
      ${aLieux(ms, "buts_accordes") ? `<div class="carte-g"><h3 style="margin-top:1.25rem">D’où partent les buts</h3>${carteButs(ms, "buts_accordes", "")}</div>` : ""}
    </section>`;
  });
  // Une fiche à la fois : onglets au nom des gardiennes (toutes imprimées)
  const onglets = tries.length > 1 ? `<div class="onglets-g" role="tablist" aria-label="Fiche de la gardienne">${tries.map(([cle, { g }]) =>
    `<button type="button" role="tab" data-gsel="${esc(cle)}" aria-selected="${cle === choix}">${esc(g.nom || "Non indiquée")}${
      g.numero != null ? ` <span class="no">#${g.numero}</span>` : ""}</button>`).join("")}</div>` : "";
  return `<h1>Gardiennes ${etat.equipe}</h1><p class="sous">Cumulatif de la saison ${etat.saison}${motPortee()}. V-D-N = victoires, défaites, nulles.</p>
    ${choixPortee()}
    ${tableau}
    ${onglets}
    <div class="grille" style="margin-top:${onglets ? ".5rem" : "1rem"}">${cartes.join("")}</div>`;
}
// Onglet ou ligne du tableau comparatif : affiche la fiche de cette gardienne (choix gardé en changeant d'onglet)
function choisirGardienne(cle, defiler) {
  etat.gardienne = cle;
  document.querySelectorAll("[data-gcarte]").forEach(c => { c.hidden = c.dataset.gcarte !== cle; });
  document.querySelectorAll("[data-gsel]").forEach(b => b.setAttribute("aria-selected", b.dataset.gsel === cle));
  if (defiler) (document.querySelector(".onglets-g") || document.querySelector(`[data-gcarte="${CSS.escape(cle)}"]`))?.scrollIntoView({ behavior: "smooth" });
}

function vueEquipe() {
  const ms = filtresP();
  if (!ms.length) return `<h1>Équipe ${etat.equipe}</h1>${choixPortee()}${videPortee()}`;
  const somme = f => ms.reduce((s, m) => s + (f(m) ?? 0), 0);
  const v = ms.filter(m => resultat(m) === "V").length, d = ms.filter(m => resultat(m) === "D").length, n = ms.length - v - d;
  const bp = somme(m => m.buts.nous), bc = somme(m => m.buts.adv);
  const avecTn = ms.filter(m => m.tirs.nous != null), avecTa = ms.filter(m => m.tirs.adv != null);
  const tp = somme(m => m.tirs.nous), tc = somme(m => m.tirs.adv);
  const szT = somme(m => m.sorties_zone.tentatives), szR = somme(m => m.sorties_zone.reussies);
  const avecP = ms.filter(m => m.tirs_par_periode.nous && m.tirs_par_periode.adv);
  const moyP = (cote, k) => {
    // La prolongation est null quand il n'y en a pas eu : on ne compte que les matchs où la période existe
    const vals = avecP.map(m => m.tirs_par_periode[cote][k]).filter(v => v != null);
    return vals.length ? (vals.reduce((s, v) => s + v, 0) / vals.length).toFixed(1).replace(".", ",") : "–";
  };
  // Buts par période : seulement les matchs où chaque but a sa période (pas les premiers matchs de la saison)
  const avecB = { nous: ms.filter(m => m.buts_par_periode?.nous), adv: ms.filter(m => m.buts_par_periode?.adv) };
  const totB = (cote, k) => {
    const vals = avecB[cote].map(m => m.buts_par_periode[cote][k]).filter(v => v != null);
    return vals.length ? vals.reduce((s, v) => s + v, 0) : null;
  };
  const ligneB = (lab, cote) => `<div class="l">${lab}</div>${PERIODES.map(([k]) => `<div>${totB(cote, k) ?? "–"}</div>`).join("")}
    <div class="tot">${avecB[cote].length ? PERIODES.reduce((s, [k]) => s + (totB(cote, k) ?? 0), 0) : "–"}</div>`;
  const nbM = n => `${n} match${n > 1 ? "s" : ""}`;
  const chrono = [...ms].sort((a, b) => (a.date + (a.heure_debut || "")).localeCompare(b.date + (b.heure_debut || "")));
  // Sorties de zone par période : totaux des matchs où le détail par période est connu
  const avecSz = ms.filter(m => m.sorties_zone.par_periode);
  const totSz = (x, k) => { const v = avecSz.map(m => m.sorties_zone.par_periode[x][k]).filter(v => v != null);
    return v.length ? v.reduce((s, n) => s + n, 0) : null; };
  const szP = Object.fromEntries(PERIODES.map(([k]) => [k, { r: totSz("reussies", k), t: totSz("tentatives", k) }]));
  const szPt = avecSz.reduce((s, m) => s + m.sorties_zone.tentatives, 0), szPr = avecSz.reduce((s, m) => s + m.sorties_zone.reussies, 0);
  const ag = agregerButs(ms), agN = agregerButs(ms, "buts_marques");
  const detN = ms.reduce((s, m) => s + (m.buts_marques || []).filter(b => b.type || b.zone).length, 0);
  // Tuile Sorties cliquable s'il y a un graphique (≥ 2 matchs avec sorties) ou le tableau par période
  const szCible = (ms.length > 1 && ms.filter(m => m.sorties_zone.tentatives).length > 1) || avecSz.length > 0;
  return `${titreActions(`Équipe ${etat.equipe}`)}<p class="sous">Cumulatif de la saison ${etat.saison}${motPortee()}</p>
  ${choixPortee()}
  <section class="panneau" style="margin-top:1rem">
    <div class="chiffres" style="margin-top:0">
      ${tuileVers(`${v}-${d}-${n}`, "fiche V-D-N", "buts")}
      ${tuileVers(`${bp}–${bc}`, "buts pour et contre", "buts")}
      ${tuileVers(moy(bp, ms.length), "buts pour / match", "buts")}
      ${tuileVers(moy(bc, ms.length), "buts contre / match", "buts")}
      ${tuileVers(moy(tp, avecTn.length, 1), "tirs pour / match", "tirs")}
      ${tuileVers(moy(tc, avecTa.length, 1), "tirs contre / match", "tirs")}
      ${tuileVers(pct(szR, szT), "sorties de zone réussies", szCible ? "sz" : null, true)}
    </div>
    ${forme(ms)}
  </section>
  ${ms.length > 1 ? progressionSaison(chrono) : ""}
  <div class="grille g2" style="margin-top:1rem">
    <section class="panneau" id="par-periode-tirs">
      <h3>Tirs cadrés moyens par période</h3>
      <div class="periodes">
        <div></div>${PERIODES.map(([, l]) => `<div class="t">${l}</div>`).join("")}<div class="t"></div>
        <div class="l">BLL</div>${PERIODES.map(([k]) => `<div>${moyP("nous", k)}</div>`).join("")}<div></div>
        <div class="l">Contre</div>${PERIODES.map(([k]) => `<div>${moyP("adv", k)}</div>`).join("")}<div></div>
      </div>
      ${note(`Sur ${avecP.length} match${avecP.length > 1 ? "s" : ""} avec tirs par période.`)}
    </section>
    <section class="panneau" id="par-periode-buts">
      <h3>Buts par période</h3>
      <div class="periodes">
        <div></div>${PERIODES.map(([, l]) => `<div class="t">${l}</div>`).join("")}<div class="t">Total</div>
        ${ligneB("BLL", "nous")}${ligneB("Contre", "adv")}
      </div>
      ${note(`Total de la saison, seulement pour les matchs où la période de chaque but est connue :
        ${avecB.nous.length} sur ${nbM(ms.length)} pour la ligne BLL, ${avecB.adv.length} sur ${nbM(ms.length)} pour la ligne Contre.`)}
    </section>
  </div>
  ${facteurs(ms)}
  ${minuteParMinute(ms)}
  ${aSits(ms) ? `<section class="panneau" style="margin-top:1rem"><h3>Buts selon la situation</h3>${situations(ms)}</section>` : ""}
  ${avecSz.length ? `<section class="panneau" id="par-periode-sz" style="margin-top:1rem">
    <h3>Sorties de zone par période</h3>
    <div class="periodes">
      <div></div>${PERIODES.map(([, l]) => `<div class="t">${l}</div>`).join("")}<div class="t">Total</div>
      <div class="l">Réussies</div>${PERIODES.map(([k]) => `<div>${szP[k].r ?? "–"}</div>`).join("")}<div class="tot">${szPr}</div>
      <div class="l">Tentées</div>${PERIODES.map(([k]) => `<div>${szP[k].t ?? "–"}</div>`).join("")}<div class="tot">${szPt}</div>
      <div class="l">%</div>${PERIODES.map(([k]) => `<div>${pctN(szP[k].r, szP[k].t)}</div>`).join("")}<div class="tot">${pctN(szPr, szPt)}</div>
    </div>
    ${note(`Total de la saison, seulement pour les matchs où les sorties de zone sont notées par période : ${avecSz.length} sur ${nbM(ms.length)}.`)}
  </section>` : ""}
  <div class="grille g2" style="margin-top:1rem">
    <section class="panneau">
      <h3>Nos buts par type de jeu</h3>${barresTypes(agN.types, agN.n, true)}
      ${note(`${detN} de nos ${bp} buts ont un type ou une zone notés (saisie téléphone ou section 3 du Sommaire).`)}
    </section>
    <section class="panneau">
      <h3>Où entrent nos buts</h3>${Object.keys(agN.zones).length ? filet(agN.zones, "chaleur") : `<p class="vide">Aucun de nos buts n’a de zone notée.</p>`}    </section>
  </div>
  <div class="grille g2" style="margin-top:1rem">
    <section class="panneau">
      <h3>Buts accordés par type de jeu</h3>${barresTypes(ag.types, ag.n)}
    </section>
    <section class="panneau">
      <h3>Où entrent les buts accordés</h3>${filet(ag.zones, "chaleur")}
    </section>
  </div>
  ${aLieux(ms, "buts_marques") || aLieux(ms, "buts_accordes") ? `<div class="grille g2" style="margin-top:1rem">
    <section class="panneau"><h3>D’où partent nos buts</h3>${carteButs(ms, "buts_marques", "Aucun de nos buts n’a de position notée.")}</section>
    <section class="panneau"><h3>D’où partent les buts accordés</h3>${carteButs(ms, "buts_accordes", "Aucun but accordé n’a de position notée.")}</section>
  </div>` : ""}`;
}

/* ---------- Adversaires : dossier d'avant-match */
// Même adversaire malgré la casse, les accents ou les espaces (« Rive-Sud » = « rive sud »)
const cleAdv = nom => String(nom || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
function parAdversaire(ms) {
  const g = {};
  ms.forEach(m => (g[cleAdv(m.adversaire)] = g[cleAdv(m.adversaire)] || []).push(m));
  // Nom affiché : celui du match le plus récent
  return Object.entries(g).map(([cle, l]) => {
    l.sort((a, b) => (a.date + (a.heure_debut || "")).localeCompare(b.date + (b.heure_debut || "")));
    return { cle, nom: l[l.length - 1].adversaire, ms: l };
  });
}

// Moyennes par match d'un groupe de matchs (dossier adversaire : contre elles / toute la saison)
function moyennes(ms) {
  const avec = f => ms.filter(m => f(m) != null);
  const tn = avec(m => m.tirs.nous), ta = avec(m => m.tirs.adv), sz = ms.filter(m => m.sorties_zone.tentatives);
  const s = (l, f) => l.reduce((t, m) => t + f(m), 0);
  return {
    bp: moy(s(ms, m => m.buts.nous), ms.length), bc: moy(s(ms, m => m.buts.adv), ms.length),
    tp: moy(s(tn, m => m.tirs.nous), tn.length, 1), tc: moy(s(ta, m => m.tirs.adv), ta.length, 1),
    arr: pct(s(ta, m => m.tirs.adv - m.buts.adv), s(ta, m => m.tirs.adv)),
    sz: pct(s(sz, m => m.sorties_zone.reussies), s(sz, m => m.sorties_zone.tentatives)),
  };
}

function vueAdversaires() {
  const groupes = parAdversaire(filtres()).sort((a, b) => b.ms[b.ms.length - 1].date.localeCompare(a.ms[a.ms.length - 1].date));
  if (!groupes.length) return `<h1>Adversaires ${etat.equipe}</h1><p class="vide">Aucun match ${etat.equipe} pour la saison ${etat.saison}.</p>`;
  return `<h1>Adversaires ${etat.equipe}</h1><p class="sous">Saison ${etat.saison}. Choisir une équipe pour voir son dossier.</p>
  <div class="panneau defile" style="margin-top:1rem"><table>
    <thead><tr><th>Adversaire</th><th class="n">PJ</th><th class="n">V-D-N</th><th class="n">Buts</th><th class="n opt">Dernier match</th></tr></thead>
    <tbody>${groupes.map(({ cle, nom, ms }) => {
      const v = ms.filter(m => resultat(m) === "V").length, d = ms.filter(m => resultat(m) === "D").length;
      return `<tr class="lien" tabindex="0" data-adv="${esc(cle)}">
        <td class="txt"><b>${esc(nom)}</b></td><td class="n">${ms.length}</td><td class="n">${v}-${d}-${ms.length - v - d}</td>
        <td class="n">${ms.reduce((s, m) => s + m.buts.nous, 0)}–${ms.reduce((s, m) => s + m.buts.adv, 0)}</td>
        <td class="n opt">${dateCourte(ms[ms.length - 1].date)}</td></tr>`;
    }).join("")}</tbody></table></div>`;
}

function vueAdversaire(cle) {
  const saison = filtres();
  const gr = parAdversaire(saison).find(x => x.cle === cle);
  if (!gr) return `<a class="retour" href="#/adversaires">← Adversaires</a><p class="vide">Aucun match ${etat.equipe} contre cette équipe pour la saison ${etat.saison}.</p>`;
  const { nom, ms } = gr;
  const v = ms.filter(m => resultat(m) === "V").length, d = ms.filter(m => resultat(m) === "D").length;
  const elles = moyennes(ms), tous = moyennes(saison);
  const ag = agregerButs(ms), agN = agregerButs(ms, "buts_marques");
  // Buts par période (matchs où chaque but a sa période) et moment dans la période (tiers de 3:20)
  const avecB = { nous: ms.filter(m => m.buts_par_periode?.nous), adv: ms.filter(m => m.buts_par_periode?.adv) };
  const totB = (cote, k) => { const vals = avecB[cote].map(m => m.buts_par_periode[cote][k]).filter(x => x != null);
    return vals.length ? vals.reduce((s, x) => s + x, 0) : null; };
  const ligneB = (lab, cote) => `<div class="l">${lab}</div>${PERIODES.map(([k]) => `<div>${totB(cote, k) ?? "–"}</div>`).join("")}
    <div class="tot">${avecB[cote].length ? PERIODES.reduce((s, [k]) => s + (totB(cote, k) ?? 0), 0) : "–"}</div>`;
  const TIERS = ["Début", "Milieu", "Fin"];
  const tiers = cleB => { const t = [0, 0, 0];
    ms.forEach(m => (m[cleB] || []).forEach(b => { const s = sec(b.temps); if (s != null) t[Math.min(2, Math.floor((DUREE_P - Math.min(s, DUREE_P)) / (DUREE_P / 3)))]++; }));
    return t; };
  const tA = tiers("buts_accordes"), tN = tiers("buts_marques");
  // À retenir : leurs habitudes, dès qu'il y a assez de buts pour que ce soit parlant
  const retenir = [];
  const top = o => Object.entries(o).sort((a, b) => b[1] - a[1])[0];
  if (ag.n >= 3) {
    const [ty, nt] = top(ag.types) || [];
    if (nt >= 2) retenir.push(`Leur type de but le plus fréquent : <b>${esc(TYPES[ty] || ty)}</b> (${nt} sur ${ag.n}).`);
    const [z, nz] = top(ag.zones) || [];
    if (nz >= 2) retenir.push(`Zone du filet la plus touchée : <b>${z}</b> (${nz} sur ${ag.n}).`);
    const totTiers = tA.reduce((s, x) => s + x, 0), maxT = Math.max(...tA);
    if (totTiers >= 3 && maxT / totTiers >= .5) retenir.push(`Elles marquent surtout en <b>${TIERS[tA.indexOf(maxT)].toLowerCase()} de période</b> (${maxT} sur ${totTiers}).`);
  }
  if (avecB.adv.length) {
    const p = PERIODES.map(([k, l]) => [l, totB("adv", k) ?? 0]).sort((a, b) => b[1] - a[1]);
    if (p[0][1] >= 2 && p[0][1] > p[1][1]) retenir.push(`Leur période la plus productive : <b>${p[0][0]}</b> (${p[0][1]} buts).`);
  }
  if (agN.n >= 2) {
    const [ty, nt] = top(agN.types) || [];
    if (nt >= 2) retenir.push(`Nos buts contre elles viennent surtout de : <b>${esc(TYPES[ty] || ty)}</b> (${nt} sur ${agN.n}).`);
  }
  // Buts marqués mais sans type ni zone : le dire plutôt qu'afficher des panneaux vides
  const manque = [ag.n && !detail(ag) && "leurs buts", agN.n && !detail(agN) && "nos buts"].filter(Boolean);
  const ligneC = (lab, a, b) => `<tr><td class="txt">${lab}</td><td class="n fort">${a}</td><td class="n">${b}</td></tr>`;
  const prochain = aVenir().find(c => cleAdv(c.adversaire) === cle);
  return `<a class="retour" href="#/adversaires">← Adversaires</a>
  ${titreActions(esc(nom))}
  <p class="sous">Dossier adversaire, ${esc(etat.equipe)}, saison ${etat.saison} : ${ms.length} match${ms.length > 1 ? "s" : ""}, fiche ${v}-${d}-${ms.length - v - d}</p>
  ${prochain ? `<p class="prochain-adv">Prochain match contre elles : <b>${dateJour(prochain.date)}${prochain.heure ? `, ${heureFr(prochain.heure)}` : ""}</b>, ${lienArena(prochain.endroit)}</p>` : ""}
  ${retenir.length ? `<section class="panneau faits" style="margin-top:1rem"><h3>À retenir</h3><ul>${retenir.map(t => `<li>${t}</li>`).join("")}</ul></section>` : ""}
  <div class="grille g2" style="margin-top:1rem">
    <section class="panneau">
      <h3>Nos affrontements</h3>
      <div class="defile"><table>
        <thead><tr><th>Date</th><th>Rés.</th><th class="n">Score</th><th class="n">Tirs</th><th class="opt">Gardienne</th></tr></thead>
        <tbody>${ms.map(m => `<tr class="lien${m.tournoi ? " en-t" : ""}" tabindex="0" data-id="${esc(m.id)}">
          <td>${dateCourte(m.date)}${tagT(m)}</td><td><span class="res ${resultat(m)}">${resultat(m)}</span></td>
          <td class="n">${m.buts.nous}–${m.buts.adv}</td><td class="n">${m.tirs.nous == null && m.tirs.adv == null ? "–" : `${m.tirs.nous ?? "?"}–${m.tirs.adv ?? "?"}`}</td>
          <td class="opt">${esc(nomsGardiennes(m))}</td></tr>`).join("")}</tbody>
      </table></div>
      ${legendeT(ms)}
    </section>
    <section class="panneau">
      <h3>Contre elles et toute la saison</h3>
      <div class="defile"><table>
        <thead><tr><th>Moyenne par match</th><th class="n">Contre elles</th><th class="n">Saison</th></tr></thead>
        <tbody>${ligneC("Buts pour", elles.bp, tous.bp)}${ligneC("Buts contre", elles.bc, tous.bc)}
          ${ligneC("Tirs cadrés pour", elles.tp, tous.tp)}${ligneC("Tirs cadrés contre", elles.tc, tous.tc)}
          ${ligneC("% d’arrêts", elles.arr, tous.arr)}${ligneC("Sorties de zone réussies", elles.sz, tous.sz)}</tbody>
      </table></div>
    </section>
  </div>
  <div class="grille g2" style="margin-top:1rem">
    <section class="panneau">
      <h3>Buts par période</h3>
      <div class="periodes">
        <div></div>${PERIODES.map(([, l]) => `<div class="t">${l}</div>`).join("")}<div class="t">Total</div>
        ${ligneB("BLL", "nous")}${ligneB("Contre", "adv")}
      </div>
      ${note("Matchs où la période de chaque but est connue.")}
    </section>
    <section class="panneau">
      <h3>Moment des buts dans la période</h3>
      <div class="periodes tiers">
        <div></div>${TIERS.map(t => `<div class="t">${t}</div>`).join("")}
        <div class="l">BLL</div>${tN.map(x => `<div>${x}</div>`).join("")}
        <div class="l">Contre</div>${tA.map(x => `<div>${x}</div>`).join("")}
      </div>
      ${note("Début : 10:00 à 6:40 au chrono ; milieu : 6:40 à 3:20 ; fin : 3:20 à 0:00. Buts dont le temps est noté.")}
    </section>
  </div>
  ${aSits(ms) ? `<section class="panneau" style="margin-top:1rem"><h3>Buts selon la situation</h3>${situations(ms)}</section>` : ""}
  ${detail(ag) ? `<div class="grille g2" style="margin-top:1rem">
    <section class="panneau">
      <h3>Leurs buts par type de jeu</h3>${barresTypes(ag.types, ag.n)}
    </section>
    <section class="panneau">
      <h3>Où entrent leurs buts</h3>${Object.keys(ag.zones).length ? filet(ag.zones, "chaleur") : `<p class="vide">Aucune zone notée.</p>`}
    </section>
  </div>` : ""}
  ${detail(agN) ? `<div class="grille g2" style="margin-top:1rem">
    <section class="panneau">
      <h3>Nos buts par type de jeu</h3>${barresTypes(agN.types, agN.n, true)}
    </section>
    <section class="panneau">
      <h3>Où entrent nos buts</h3>${Object.keys(agN.zones).length ? filet(agN.zones, "chaleur") : `<p class="vide">Aucune zone notée.</p>`}
    </section>
  </div>` : ""}
  ${aLieux(ms, "buts_marques") || aLieux(ms, "buts_accordes") ? `<div class="grille g2" style="margin-top:1rem">
    <section class="panneau"><h3>D’où partent leurs buts</h3>${carteButs(ms, "buts_accordes", "Aucun de leurs buts n’a de position notée.")}</section>
    <section class="panneau"><h3>D’où partent nos buts</h3>${carteButs(ms, "buts_marques", agN.n ? "Aucun de nos buts n’a de position notée." : "Aucun but marqué contre elles.")}</section>
  </div>` : ""}
  ${manque.length ? `<p class="sous" style="font-size:.85rem;margin-top:1rem">Types de jeu et zones du filet :
    non notés pour ${manque.length > 1 ? "les buts" : manque[0]} de ces matchs.</p>` : ""}`;
}
/* ---------- Résumé d'un tournoi : bilan de la fin de semaine (équipe choisie) */
// Liste des tournois de la saison (choix L1) : en cours, puis à venir, puis terminés ;
// sous les cartes, comparaison des tournois joués avec le reste de la saison
function vueTournois() {
  const ordre = { encours: 0, avenir: 1, fini: 2 };
  const infos = tournoisEquipe().map(t => infoTournoi(t)).sort((a, b) => ordre[a.statut] - ordre[b.statut]
    || (a.statut === "fini" ? b.t.debut.localeCompare(a.t.debut) : a.t.debut.localeCompare(b.t.debut)));
  const titre = `<h1>Tournois ${etat.equipe}</h1><p class="sous">Saison ${etat.saison}</p>`;
  if (!infos.length) return `${titre}<p class="vide">Aucun tournoi ${etat.equipe} pour la saison ${etat.saison}.</p>`;
  const carte = i => {
    const c = i.prochain || i.possible, bp = i.ms.reduce((s, m) => s + m.buts.nous, 0), bc = i.ms.reduce((s, m) => s + m.buts.adv, 0);
    const jour = i.statut === "encours" && !i.final ? ` · jour ${Math.round((new Date(aujourdhui() + "T12:00") - new Date(i.t.debut + "T12:00")) / 864e5) + 1} de ${
      Math.round((new Date(i.t.fin + "T12:00") - new Date(i.t.debut + "T12:00")) / 864e5) + 1}` : "";
    const lignes = [];
    if (i.ms.length) lignes.push(`Bilan <b>${i.vdn}</b>`, `Buts <b>${bp}–${bc}</b>`);
    if (c && !i.final) lignes.push(`${i.prochain ? "Prochain match" : "Prochain match possible"} : <b>${jourRelatif(c.date)}${c.heure ? ` ${heureFr(c.heure)}` : ""}${
      c.adversaire ? ` contre ${esc(c.adversaire)}` : c.ronde ? ` · ${esc(c.ronde)}` : ""}</b>`);
    if (!i.cal.length && !i.ms.length) lignes.push("Horaire pas encore publié");
    return `<a class="panneau carte-t${i.statut === "encours" ? " vedette-t" : ""}${i.statut === "fini" ? " passe" : ""}" href="#/tournoi/${encodeURIComponent(i.t.id)}">
      <span class="nom-t">${TROPHEE}<b>${esc(i.t.nom)}</b>${etiquetteT(i)}</span>
      <span class="sous">${joursTournoi(i.t, [])}${jour}</span>
      ${lignes.length ? `<span class="bilan-t">${lignes.map(l => `<span>${l}</span>`).join("")}</span>` : ""}
      <span class="ved-lien">${i.ms.length || i.statut !== "avenir" ? "Voir le tournoi →" : "Voir l’horaire →"}</span></a>`;
  };
  // Comparaison : un tournoi par ligne (matchs joués), puis les matchs hors tournois de la saison
  const joues = infos.filter(i => i.ms.length).sort((a, b) => a.t.debut.localeCompare(b.t.debut));
  const horsT = filtres().filter(m => !m.tournoi);
  const ligneComp = (nom, ms, res, id) => { const mo = moyennes(ms);
    return `<tr${id ? ` class="lien" tabindex="0" data-tournoi="${esc(id)}"` : ""}><td class="txt">${nom}</td><td class="n">${ms.length}</td>
      <td class="n">${["V", "D", "N"].map(r => ms.filter(m => resultat(m) === r).length).join("-")}</td>
      <td class="n">${mo.bp}</td><td class="n">${mo.bc}</td><td class="n opt">${mo.tp}</td><td class="n opt">${mo.tc}</td><td class="n">${mo.arr}</td>
      <td class="txt opt">${res}</td></tr>`; };
  const comp = joues.length ? `<h2>Tournois de la saison</h2><div class="panneau defile"><table class="comp-t">
    <thead><tr><th>Tournoi</th><th class="n">PJ</th><th class="n">V-D-N</th><th class="n">BP/M</th><th class="n">BC/M</th><th class="n opt">TP/M</th><th class="n opt">TC/M</th><th class="n">% arr.</th><th class="opt">Résultat</th></tr></thead>
    <tbody>${joues.map(i => ligneComp(esc(i.t.nom), i.ms, i.final || (i.statut === "encours" ? "En cours" : "–"), i.t.id)).join("")}</tbody>
    ${horsT.length ? `<tfoot>${ligneComp("Saison (hors tournois)", horsT, "")}</tfoot>` : ""}</table></div>
    ${note("PJ : matchs joués ; BP/M et BC/M : buts pour et contre par match ; TP/M et TC/M : tirs cadrés pour et contre par match ; % arr. : % d’arrêts.", "Abréviations")}` : "";
  return `${titre}<div class="cartes-t">${infos.map(carte).join("")}</div>${comp}`;
}

// Page d'un tournoi (choix B) : prochain match ou résultat final, dernier résultat, parcours, chiffres, horaire jour par jour,
// puis faits, gardiennes, tournoi vs reste de la saison. Saison ignorée (lien direct).
function parcoursT(i) {
  const rondes = ["Demi-finale", "Finale"].filter(r => i.cal.some(c => c.ronde === r) || i.ms.some(m => m.ronde === r));
  if (!rondes.length) return "";
  const elim = i.final && i.final !== "Championnes";
  const prelim = i.ms.filter(m => !m.ronde), prelimR = i.restants.filter(c => !c.ronde);
  const etapes = [{ nom: "Ronde préliminaire", fait: !prelimR.length && prelim.length > 0,
    txt: `${prelimR.length ? `${prelim.length} de ${prelim.length + prelimR.length} publié${prelim.length > 1 ? "s" : ""}` : `${prelim.length} match${prelim.length > 1 ? "s" : ""}`}${prelim.length ? ` · ${["V", "D", "N"].map(r => prelim.filter(m => resultat(m) === r).length).join("-")}` : ""}` }];
  rondes.forEach(r => {
    const m = i.ms.find(x => x.ronde === r), cs = i.restants.filter(c => c.ronde === r), c = cs.find(x => !x.eventuel) || cs[0];
    const jr = c ? jourRelatif(c.date) : "", jc = c && jr === dateJour(c.date) ? new Date(c.date + "T12:00").toLocaleDateString("fr-CA", { weekday: "long" }) : jr;
    const quand = c ? `${jc}${c.heure ? ` ${heureFr(c.heure)}` : ""}` : "";
    if (m) etapes.push({ nom: r, fait: true, txt: `<span class="res ${resultat(m)}">${resultat(m)}</span> ${m.buts.nous}–${m.buts.adv} contre ${esc(m.adversaire)}` });
    else if (elim || i.statut === "fini") etapes.push({ nom: r, non: true, txt: "Non qualifiées" });
    else if (c && !c.eventuel) etapes.push({ nom: r, txt: `Qualifiées · ${quand}` });
    else etapes.push({ nom: r, possible: true, txt: c ? `Si qualifiées · ${quand}` : "Si qualifiées" });
  });
  const ici = elim ? -1 : etapes.findIndex(e => !e.fait && !e.non);
  return `<section class="panneau"><h3>Parcours</h3><ol class="parcours">${etapes.map((e, k) =>
    `<li class="${[k === ici ? "ici" : "", e.fait ? "fait" : "", e.possible ? "possible" : "", e.non ? "non" : ""].join(" ").trim()}"><b>${e.nom}</b><span>${e.txt}</span></li>`).join("")}</ol></section>`;
}
function horaireT(i) {
  const now = new Date();
  const lignes = [...i.cal.map(c => ({ c, m: i.publie(c), date: c.date, h: c.heure })),
    ...i.ms.filter(m => !i.cal.some(c => i.publie(c) === m)).map(m => ({ m, date: m.date, h: m.heure_debut }))]
    .sort((a, b) => (a.date + (a.h || "")).localeCompare(b.date + (b.h || "")));
  if (!lignes.length) return "";
  const jours = [...new Set(lignes.map(l => l.date))];
  const ligne = ({ c, m, h }) => {
    const lieu = c?.endroit ? `<span class="lieu">${lienArena(c.endroit)}</span>` : "";
    const ronde = m?.ronde || c?.ronde;
    if (m) {
      const r = resultat(m);
      // Gardienne avec son % d'arrêts (changement : la part de chacune, « X 80,0 % puis Y 85,0 % »)
      const ps = partsG(m).filter(p => p.nom || p.numero != null);
      const gard = ps.length > 1
        ? ps.map(p => `${esc(nomGardienne(p))}${p.tirs != null ? ` ${pct(p.tirs - p.buts, p.tirs)}` : ""}`).join(" puis ")
        : [ps.length ? esc(nomGardienne(ps[0])) : "", svArret(m) != null ? `${pct(m.tirs.adv - m.buts.adv, m.tirs.adv)} d’arrêts` : ""].filter(Boolean).join(", ");
      const det = [m.tirs.nous != null || m.tirs.adv != null ? `tirs ${m.tirs.nous ?? "?"}–${m.tirs.adv ?? "?"}` : "", gard]
        .filter(Boolean).join(" · ");
      return `<div class="m-t lien" tabindex="0" data-id="${esc(m.id)}"><span class="h">${heureFr(h) || "–"}</span>
        <span class="adv">${ronde ? `<small class="ronde">${esc(ronde)}</small>` : ""}${esc(m.adversaire)}</span>
        <span class="sc">${m.buts.nous}–${m.buts.adv} <span class="res ${r}">${r}</span></span>${lieu}${det ? `<span class="lieu">${det}</span>` : ""}</div>`;
    }
    const etat_ = c === i.prochain ? `<span class="tag-t">Prochain</span>` : c.eventuel ? `<span class="etat-t">${i.final ? "Non qualifiées" : "Si qualifiées"}</span>`
      : debutC(c) <= now ? `<span class="etat-t">Résultat à venir</span>` : "";
    return `<div class="m-t${c.eventuel ? " ev" : ""}${c === i.prochain ? " suivant" : ""}"><span class="h">${heureFr(h) || "–"}</span>
      <span class="adv">${c.adversaire && ronde ? `<small class="ronde">${esc(ronde)}</small>` : ""}${advCal(c)}</span><span class="sc">${etat_}</span>${lieu}</div>`;
  };
  return `<section class="panneau"><h3>Horaire</h3><div class="horaire-t">${jours.map(d => {
    const l = lignes.filter(x => x.date === d);
    return `<h4 class="jour-t">${dateJour(d)}${l.every(x => x.m?.ronde || x.c?.ronde) ? " · éliminatoires" : ""}</h4>${l.map(ligne).join("")}`;
  }).join("")}</div>${note("Horaire du tournoi relu chaque nuit ; résultats ajoutés à mesure que les matchs sont publiés.")}</section>`;
}
function vueTournoi(id) {
  const t0 = tournoi(id);
  const ms0 = etat.matchs.filter(m => m.tournoi?.id === id && m.equipe === etat.equipe);
  const retour = `<a class="retour" href="#/tournois">← Tournois</a>`;
  if (!t0 && !ms0.length) return `${retour}<p class="vide">Ce tournoi n’existe pas ou n’a pas encore été publié.</p>`;
  const t = t0 || { id, nom: ms0[0].tournoi.nom, debut: ms0[0].date, fin: ms0[ms0.length - 1].date };
  const i = infoTournoi(t), ms = i.ms, nom = t.nom;
  // Haut de page : prochain match (ou possible), sinon résultat final ; dernier résultat ; parcours
  const der = ms[ms.length - 1];
  const dernier = der ? `<a class="dernier-t" href="#/match/${encodeURIComponent(der.id)}"><span class="res ${resultat(der)}">${resultat(der)}</span>
    <span>Dernier match : <b>${der.buts.nous}–${der.buts.adv} contre ${esc(der.adversaire)}</b>${der.ronde ? ` · ${esc(der.ronde)}` : ""}</span><span class="vers">Voir →</span></a>` : "";
  const final = i.final || i.statut === "fini" ? `<div class="panneau vedette final-t"><span class="ved-tag">${i.final ? "Résultat final" : "Tournoi terminé"}</span>
    ${i.final ? `<b class="titre-final">${i.podium ? TROPHEE : ""}${esc(i.final)}</b>` : ""}<span class="sous">${ms.length ? `Bilan ${i.vdn} en ${ms.length} match${ms.length > 1 ? "s" : ""}` : "Aucun match publié"}</span></div>` : "";
  const haut = final || (i.prochain ? carteProchain(i.prochain, "Prochain match", true)
    : i.possible ? carteProchain(i.possible, "Prochain match possible", true) : "");
  const parcours = parcoursT(i);
  const entete = `${retour}${titreActions(esc(nom), ms.length ? `BLL ${etat.equipe} au ${nom} : ${i.vdn}` : "")}
    <p class="sous">${esc(etat.equipe)} · ${joursTournoi(t, [])} · ${etiquetteT(i)}</p>
    ${haut || dernier || parcours ? `<div class="grille g2 vedettes haut-t">${haut ? `<div class="pile-t">${haut}${dernier}</div>` : dernier ? `<div class="pile-t">${dernier}</div>` : ""}${parcours}</div>` : ""}`;
  if (!ms.length) return `${entete}${horaireT(i) || `<p class="vide">L’horaire ${etat.equipe} de ce tournoi n’est pas encore publié.</p>`}`;
  const somme = (l, f) => l.reduce((s, m) => s + f(m), 0);
  const v = ms.filter(m => resultat(m) === "V").length, d = ms.filter(m => resultat(m) === "D").length, n = ms.length - v - d;
  const bp = somme(ms, m => m.buts.nous), bc = somme(ms, m => m.buts.adv);
  const tn = ms.filter(m => m.tirs.nous != null), ta = ms.filter(m => m.tirs.adv != null);
  const tirs = (l, c) => (l.length ? somme(l, m => m.tirs[c]) : "–");
  const szR = somme(ms, m => m.sorties_zone.reussies || 0), szT = somme(ms, m => m.sorties_zone.tentatives || 0);
  // Faits du tournoi : rondes éliminatoires, plus large victoire, blanchissages, matchs serrés
  const f = [];
  const contre = m => `${m.buts.nous}–${m.buts.adv} contre ${esc(m.adversaire)}`;
  const motR = { V: "victoire", D: "défaite", N: "nulle" };
  ms.filter(m => m.ronde).forEach(m => f.push(`${esc(m.ronde)} : ${motR[resultat(m)]} ${contre(m)}.`));
  const gagnes = ms.filter(m => resultat(m) === "V").sort((a, b) => (b.buts.nous - b.buts.adv) - (a.buts.nous - a.buts.adv));
  if (gagnes.length && ms.length >= 2 && gagnes[0].buts.nous - gagnes[0].buts.adv >= 2) f.push(`Plus large victoire : ${contre(gagnes[0])}.`);
  const bl = ms.filter(m => m.buts.adv === 0).length;
  if (bl) f.push(`${bl} blanchissage${bl > 1 ? "s" : ""}.`);
  const serres = ms.filter(m => Math.abs(m.buts.nous - m.buts.adv) <= 1).length;
  if (serres >= 2) f.push(`${serres} matchs décidés par un but ou moins.`);
  if (ta.length) f.push(`${ta.length === ms.length ? "" : "Matchs où les tirs sont notés : "}${somme(ta, m => m.tirs.adv - m.buts.adv)} arrêts sur ${somme(ta, m => m.tirs.adv)} tirs (${pct(somme(ta, m => m.tirs.adv - m.buts.adv), somme(ta, m => m.tirs.adv))}).`);
  // Gardiennes : part de chacune (minutes, buts, tirs, décision), comme dans l'onglet Gardiennes
  const gs = {};
  ms.forEach(m => partsG(m).forEach(p => {
    const k = cleGardienne(p), g = gs[k] = gs[k] || { nom: nomGardienne(p), mj: 0, V: 0, D: 0, N: 0, ba: 0, tirs: 0, arr: 0, min: 0 };
    g.mj++; if (p.decision) g[p.decision]++; g.ba += p.buts; g.min += p.minutes || 0;
    if (p.tirs != null) { g.tirs += p.tirs; g.arr += p.tirs - p.buts; }
  }));
  // Comparaison avec le reste de la saison (mêmes équipe et saison, hors de ce tournoi)
  const reste = etat.matchs.filter(m => m.equipe === etat.equipe && m.saison === ms[0].saison && m.tournoi?.id !== id);
  const elles = moyennes(ms), autres = reste.length ? moyennes(reste) : null;
  const ligneC = (lab, a, b) => `<tr><td class="txt">${lab}</td><td class="n fort">${a}</td><td class="n">${b}</td></tr>`;
  return `${entete}
  <section class="panneau" style="margin-top:1rem">
    <div class="chiffres" style="margin-top:0">
      <div class="chiffre"><b>${v}-${d}-${n}</b><span>fiche V-D-N</span></div>
      <div class="chiffre"><b>${bp}–${bc}</b><span>buts pour et contre</span></div>
      <div class="chiffre"><b>${tirs(tn, "nous")}–${tirs(ta, "adv")}</b><span>tirs cadrés pour et contre</span></div>
      <div class="chiffre"><b>${pct(somme(ta, m => m.tirs.adv - m.buts.adv), somme(ta, m => m.tirs.adv))}</b><span>% d’arrêts</span></div>
      <div class="chiffre accent"><b>${pct(szR, szT)}</b><span>sorties de zone réussies</span></div>
    </div>
  </section>
  <div style="margin-top:1rem">${horaireT(i)}</div>
  ${f.length ? `<section class="panneau faits" style="margin-top:1rem"><h3>Faits saillants</h3><ul>${f.map(x => `<li>${x}</li>`).join("")}</ul></section>` : ""}
  <div class="grille g2" style="margin-top:1rem">
    <section class="panneau">
      <h3>Gardiennes</h3>
      <div class="defile"><table>
        <thead><tr><th>Gardienne</th><th class="n">PJ</th><th class="n">V-D-N</th><th class="n">BA</th><th class="n">% arr.</th><th class="n">MOY</th></tr></thead>
        <tbody>${Object.values(gs).map(g => `<tr><td class="txt">${esc(g.nom)}</td><td class="n">${g.mj}</td><td class="n">${g.V}-${g.D}-${g.N}</td>
          <td class="n">${g.ba}</td><td class="n">${pct(g.arr, g.tirs)}</td><td class="n">${moy40(g.ba, g.min)}</td></tr>`).join("")}</tbody>
      </table></div>
      ${note("PJ : parties jouées ; V-D-N : décisions ; BA : buts accordés ; MOY : buts accordés par 40 minutes de jeu.", "Abréviations")}
    </section>
    ${autres ? `<section class="panneau">
      <h3>Au tournoi et le reste de la saison</h3>
      <div class="defile"><table>
        <thead><tr><th>Moyenne par match</th><th class="n">Tournoi</th><th class="n">Reste de la saison</th></tr></thead>
        <tbody>${ligneC("Buts pour", elles.bp, autres.bp)}${ligneC("Buts contre", elles.bc, autres.bc)}
          ${ligneC("Tirs cadrés pour", elles.tp, autres.tp)}${ligneC("Tirs cadrés contre", elles.tc, autres.tc)}
          ${ligneC("% d’arrêts", elles.arr, autres.arr)}${ligneC("Sorties de zone réussies", elles.sz, autres.sz)}</tbody>
      </table></div>
      ${note(`Reste de la saison : ${reste.length} match${reste.length > 1 ? "s" : ""} ${esc(etat.equipe)} hors de ce tournoi.`)}
    </section>` : ""}
  </div>`;
}

// Au moins un but avec type ou zone
const detail = ag => Object.keys(ag.types).length + Object.keys(ag.zones).length > 0;

/* ---------- Navigation */
function afficher() {
  const [, vue = "matchs", id] = location.hash.split("/");
  document.querySelectorAll(".onglets a").forEach(a => {
    if (a.dataset.vue === ({ match: "matchs", tournoi: "tournois", adversaire: "adversaires" }[vue] || vue)) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
  el.innerHTML = vue === "match" ? vueMatch(decodeURIComponent(id || ""))
    : vue === "gardiennes" ? vueGardiennes()
    : vue === "equipe" ? vueEquipe()
    : vue === "adversaires" ? vueAdversaires()
    : vue === "adversaire" ? vueAdversaire(decodeURIComponent(id || ""))
    : vue === "tournoi" ? vueTournoi(decodeURIComponent(id || ""))
    : vue === "tournois" ? vueTournois()
    : vueMatchs();
  el.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

function majFiltres() {
  document.querySelectorAll(".bascule button").forEach(b => b.setAttribute("aria-pressed", b.dataset.equipe === etat.equipe));
  try { localStorage.setItem("bll-filtres", JSON.stringify({ saison: etat.saison, equipe: etat.equipe })); } catch (e) { /* stockage indisponible */ }
}

async function versionCode() {
  // Date du dernier commit qui touche le code : data/version.json, écrit par GitHub Actions.
  // En local (pas de version.json) : en-tête Last-Modified de app.js.
  try {
    let d = null;
    const v = await fetch("data/version.json", { cache: "no-cache" });
    if (v.ok) d = new Date((await v.json()).code);
    if (!d || isNaN(d)) {
      const r = await fetch("js/app.js", { method: "HEAD", cache: "no-cache" });
      d = new Date(r.headers.get("Last-Modified"));
    }
    if (!isNaN(d)) $("#version").innerHTML = `Mise à jour du code :${datePied(d)}`;
  } catch (e) { /* date indisponible : on n'affiche rien */ }
}

async function demarrer() {
  try {
    const r = await fetch("data/matchs.json", { cache: "no-cache" });
    if (!r.ok) throw new Error(r.status);
    const data = await r.json();
    etat.matchs = data.matchs || [];
    // genere_le : « AAAA-MM-JJTHH:MM » (ancien format sans heure : date seulement)
    $("#maj").innerHTML = `Mise à jour des données :${data.genere_le.includes("T") ? datePied(new Date(data.genere_le)) : datePied(new Date(data.genere_le + "T12:00"), false)}`;
    versionCode();
  } catch (e) {
    el.innerHTML = `<p class="vide">Les statistiques ne sont pas disponibles pour le moment. Réessayer plus tard.</p>`;
    // En local : lancer tools/extract.py, puis ouvrir le site par un serveur (Live Server ou python -m http.server)
    return;
  }
  // Calendrier LERQ (facultatif : sans lui, pas de prochain match)
  try {
    const c = await fetch("data/calendrier.json", { cache: "no-cache" });
    if (c.ok) { const cal = await c.json(); etat.calendrier = cal.matchs || []; etat.tournois = cal.tournois || []; }
  } catch (e) { /* rien */ }
  const saisons = [...new Set([...etat.matchs.map(m => m.saison), ...etat.calendrier.map(c => saisonDe(c.date))])].sort().reverse();
  let pref = {};
  try { pref = JSON.parse(localStorage.getItem("bll-filtres") || "{}"); } catch (e) { /* rien */ }
  etat.saison = saisons.includes(pref.saison) ? pref.saison : saisons[0];
  if (pref.equipe) etat.equipe = pref.equipe;
  const sel = $("#f-saison");
  sel.innerHTML = saisons.map(s => `<option${s === etat.saison ? " selected" : ""}>${s}</option>`).join("") || "<option>–</option>";
  sel.addEventListener("change", () => { etat.saison = sel.value; majFiltres(); afficher(); });
  document.querySelectorAll(".bascule button").forEach(b => b.addEventListener("click", () => {
    etat.equipe = b.dataset.equipe; majFiltres();
    if (location.hash.startsWith("#/match/")) location.hash = "#/matchs";
    else if (location.hash.startsWith("#/adversaire/")) location.hash = "#/adversaires";
    else afficher();
  }));
  // Graphiques de progression : valeurs du match survolé (souris) ou touché (téléphone)
  el.addEventListener("mouseover", e => { const r = e.target.closest(".progression .survol"); if (r) infoProgression(r); });
  el.addEventListener("click", e => {
    if (e.target.closest("a.lieu-lien")) return;   // aréna → Google Maps : ni la ligne ni la carte autour
    const sv = e.target.closest(".progression .survol"); if (sv) infoProgression(sv);
    const ent = e.target.closest("table.triable thead th"); if (ent) trierTableau(ent);
    const gr = e.target.closest("[data-graphe]"); if (gr) choisirGraphe(gr);
    const tv = e.target.closest("[data-vers]"); if (tv) allerVers(tv.dataset.vers);
    const po = e.target.closest("[data-portee]");
    if (po) { etat.portee = po.dataset.portee; const y = window.scrollY; afficher(); window.scrollTo(0, y); }
    const og = e.target.closest("[data-gsel]"); if (og) choisirGardienne(og.dataset.gsel);
    const vg = e.target.closest("[data-vers-g]"); if (vg) etat.gardienne = vg.dataset.versG;   // ouvre sa fiche dans Gardiennes
    const tc = e.target.closest("[data-tout-cal]"); if (tc) toutCalendrier(tc);
    if (e.target.closest('[data-act="imprimer"]')) window.print();
    const pa = e.target.closest('[data-act="partager"]'); if (pa) partager(pa);
    const tr = e.target.closest("tr[data-id], .m-t[data-id]"); if (tr) location.hash = "#/match/" + encodeURIComponent(tr.dataset.id);
    const adv = e.target.closest("tr[data-adv], .prochain[data-adv]"); if (adv) location.hash = "#/adversaire/" + encodeURIComponent(adv.dataset.adv);
    const tou = e.target.closest("tr[data-tournoi]"); if (tou) location.hash = "#/tournoi/" + encodeURIComponent(tou.dataset.tournoi);
    const g = e.target.closest("tr[data-g]");
    if (g) choisirGardienne(g.dataset.g, true);
    // Fiche de match : toucher un but (déroulement, Sommaire, patinoire) allume ce but partout
    // et la zone du filet où il est entré ; on fait défiler jusqu'au filet (sinon jusqu'à la ligne du Sommaire)
    const but = e.target.closest("[data-but]");
    if (but) {
      const id = but.dataset.but;
      el.querySelectorAll(".eclaire").forEach(x => x.classList.remove("eclaire"));
      el.querySelectorAll(`[data-but="${id}"], [data-buts~="${id}"]`).forEach(x => x.classList.add("eclaire"));
      const zone = el.querySelector(`[data-buts~="${id}"]`);
      if (!but.closest("tr")) (zone?.closest("svg") || el.querySelector(`tr[data-but="${id}"]`))?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  });
  // Graphiques de progression dessinés à la largeur de l'écran : redessiner si la largeur change (rotation du téléphone)
  let largeur = el.clientWidth, minuterie;
  window.addEventListener("resize", () => {
    clearTimeout(minuterie);
    minuterie = setTimeout(() => {
      if (el.clientWidth === largeur || !location.hash.startsWith("#/equipe")) return;
      largeur = el.clientWidth;
      const y = window.scrollY; el.innerHTML = vueEquipe(); window.scrollTo(0, y);
    }, 200);
  });
  el.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.closest("tr[data-id], .m-t[data-id], tr[data-g], tr[data-adv], .prochain[data-adv], tr[data-tournoi], table.triable thead th")) e.target.click(); });
  window.addEventListener("hashchange", afficher);
  majFiltres();
  afficher();
}

// Bouton clair / sombre du bandeau. Le choix est gardé dans le navigateur ; sans choix, on suit l'appareil
// (le petit script du <head> d'index.html applique le thème avant l'affichage).
function themeBouton() {
  const b = $("#theme"), sombre = () => document.documentElement.classList.contains("sombre");
  const maj = () => { b.setAttribute("aria-label", sombre() ? "Mode clair" : "Mode sombre"); b.title = b.getAttribute("aria-label"); };
  b.addEventListener("click", () => {
    document.documentElement.classList.toggle("sombre", !sombre());
    try { localStorage.setItem("bll-theme", sombre() ? "sombre" : "clair"); } catch (e) { /* rien */ }
    maj();
  });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", e => {
    let choix = null; try { choix = localStorage.getItem("bll-theme"); } catch (er) { /* rien */ }
    if (!choix) { document.documentElement.classList.toggle("sombre", e.matches); maj(); }
  });
  maj();
  // Impression toujours en clair (encre sur papier blanc), puis retour au thème choisi
  let avant = false;
  addEventListener("beforeprint", () => { avant = sombre(); document.documentElement.classList.remove("sombre"); });
  addEventListener("afterprint", () => document.documentElement.classList.toggle("sombre", avant));
}

themeBouton();
demarrer();
// Application installée : le service worker de la saisie (même portée, un seul par site) rend le site installable.
// Il ne touche pas aux fichiers du site (toujours lus sur le réseau). Enregistré après le chargement : rien de ralenti.
if ("serviceWorker" in navigator) addEventListener("load", () => navigator.serviceWorker.register("sw-saisie.js").catch(() => { /* sans conséquence */ }));
