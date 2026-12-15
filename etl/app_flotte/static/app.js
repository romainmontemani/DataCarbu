/* Page du gestionnaire de flotte : lit les routes /api/... du serveur Flask et redessine sans recharger.
   - réglages (carburant, département, période) -> historique, prévisions, classement, direct
   - flux en direct interrogé chaque minute (le serveur, lui, n'appelle l'API officielle que toutes les 10 min) */
{
const INK = "#141414", GREY = "#5A534B", LINE = "#D9D2C7", TINT = "#EFE9DF", PAPER = "#FAF7F2";
const NB = " ";
const $ = id => document.getElementById(id);
const fmt = (v, d = 0) => v.toLocaleString("fr-FR", {minimumFractionDigits: d, maximumFractionDigits: d});
const eur = (v, d = 3) => v == null ? "–" : fmt(v, d) + NB + "€";
const cts = v => (v > 0 ? "+" : v < 0 ? "−" : "") + fmt(Math.abs(v), 1) + NB + "c€";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
const ico = (id, label) => `<span class="etat"><svg class="icon" aria-hidden="true"><use href="#i-${id}"/></svg>${label}</span>`;
const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const jour = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d || 1); };
const heure = iso => { const d = new Date(iso); return d.getHours() + NB + "h" + NB + String(d.getMinutes()).padStart(2, "0"); };
const MOIS_L = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const dateCourte = iso => { const d = typeof iso === "string" && iso.length === 10 ? jour(iso) : new Date(iso); return (d.getDate() === 1 ? "1er" : d.getDate()) + NB + MOIS_L[d.getMonth()]; };

const etat = {carburant: "Gazole", dep: "", periode: "365"};
/* réglages lus dans l'adresse (?carburant=SP98&dep=29&periode=90) : un lien partagé rouvre la même vue */
{
  const q = new URLSearchParams(location.search);
  const ok = (id, v) => [...$(id).querySelectorAll("button")].some(b => b.dataset.v === v);
  if (ok("carburants", q.get("carburant"))) etat.carburant = q.get("carburant");
  if (ok("periodes", q.get("periode"))) etat.periode = q.get("periode");
  if ([...$("dep").options].some(o => o.value && o.value === q.get("dep"))) etat.dep = q.get("dep");
  for (const [id, cle] of [["carburants", "carburant"], ["periodes", "periode"]])
    $(id).querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.v === etat[cle]));
  $("dep").value = etat.dep;
}
function majAdresse() {
  const q = new URLSearchParams(Object.entries(etat).filter(([, v]) => v));
  history.replaceState(null, "", "?" + q);
}
let direct = null, histo = null, prevFR = {};
const nomDep = code => { const o = [...$("dep").options].find(o => o.value === code); return o ? o.textContent : code; };

async function api(chemin, params = {}) {
  const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v));
  const r = await fetch(chemin + (q.size ? "?" + q : ""), {cache: "no-store"});
  if (!r.ok) throw new Error(chemin + " : " + r.status);
  return r.json();
}

/* ---------------- graphique en lignes, axe du temps ---------------- */
class Lignes {
  constructor(svg, tip, opts) {
    this.svg = svg; this.tip = tip; this.o = opts; this.series = []; this.x = [];
    new ResizeObserver(() => this.draw()).observe(svg);
  }
  set(x, series, extra = {}) { this.x = x.map(jour); this.series = series; Object.assign(this.o, extra); this.draw(); }
  draw() {
    const {svg, tip, o} = this, W = svg.clientWidth, H = +svg.getAttribute("height"), fs = W < 600 ? 16 : 14;
    if (!this.x.length || W < 100) return;
    const m = {l: 48, r: o.droite + (fs - 14) * 6, t: 16, b: 32}, w = W - m.l - m.r, h = H - m.t - m.b;
    const pts = this.series.flatMap(s => s.v).filter(v => v != null);
    if (o.point) pts.push(o.point.v);
    let lo = o.min ?? Math.min(...pts), hi = Math.max(...pts);
    const pad = (hi - lo) * 0.08 || 0.05; if (o.min == null) lo -= pad; hi += pad;
    const t0 = +this.x[0], t1 = +(o.point ? Math.max(+o.point.t, +this.x.at(-1)) : this.x.at(-1));
    const X = t => m.l + (t1 === t0 ? 0 : (+t - t0) / (t1 - t0) * w), Y = v => m.t + (1 - (v - lo) / (hi - lo)) * h;
    let g = "";
    if (o.zone) {
      const a = Math.max(+jour(o.zone[0]), t0), b = Math.min(+jour(o.zone[1]) + 86400e3 * 30, t1);
      if (b > a) g += `<rect x="${X(a)}" y="${m.t}" width="${X(b) - X(a)}" height="${h}" fill="${TINT}"/>`;
    }
    const pas = o.pas || niceStep(hi - lo);
    for (let t = Math.ceil(lo / pas) * pas; t <= hi + 1e-9; t += pas)
      g += `<line x1="${m.l}" x2="${m.l + w}" y1="${Y(t)}" y2="${Y(t)}" stroke="${LINE}"/>` +
           `<text x="${m.l - 8}" y="${Y(t) + 5}" text-anchor="end" font-size="${fs}" fill="${GREY}">${fmt(t, pas < 0.1 ? 2 : 1)}</text>`;
    const ticks = timeTicks(this.x[0], new Date(t1), Math.max(2, Math.floor(w / 95)));
    g += ticks.map((d, k) => `<text x="${X(d)}" y="${H - 8}" text-anchor="middle" font-size="${fs}" fill="${GREY}">${MOIS[d.getMonth()]}${k === 0 || d.getMonth() === 0 ? " " + d.getFullYear() : ""}</text>`).join("");
    this.series.forEach(s => {
      let d = "", pen = false;
      s.v.forEach((v, i) => { if (v == null) { pen = false; return; } d += (pen ? "L" : "M") + X(this.x[i]).toFixed(1) + "," + Y(v).toFixed(1); pen = true; });
      g += `<path d="${d}" fill="none" stroke="${s.c}" stroke-width="${s.w}" stroke-linejoin="round" stroke-linecap="round"/>`;
    });
    const fins = this.series.map(s => { const i = s.v.findLastIndex(v => v != null); return {s, y: Y(s.v[i])}; }).sort((a, b) => a.y - b.y);
    for (let i = 1; i < fins.length; i++) fins[i].y = Math.max(fins[i].y, fins[i - 1].y + fs + 4);
    if (o.point) {
      const px = X(o.point.t), py = Y(o.point.v);
      g += `<circle cx="${px}" cy="${py}" r="6" fill="${INK}" stroke="${PAPER}" stroke-width="2"/>`;
      fins.push({s: {n: "Maintenant", w: 3}, y: Math.max(py, (fins.at(-1)?.y ?? -99) + fs + 4)});
    }
    fins.forEach(({s, y}) => g += `<text x="${m.l + w + 10}" y="${y + 5}" font-size="${fs}" fill="${INK}" font-weight="${s.w > 2.5 ? 700 : 400}">${esc(s.n)}</text>`);
    g += `<line class="x" y1="${m.t}" y2="${m.t + h}" stroke="${INK}" stroke-width="2" opacity="0"/>`;
    svg.innerHTML = g;
    const cross = svg.querySelector("line.x");
    const hide = () => { tip.style.opacity = 0; cross.setAttribute("opacity", 0); };
    svg.onpointermove = e => {
      const r = svg.getBoundingClientRect(), t = t0 + (e.clientX - r.left - m.l) / w * (t1 - t0);
      let i = 0, best = Infinity;
      this.x.forEach((d, k) => { const e2 = Math.abs(+d - t); if (e2 < best) { best = e2; i = k; } });
      if (e.clientX - r.left < m.l - 4 || e.clientX - r.left > m.l + w + 4) return hide();
      const xi = X(this.x[i]);
      cross.setAttribute("x1", xi); cross.setAttribute("x2", xi); cross.setAttribute("opacity", .5);
      tip.innerHTML = `<b>${o.date(this.x[i])}</b><br>` + this.series.filter(s => s.v[i] != null)
        .map(s => `${esc(s.n)} : ${eur(s.v[i])}`).join("<br>");
      tip.style.opacity = 1;
      const left = xi + 14 + tip.offsetWidth > W ? xi - 14 - tip.offsetWidth : xi + 14;
      tip.style.left = Math.max(0, left) + "px"; tip.style.top = m.t + "px";
    };
    svg.onpointerleave = hide;
  }
}
function niceStep(r) { for (const s of [0.02, 0.05, 0.1, 0.2, 0.5, 1]) if (r / s <= 6) return s; return 1; }
function timeTicks(a, b, n) {
  const mois = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth();
  const pas = [1, 2, 3, 6, 12].find(p => mois / p <= n) || 12, out = [];
  for (let d = new Date(a.getFullYear(), a.getMonth() + 1, 1); d <= b; d = new Date(d.getFullYear(), d.getMonth() + 1, 1))
    if (d.getMonth() % pas === 0) out.push(d);
  return out;
}

const c1 = new Lignes($("s1"), $("t1"), {droite: 110});
const c2 = new Lignes($("s2"), $("t2"), {droite: 100, min: 0, pas: 0.5, date: d => MOIS[d.getMonth()] + " " + d.getFullYear()});

/* ---------------- calculateur ---------------- */
const ECART = {autoroute: 0.1251, secteur: 0.0751, jour: 0.0020};
function calc() {
  const v = k => Math.max(0, parseFloat($(k).value) || 0);
  const prix = direct?.national?.[etat.carburant]?.prix ?? 2.0;
  const litres = v("veh") * v("km") * v("conso") / 100;
  const pa = Math.min(v("auto"), 100) / 100, r = Math.min(v("resp"), 100) / 100;
  const items = [
    ["Aller à la station la moins chère du secteur", litres * (1 - pa) * ECART.secteur * r],
    ["Ne plus faire le plein sur autoroute", litres * pa * ECART.autoroute * r],
    ["Choisir le jour de la semaine", litres * ECART.jour * r],
  ];
  const total = items.reduce((s, x) => s + x[1], 0), max = Math.max(...items.map(x => x[1]), 1);
  $("total").textContent = fmt(total >= 1000 ? Math.round(total / 100) * 100 : Math.round(total)) + NB + "€";
  const budget = litres * prix;
  $("pct").textContent = `par an, soit ${fmt(budget ? total / budget * 100 : 0, 1)}${NB}% d'un budget d'environ ` +
    `${fmt(Math.round(budget / 1000) * 1000)}${NB}€ (${fmt(Math.round(litres))} litres à ${eur(prix)})`;
  $("bars").innerHTML = items.map(([n, e]) =>
    `<div><div class="lab"><span>${n}</span><strong>${fmt(Math.round(e))}${NB}€</strong></div>` +
    `<div class="track"><div class="fill${e < total * 0.05 ? " faible" : ""}" style="width:${e / max * 100}%"></div></div></div>`).join("");
  $("calc-note").textContent = "Le calcul se met à jour à chaque saisie. Écarts mesurés sur le gazole de mi-septembre à mi-décembre 2026" +
    (etat.carburant === "Gazole" ? "" : `, appliqués ici au ${etat.carburant}`) +
    ` ; budget calculé au prix moyen national ${direct ? "en direct" : "récent"} du ${etat.carburant}. Ce sont des ordres de grandeur, pas une garantie.`;
}
["veh", "km", "conso", "auto", "resp"].forEach(id => $(id).addEventListener("input", calc));

/* ---------------- historique ---------------- */
async function chargerHistorique() {
  $("c1").classList.add("charge");
  histo = await api("/api/historique", {carburant: etat.carburant, dep: etat.dep, periode: etat.periode});
  $("c1").classList.remove("charge");
  dessinerHistorique();
}
function dessinerHistorique() {
  if (!histo) return;
  const c = etat.carburant, series = [];
  if (etat.dep) {
    series.push({n: "France", v: histo.national, c: GREY, w: 2});
    series.push({n: nomDep(etat.dep).replace(/ \(.+\)$/, ""), v: histo.departement, c: INK, w: 3.5});
  } else series.push({n: c, v: histo.national, c: INK, w: 3.5});
  const vivant = etat.dep ? direct?.departement?.prix : direct?.national?.[c]?.prix;
  const point = vivant != null && direct ? {t: new Date(direct.derniere_maj), v: vivant} : null;
  c1.set(histo.dates, series, {zone: histo.crise, point,
    date: d => (histo.pas === "semaine" ? "Semaine du " : "") + d.getDate() + NB + MOIS[d.getMonth()] + " " + d.getFullYear()});
  const ref = etat.dep ? histo.departement : histo.national, qui = etat.dep ? "dans ce département" : "en France";
  const v = ref.filter(x => x != null), debut = v[0], fin = v.at(-1);
  $("hist-t").textContent = `Prix du ${c}${etat.dep ? " : " + nomDep(etat.dep) : " en France"}`;
  $("hist-l").textContent = `Sur la période affichée, le prix moyen ${qui} est passé de ${eur(debut)} à ${eur(fin)} ` +
    `(${cts((fin - debut) * 100)}), avec un plus haut à ${eur(Math.max(...v))}.` +
    (histo.crise ? " La zone teintée correspond à la crise du gazole (mars à octobre 2026)." : "");
  $("leg1").innerHTML = series.map(s => `<span><i class="${s.c === INK ? "k" : ""}"></i>${esc(s.n)}</span>`).join("") +
    (point ? `<span><i class="pt"></i>Maintenant (direct, ${heure(direct.derniere_maj)})</span>` : "") +
    (histo.crise ? `<span><i class="z"></i>Crise du gazole</span>` : "");
  $("cap1").textContent = `Prix moyen à la pompe, €/litre, ${histo.pas === "semaine" ? "moyenne par semaine" : "par jour"}. ` +
    "Survolez ou touchez la courbe pour lire les valeurs.";
}

/* ---------------- direct ---------------- */
async function chargerDirect() {
  try {
    direct = await api("/api/direct", {carburant: etat.carburant, dep: etat.dep});
  } catch (e) { direct = null; }
  const st = $("statut");
  if (!direct || !direct.disponible) {
    st.innerHTML = ico("warn", "Flux en direct indisponible : nouvel essai dans 1 minute");
    ["d-nat", "d-dep", "d-rupt", "fig-direct"].forEach(id => $(id).textContent = "–");
    calc(); return;
  }
  st.innerHTML = direct.erreur
    ? ico("warn", `Flux en direct injoignable : prix de ${heure(direct.derniere_maj)} conservés`)
    : ico("live", `<span>Direct · prix à jour à <strong>${heure(direct.derniere_maj)}</strong> · vérifié à ${heure(new Date().toISOString())}</span>`);
  const c = etat.carburant, n = direct.national[c];
  $("d-nat-t").textContent = `Moyenne nationale ${c}`;
  $("d-nat").textContent = eur(n?.prix);
  $("d-nat-n").textContent = n ? `${fmt(n.stations)} stations, prix de moins de 14 jours` : "";
  $("fig-direct").textContent = eur(n?.prix);
  $("fig-direct-t").textContent = `${c}, moyenne nationale en direct (${dateCourte(direct.derniere_maj)}, ${heure(direct.derniere_maj)})`;
  const p = prevFR[c];
  if (n && p) {
    const ecart = (n.prix - p.prix_dernier) * 100, seuil = p.erreur_cts / 2;
    $("d-nat-var").innerHTML = (Math.abs(ecart) < seuil ? ico("flat", "Stable") : ecart > 0 ? ico("up", "En hausse") : ico("down", "En baisse")) +
      `<span class="sec">${cts(ecart)} depuis le ${dateCourte(p.date_donnees)} (${eur(p.prix_dernier)})</span>`;
  } else $("d-nat-var").innerHTML = "";
  const d = direct.departement;
  if (d) {
    $("d-dep-t").textContent = nomDep(d.code);
    $("d-dep").textContent = eur(d.prix);
    $("d-dep-n").textContent = d.stations ? `${fmt(d.stations)} stations · ${cts((d.prix - n.prix) * 100)} par rapport à la moyenne nationale` : `Aucun prix récent de ${c} dans ce département.`;
    $("d-stations").innerHTML = d.moins_cheres.length ? d.moins_cheres.map(s =>
      `<li><span>${esc(s.adresse)}, ${esc(s.cp)} ${esc(s.ville)}</span><span class="px">${eur(s.prix)}</span>` +
      `<span class="sec">${s.autoroute ? "Sur autoroute · " : ""}prix du ${dateCourte(s.maj)} à ${heure(s.maj)}</span></li>`).join("")
      : `<li class="vide">Aucune station avec un prix récent de ${esc(c)}.</li>`;
  } else {
    $("d-dep-t").textContent = "Votre département"; $("d-dep").textContent = "–";
    $("d-dep-n").textContent = "Choisissez un département dans les réglages.";
    $("d-stations").innerHTML = `<li class="vide">Choisissez un département pour voir ses stations les moins chères.</li>`;
  }
  const r = direct.ruptures[c] ?? 0;
  $("d-rupt").textContent = fmt(r);
  $("d-rupt-t").textContent = `stations en rupture temporaire de ${c} en France`;
  calc(); dessinerHistorique();
}

/* ---------------- prévisions ---------------- */
async function chargerPrevisions() {
  const r = await api("/api/previsions", {dep: etat.dep});
  if (!etat.dep) prevFR = Object.fromEntries(r.lignes.map(l => [l.carburant, l]));
  const l0 = r.lignes[0];
  $("prev-t").textContent = "La semaine prochaine" + (etat.dep ? " : " + nomDep(etat.dep) : " en France");
  $("prev-l").textContent = l0 ? `Prévision du prix moyen pour le ${dateCourte(l0.date_cible)}, à partir des prix du ${dateCourte(l0.date_donnees)}. ` +
    "Le modèle se trompe en moyenne de 13 % de moins qu'une prévision « prix inchangé », mais il ne voit pas venir les retournements brusques." : "Aucune prévision enregistrée.";
  $("prev").innerHTML = r.lignes.map(l => {
    const v = (l.prix_prevu - l.prix_dernier) * 100;
    const t = Math.abs(v) < l.erreur_cts ? ico("flat", "Stable") : v > 0 ? ico("up", "Hausse") : ico("down", "Baisse");
    return `<tr class="${l.carburant === etat.carburant ? "actif" : ""}"><td>${esc(l.carburant)}${l.reference ? " *" : ""}</td><td>${t}</td>` +
      `<td>${eur(l.prix_prevu)}</td><td>${cts(v)}</td><td>${eur(l.prix_dernier)}</td><td>±${NB}${fmt(l.erreur_cts, 1)}${NB}c€</td></tr>`;
  }).join("");
  const g = r.lignes.find(l => l.carburant === etat.carburant);
  if (g) {
    const v = (g.prix_prevu - g.prix_dernier) * 100, stable = Math.abs(v) < g.erreur_cts;
    $("cons-prev").textContent = `Cette semaine : ${stable ? "stable" : v > 0 ? "hausse attendue" : "baisse attendue"}`;
    $("cons-prev-t").textContent = `Pour remplir une cuve ou grouper des pleins. Prévision au ${dateCourte(g.date_cible)} pour le ${g.carburant} : ${cts(v)}` +
      (stable ? ", moins que l'erreur habituelle du modèle. Pas de raison d'attendre ni de se précipiter."
              : v > 0 ? ". Faire les gros pleins sans attendre." : ". Retarder les gros pleins de quelques jours.");
  }
}

/* ---------------- classement des départements ---------------- */
async function chargerDepartements() {
  const r = await api("/api/departements", {carburant: etat.carburant});
  const L = r.departements, n = 5;
  if (!L.length) { $("deps").innerHTML = ""; return; }
  let lignes = [...L.slice(0, n), null, ...L.slice(-n)];
  const i = L.findIndex(d => d.code === etat.dep);
  if (i >= n && i < L.length - n) lignes.splice(n + 1, 0, L[i], null);
  const emax = Math.max(...L.map(d => Math.abs(d.ecart)));
  $("dep-l").textContent = `${etat.carburant}, moyenne des ${r.jours} derniers jours de l'historique : écart à la moyenne nationale ` +
    `(${eur(r.national)}), puis prix moyen du département. ${fmt((L.at(-1).prix - L[0].prix) * 100, 0)} centimes séparent le moins cher du plus cher. En orange : les départements recommandés.`;
  $("deps").innerHTML = lignes.map(d => {
    if (!d) return `<div class="sep" role="presentation"></div>`;
    const w = Math.abs(d.ecart) / emax * 50, pos = d.ecart > 0 ? "left:50%" : "right:50%";
    const txt = cts(d.ecart * 100) + " par rapport à la moyenne";
    return `<div class="dep ${d.ecart > 0 ? "cher" : "reco"}${d.code === etat.dep ? " choisi" : ""}"><span>${esc(d.nom)} (${esc(d.code)})</span>` +
      `<div class="track" title="${txt}" aria-label="${txt}"><div class="fill" style="${pos};width:${w}%"></div></div><span>${eur(d.prix)}</span></div>`;
  }).join("");
}

/* ---------------- diagnostic (chargé une fois) ---------------- */
async function chargerDiagnostic() {
  const r = await api("/api/diagnostic");
  if (r.brut) {
    c2.set(r.mois, [{n: "Brut", v: r.brut, c: GREY, w: 2.5}, {n: "Gazole HT", v: r.gazole_ht, c: INK, w: 3.5}], {zone: r.crise});
    const moy = (a, f) => { const x = r.mois.map((m, i) => f(m) ? a[i] : null).filter(v => v != null); return x.reduce((s, v) => s + v, 0) / x.length; };
    const ref = m => m.startsWith("2025"), cr = m => m >= "2026-03" && m <= "2026-10";
    $("brut-t").innerHTML = `De mars à octobre 2026, par rapport à 2025 : <strong>${cts((moy(r.brut, cr) - moy(r.brut, ref)) * 100)}/L</strong> pour le brut, ` +
      `<strong>${cts((moy(r.gazole_ht, cr) - moy(r.gazole_ht, ref)) * 100)}/L</strong> pour le gazole hors TVA. L'écart s'est creusé après le baril, au niveau du raffinage et de l'approvisionnement.`;
  } else $("bloc-brut").innerHTML = `<h3>Le gazole a monté bien plus que le pétrole brut</h3><p class="cap">${ico("warn", "Cours du pétrole indisponible pour le moment.")}</p>`;
  const R = r.ruptures, max = Math.max(...R.n);
  const crise = m => m >= "2026-03" && m <= "2026-11";
  const moy25 = R.n.filter((_, i) => R.mois[i].startsWith("2025")), mc = R.n.filter((_, i) => crise(R.mois[i]));
  const a = moy25.reduce((s, v) => s + v, 0) / moy25.length, b = mc.reduce((s, v) => s + v, 0) / mc.length;
  $("rupt-t").textContent = `Ruptures temporaires déclarées par les stations, par mois : environ ${fmt(Math.round(a / 100) * 100)} en 2025, ` +
    `environ ${fmt(Math.round(b / 1000) * 1000)} de mars à novembre 2026, soit ${fmt(b / a, 0)} fois plus.`;
  $("cols").innerHTML = R.n.map((n, i) => { const d = jour(R.mois[i]);
    return `<div class="${crise(R.mois[i]) ? "crise" : ""}" style="height:${n / max * 100}%" title="${MOIS[d.getMonth()]} ${d.getFullYear()} : ${fmt(n)} ruptures"></div>`; }).join("");
  const lab = i => { const d = jour(R.mois[i]); return `${MOIS[d.getMonth()]} ${d.getFullYear()}`; };
  $("cols-axe").innerHTML = `<span>${lab(0)}</span><span>${lab(R.mois.length - 1)}</span>`;
}

/* ---------------- copier les consignes ---------------- */
$("copier").addEventListener("click", async () => {
  const texte = "Consignes carburant pour les conducteurs :\n" + [...$("rules").children].map((li, i) =>
    `${i + 1}. ${li.querySelector("h3").textContent} (${li.querySelector(".gain").textContent}). ${li.querySelector("p").textContent}`).join("\n");
  try {
    await navigator.clipboard.writeText(texte);
    $("copier").setAttribute("aria-pressed", "true");
    $("etat").innerHTML = ico("check", "Copié : à coller dans un e-mail ou une messagerie");
    setTimeout(() => $("copier").setAttribute("aria-pressed", "false"), 2500);
  } catch (e) {
    $("etat").innerHTML = ico("warn", "Copie refusée par le navigateur : sélectionnez le texte des consignes à la main");
  }
});

/* ---------------- réglages ---------------- */
function segment(id, cle) {
  $(id).addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b || b.dataset.v === etat[cle]) return;
    $(id).querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b));
    etat[cle] = b.dataset.v; toutRecharger(cle);
  });
}
segment("carburants", "carburant"); segment("periodes", "periode");
$("dep").addEventListener("change", e => { etat.dep = e.target.value; toutRecharger("dep"); });

async function toutRecharger(cause) {
  if (cause !== "init") majAdresse();
  const t = [chargerHistorique()];
  if (cause !== "periode") t.push(chargerPrevisions(), chargerDirect());
  if (cause !== "periode") t.push(chargerDepartements());
  const r = await Promise.allSettled(t);
  r.filter(x => x.status === "rejected").forEach(x => console.error(x.reason));
}

/* ---------------- démarrage + actualisation ---------------- */
(async () => {
  calc();
  chargerDiagnostic().catch(console.error);
  await Promise.allSettled([api("/api/previsions").then(r => prevFR = Object.fromEntries(r.lignes.map(l => [l.carburant, l])))]);
  await toutRecharger("init");
  let minuteur = setInterval(chargerDirect, 60e3);
  document.addEventListener("visibilitychange", () => {        // pas d'appels quand l'onglet est caché
    clearInterval(minuteur);
    if (!document.hidden) { chargerDirect(); minuteur = setInterval(chargerDirect, 60e3); }
  });
})();
}
