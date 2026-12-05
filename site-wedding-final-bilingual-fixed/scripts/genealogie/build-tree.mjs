// Construit tree.json à partir des fiches Geneanet récupérées (HTML brut de chaque fiche).
//
//   node scripts/genealogie/build-tree.mjs <dossier des lots .json> <dossier de sortie>
//
// Les lots sont des objets { "<index>": { i, title, perso, header, scripts } | null }.
// Sortie : <sortie>/tree.json et <sortie>/media-manifest.json (photos à télécharger).
// Rien de ce qui est produit ne doit être versé dans le dépôt (public).

import fs from "node:fs";
import path from "node:path";
import { JSDOM } from "jsdom";

const [inDir, outDir] = process.argv.slice(2);
if (!inDir || !outDir) {
  console.error("usage : build-tree.mjs <lots> <sortie>");
  process.exit(1);
}

const raw = {};
for (const f of fs.readdirSync(inDir).filter((f) => f.endsWith(".json")).sort()) {
  Object.assign(raw, JSON.parse(fs.readFileSync(path.join(inDir, f), "utf8")));
}

const clean = (s) =>
  (s || "")
    .replace(/ /g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
const oneLine = (s) => clean(s).replace(/\n/g, " ").replace(/\s+([,.])/g, "$1").trim();

const yearOf = (s) => {
  const m = String(s || "").match(/\b(\d{3,4})\b/);
  return m ? Number(m[1]) : undefined;
};

const keyFromHref = (href) => {
  if (!href) return null;
  const q = href.split("?")[1];
  if (!q) return null;
  const sp = new URLSearchParams(q.replace(/&amp;/g, "&"));
  const n = sp.get("n");
  const p = sp.get("p");
  if (!n || !p || sp.get("m")) return null;
  return `${n}|${p}|${sp.get("oc") || "0"}`;
};

const elementsJson = (script) => {
  const marker = "keys.elements, ";
  const at = script.indexOf(marker);
  if (at < 0) return null;
  const text = script.slice(at + marker.length);
  // Le JSON est suivi de « ); » : on cherche la fin par équilibrage des accolades.
  let depth = 0;
  let inStr = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inStr) {
      if (c === "\\") i++;
      else if (c === '"') inStr = false;
    } else if (c === '"') inStr = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return JSON.parse(text.slice(0, i + 1));
  }
  return null;
};

// Libellés d'événements reconnus dans l'en-tête quand la fiche n'a pas de chronologie.
const HEAD_EVENTS = [
  [/^(Née|Né)(?=\s|,|$)/, "Naissance"],
  [/^(Baptisée|Baptisé|Ondoyée|Ondoyé)(?=\s|,|$)/, "Baptême"],
  [/^(Décédée|Décédé|Morte|Mort)(?=\s|,|$)/, "Décès"],
  [/^(Inhumée|Inhumé)(?=\s|,|$)/, "Inhumation"],
  [/^(Incinérée|Incinéré|Crématisée|Crématisé)(?=\s|,|$)/, "Crémation"],
];

const parseHeadEvent = (line) => {
  for (const [re, type] of HEAD_EVENTS) {
    if (!re.test(line)) continue;
    // Espace en tête : « Inhumé - Lieu » (sans date) se découpe comme « Né le … - Lieu ».
    const rest = " " + line.replace(re, "").trim();
    const [left, ...placeParts] = rest.split(" - ");
    let date = left.replace(/,?\s*à l'âge d.*$/s, "").replace(/\s*\([^)]*\)\s*$/, "").trim();
    date = date.replace(/^le\s+/, "").trim();
    let place = placeParts.join(" - ").replace(/,?\s*à l'âge d.*$/s, "").trim().replace(/,$/, "");
    return { type, date: date || undefined, year: yearOf(date), place: place || undefined };
  }
  return null;
};

const sectionsOf = (perso) => {
  // Chaque <h2> ouvre une section qui court jusqu'au <h2> suivant, dans l'ordre du document.
  const out = [];
  const all = [...perso.querySelectorAll("*")];
  const h2s = [...perso.querySelectorAll("h2")];
  for (const h2 of h2s) {
    const title = oneLine(h2.textContent);
    const nodes = [];
    let el = h2.nextElementSibling;
    while (el && el.tagName !== "H2" && !el.querySelector("h2")) {
      nodes.push(el);
      el = el.nextElementSibling;
    }
    out.push({ title, h2, nodes });
  }
  void all;
  return out;
};

const persons = {};
const keyToId = {};
const media = [];
const unknownSections = new Map();

for (const [idx, page] of Object.entries(raw)) {
  if (!page) continue;
  const id = Number(idx);
  const dom = new JSDOM(page.perso);
  const doc = dom.window.document;
  const perso = doc.querySelector("#perso");

  const els = page.scripts.map(elementsJson).find((o) => o && o.gntGeneweb);
  const gw = els?.gntGeneweb || {};
  const info = gw.person || {};
  const key = `${info.n}|${info.p}|${info.oc ?? 0}`;
  keyToId[key] = id;

  const titleEl = doc.querySelector("#person-title h1");
  const sexImg = titleEl?.querySelector("img")?.getAttribute("alt") || "";
  const sex = info.sex === "male" || sexImg === "Homme" ? "M" : info.sex === "female" || sexImg === "Femme" ? "F" : "?";

  // En-tête : la première liste après le nom.
  const headUl = doc.querySelector("#person-title")?.parentElement?.querySelector("ul");
  const facts = headUl ? [...headUl.querySelectorAll(":scope > li")].map((li) => oneLine(li.textContent)) : [];

  let sosa;
  const sosaEm = doc.querySelector("em.sosa");
  if (sosaEm) {
    const m = oneLine(sosaEm.textContent).match(/([\d\s]+)$/);
    if (m) sosa = Number(m[1].replace(/\s/g, ""));
  }
  const occupations = [];
  const headEvents = [];
  for (const f of facts) {
    const s = f.match(/^Sosa\s*:\s*([\d\s]+)/);
    if (s) {
      sosa = Number(s[1].replace(/\s/g, ""));
      continue;
    }
    if (/^Âge\s*:/.test(f)) continue;
    const ev = parseHeadEvent(f);
    if (ev) headEvents.push(ev);
    else if (!/^(Mariée|Marié|Fiancée|Fiancé|Divorcée|Divorcé)(?=\s|,|$)/.test(f)) occupations.push(f);
  }

  const p = {
    id,
    first: info.firstname ?? oneLine(titleEl?.querySelectorAll("a")[0]?.textContent),
    last: info.lastname ?? oneLine(titleEl?.querySelectorAll("a")[1]?.textContent),
    sex,
    sosa,
    facts,
    events: [],
    occupations,
    parents: [],
    unions: [],
    siblings: [],
    notes: [],
    sources: [],
    extra: [],
    media: [],
    _parentKeys: [],
    _siblingKeys: [],
  };

  const pendingNotes = [];
  for (const sec of sectionsOf(perso)) {
    const t = sec.title.toLowerCase();
    const html = sec.nodes;
    const links = html.flatMap((n) => [...n.querySelectorAll("a")]);
    if (t === "parents") {
      p._parentKeys = links.map((a) => keyFromHref(a.getAttribute("href"))).filter(Boolean);
    } else if (t.startsWith("union")) {
      for (const ul of html.filter((n) => n.matches("ul"))) {
        for (const li of ul.querySelectorAll(":scope > li")) {
          const kids = li.querySelector("ul");
          const kidKeys = kids
            ? [...kids.querySelectorAll("a")].map((a) => keyFromHref(a.getAttribute("href"))).filter(Boolean)
            : [];
          const own = [...li.querySelectorAll("a")].filter((a) => !kids || !kids.contains(a));
          const spouseA = own.filter((a) => keyFromHref(a.getAttribute("href"))).pop();
          const clone = li.cloneNode(true);
          clone.querySelector("ul")?.remove();
          p.unions.push({
            _spouseKey: spouseA ? keyFromHref(spouseA.getAttribute("href")) : null,
            spouse: null,
            spouseName: spouseA ? oneLine(spouseA.textContent) : undefined,
            text: oneLine(clone.textContent).replace(/\s*dont$/, ""),
            _childKeys: kidKeys,
            children: [],
          });
        }
      }
    } else if (t.startsWith("frères et sœurs") || t.startsWith("demi-frères") || t.startsWith("frères")) {
      p._siblingKeys.push(...links.map((a) => keyFromHref(a.getAttribute("href"))).filter(Boolean));
      if (!t.startsWith("frères et sœurs")) p.extra.push({ title: sec.title, text: clean(html.map((n) => n.textContent).join("\n")) });
    } else if (t.startsWith("événements")) {
      for (const tr of html.flatMap((n) => [...n.querySelectorAll("tr")])) {
        const date = oneLine(tr.querySelector(".ddate")?.textContent).replace(/\s*:$/, "");
        const nnom = tr.querySelector(".nnom");
        if (!nnom) continue;
        const type = oneLine(nnom.querySelector("b")?.textContent);
        const rest = oneLine(nnom.textContent).slice(type.length).trim();
        const w = rest.match(/^\(([^)]*)\)/);
        const place = rest.replace(/^\([^)]*\)\s*/, "").replace(/^-\s*/, "").trim();
        const note = [...tr.querySelectorAll(".nnotes")].map((n) => clean(n.textContent)).filter(Boolean).join("\n");
        p.events.push({
          type,
          date: date || undefined,
          year: yearOf(date),
          place: place || undefined,
          note: note || undefined,
          with: w ? w[1].replace(/^avec\s+/, "") : undefined,
        });
      }
    } else if (t.startsWith("notes") || t.startsWith("note")) {
      // Les notes sont découpées par des <h3> : « Notes individuelles », « Baptême », « Notes concernant
      // l'union » puis « Union avec X »… Chaque bloc est rangé au plus près : événement, union ou notes.
      let unionCtx = t.includes("union");
      let label = "";
      for (const n of html) {
        if (n.matches("h3")) {
          const h = oneLine(n.textContent);
          if (/^notes concernant/i.test(h)) {
            unionCtx = true;
            label = "";
          } else label = /^notes individuelles$/i.test(h) ? "" : h;
          continue;
        }
        const txt = clean(n.innerHTML.replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n\n").replace(/<[^>]+>/g, " "))
          .replace(/&nbsp;/g, " ")
          .replace(/&amp;/g, "&")
          .replace(/&lt;/g, "<")
          .replace(/&gt;/g, ">")
          .replace(/&#39;|&apos;/g, "'")
          .replace(/&quot;/g, '"');
        if (txt) pendingNotes.push({ union: unionCtx, label, text: txt });
      }
    } else if (t.startsWith("sources") || t.startsWith("source")) {
      const txt = clean(html.map((n) => n.textContent).join("\n"));
      if (txt) p.sources.push(...txt.split("\n").filter(Boolean));
    } else if (t.startsWith("photos et documents") || t.startsWith("arbre généalogique")) {
      // Photos : prises dans le JSON de la page. Arbre : recalculé à partir des liens.
    } else {
      const txt = clean(html.map((n) => n.textContent).join("\n"));
      if (txt) {
        p.extra.push({ title: sec.title, text: txt });
        unknownSections.set(sec.title, (unknownSections.get(sec.title) || 0) + 1);
      }
    }
  }

  // Notes et sources sans titre <h2> (GeneWeb les pose parfois sous un simple commentaire).
  const bodyHtml = perso.innerHTML;
  for (const [marker, field] of [["<!-- notes -->", "notes"], ["<!-- sources -->", "sources"]]) {
    const at = bodyHtml.indexOf(marker);
    if (at < 0 || p[field].length) continue;
    const frag = bodyHtml.slice(at + marker.length).split(/<!--|<h2|<div id="block-media"/)[0];
    const txt = clean(new JSDOM(`<div>${frag}</div>`).window.document.body.textContent);
    if (txt) p[field].push(...(field === "sources" ? txt.split("\n").filter(Boolean) : [txt]));
  }

  if (!p.events.length) p.events = headEvents;
  else {
    // Les notes d'en-tête (âge au décès…) restent dans facts ; on complète les événements manquants.
    for (const ev of headEvents) if (!p.events.some((e) => e.type === ev.type)) p.events.push(ev);
  }

  // Mariages connus seulement par la phrase d'union : on en fait un événement daté.
  for (const u of p.unions) {
    const m = u.text.match(/^(Mariée?|Fiancée?)\s+(.*?)\s*avec\s/);
    if (!m || !m[2]) continue;
    const type = /^Fianc/.test(m[1]) ? "Fiançailles" : "Mariage";
    if (p.events.some((e) => e.type === type && (!e.with || !u.spouseName || e.with === u.spouseName))) continue;
    const parts = m[2].replace(/,\s*$/, "").split(",").map((x) => x.trim());
    const hasDate = /^(le|en|vers|avant|après|entre|peut-être|\d)/.test(parts[0]);
    const date = hasDate ? parts.shift().replace(/^le\s+/, "").replace(/\s*\([^)]*\)$/, "") : undefined;
    const place = parts.join(", ") || undefined;
    if (!date && !place) continue;
    p.events.push({ type, date, year: yearOf(date), place, with: u.spouseName });
  }
  p.events.sort((a, b) => (a.year ?? 99999) - (b.year ?? 99999));

  for (const n of pendingNotes) {
    const lc = n.label.toLowerCase();
    if (n.union) {
      const name = n.label.replace(/^Union avec\s+/i, "").toLowerCase();
      const u = p.unions.find((x) => x.spouseName && x.spouseName.toLowerCase() === name) ?? (p.unions.length === 1 ? p.unions[0] : null);
      if (u) {
        u.note = u.note ? `${u.note}\n${n.text}` : n.text;
        continue;
      }
    } else if (lc) {
      const ev = p.events.find((e) => e.type.toLowerCase() === lc);
      if (ev) {
        ev.note = ev.note ? (ev.note.includes(n.text) ? ev.note : `${ev.note}\n${n.text}`) : n.text;
        continue;
      }
    }
    p.notes.push(n.label ? `${n.label} — ${n.text}` : n.text);
  }

  for (const m of gw.media || []) {
    const src = m.doc_images?.original || m.doc_image;
    if (!src) continue;
    // Toutes les images sont réenregistrées en JPEG ≤ 1600 px (voir prepare-media.sh).
    const ext = /\.pdf$/i.test(src.split("?")[0]) ? "pdf" : "jpg";
    const file = `${m.doc_part_id || m.id}.${ext}`;
    p.media.push({
      id: String(m.id),
      file,
      // Les noms de fichiers techniques (tempImageXXXX, IMG_1234) ne sont pas des titres.
      title: m.doc_title && !/^(tempImage|IMG[_-]?\d|DSC|image\d*$|\d+$)/i.test(m.doc_title) ? m.doc_title : undefined,
      date: m.doc_date_translated || m.doc_date || undefined,
      type: m.doc_type || undefined,
    });
    if (m.is_default && !p.portrait) p.portrait = file;
    media.push({ file, url: src.startsWith("//") ? `https:${src}` : src, thumb: m.doc_images?.thumbnail || m.doc_image });
  }

  const birth = p.events.find((e) => /naissance/i.test(e.type)) || p.events.find((e) => /baptême/i.test(e.type));
  const death = p.events.find((e) => /décès/i.test(e.type)) || p.events.find((e) => /inhumation/i.test(e.type));
  p.birthYear = birth?.year;
  p.deathYear = death?.year;

  persons[id] = p;
}

const resolve = (k) => (k != null && k in keyToId ? keyToId[k] : null);
let unresolved = 0;
for (const p of Object.values(persons)) {
  p.parents = p._parentKeys.map(resolve).filter((x) => x != null);
  unresolved += p._parentKeys.length - p.parents.length;
  p.siblings = [...new Set(p._siblingKeys.map(resolve).filter((x) => x != null && x !== p.id))];
  for (const u of p.unions) {
    u.spouse = resolve(u._spouseKey);
    u.children = u._childKeys.map(resolve).filter((x) => x != null);
    unresolved += u._childKeys.length - u.children.length;
    delete u._spouseKey;
    delete u._childKeys;
  }
  delete p._parentKeys;
  delete p._siblingKeys;
}

const root = Object.values(persons).find((p) => p.sosa === 1);
const byName = (first, last) =>
  Object.values(persons).find(
    (p) => p.first.toLowerCase().startsWith(first) && p.last.toLowerCase() === last,
  )?.id;
const featured = [byName("alexandre", "renoux"), byName("alexia", "")].filter((x) => x != null);

fs.mkdirSync(outDir, { recursive: true });
const tree = { generatedAt: new Date().toISOString(), rootId: root?.id ?? 0, featured, persons };
fs.writeFileSync(path.join(outDir, "tree.json"), JSON.stringify(tree));
const uniq = [...new Map(media.map((m) => [m.file, m])).values()];
fs.writeFileSync(path.join(outDir, "media-manifest.json"), JSON.stringify(uniq, null, 1));

console.log(
  JSON.stringify(
    {
      personnes: Object.keys(persons).length,
      racine: root ? `${root.first} ${root.last}` : null,
      featured,
      medias: uniq.length,
      liensNonResolus: unresolved,
      sectionsInconnues: Object.fromEntries(unknownSections),
    },
    null,
    1,
  ),
);
