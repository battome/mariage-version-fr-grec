// Arbre généalogique privé : /genealogie
//
// Le dépôt GitHub est public : aucune donnée de l'arbre n'y est versée. L'arbre
// (tree.json) et les photos vivent dans le magasin Netlify Blobs « genealogie »,
// et ne sortent que derrière le mot de passe.
//
// Variables d'environnement (Netlify > Site configuration > Environment variables) :
//   GENEALOGIE_PASSWORD      mot de passe des visiteurs
//   GENEALOGIE_SECRET        clé de signature des cookies de session (longue chaîne aléatoire)
//   GENEALOGIE_UPLOAD_TOKEN  jeton pour verser l'arbre et les photos (scripts/genealogie-upload.mjs)
//
// Routes :
//   POST /api/genealogie/login   {password}  -> pose le cookie de session
//   POST /api/genealogie/logout
//   GET  /api/genealogie/session             -> 200 si connecté, 401 sinon
//   GET  /api/genealogie/tree                -> l'arbre (JSON)
//   GET  /api/genealogie/verifier            -> les propositions à vérifier (JSON), 404 s'il n'y en a pas
//   GET  /api/genealogie/media/<fichier>     -> une photo
//   GET  /api/genealogie/valides             -> les propositions validées à la main {clé: date}
//   POST /api/genealogie/valides {keys, valid} -> valide ou annule
//   PUT  /api/genealogie/upload/<clé>        -> versement (Authorization: Bearer <jeton>)

import { getStore } from "@netlify/blobs";
import { createHmac, timingSafeEqual } from "node:crypto";

const COOKIE = "genealogie_session";
const SESSION_DAYS = 30;
const STORE = "genealogie";

const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", ...headers },
  });

const safeEqual = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};

const sign = (payload) =>
  createHmac("sha256", process.env.GENEALOGIE_SECRET).update(payload).digest("base64url");

const makeToken = () => {
  const exp = Date.now() + SESSION_DAYS * 24 * 3600 * 1000;
  return `${exp}.${sign(String(exp))}`;
};

const isValidToken = (token) => {
  if (!token) return false;
  const [exp, sig] = token.split(".");
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  return safeEqual(sig, sign(exp));
};

const readCookie = (req, name) => {
  const raw = req.headers.get("cookie") || "";
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
};

const cookieHeader = (value, maxAge) =>
  `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;

const isAuthed = (req) => isValidToken(readCookie(req, COOKIE));

// Ralentit les essais de mot de passe : une seconde par tentative ratée.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const MIME = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp", pdf: "application/pdf" };

export default async (req) => {
  if (!process.env.GENEALOGIE_PASSWORD || !process.env.GENEALOGIE_SECRET) {
    return json({ error: "Généalogie non configurée" }, 500);
  }

  const url = new URL(req.url);
  const route = url.pathname.replace(/^\/api\/genealogie\/?/, "");
  const store = getStore(STORE);

  if (route === "login" && req.method === "POST") {
    let password = "";
    try {
      password = (await req.json()).password || "";
    } catch {
      /* corps illisible : mot de passe vide */
    }
    if (!safeEqual(password, process.env.GENEALOGIE_PASSWORD)) {
      await sleep(1000);
      return json({ ok: false }, 401);
    }
    return json({ ok: true }, 200, { "set-cookie": cookieHeader(makeToken(), SESSION_DAYS * 24 * 3600) });
  }

  if (route === "logout" && req.method === "POST") {
    return json({ ok: true }, 200, { "set-cookie": cookieHeader("", 0) });
  }

  if (route.startsWith("upload/") && req.method === "PUT") {
    const token = process.env.GENEALOGIE_UPLOAD_TOKEN;
    const auth = req.headers.get("authorization") || "";
    if (!token || !safeEqual(auth, `Bearer ${token}`)) return json({ error: "interdit" }, 403);
    const key = route.slice("upload/".length);
    if (!/^(tree\.json|verifier\.json|media\/[A-Za-z0-9_.-]+)$/.test(key)) return json({ error: "clé invalide" }, 400);
    await store.set(key, await req.arrayBuffer());
    return json({ ok: true, key });
  }

  if (!isAuthed(req)) return json({ error: "non connecté" }, 401);

  if (route === "session") return json({ ok: true });

  if (route === "geocode" && req.method === "GET") {
    const query = new URL(req.url).searchParams.get("q")?.trim();
    if (!query || query.length > 200) return json({ error: "lieu invalide" }, 400);
    try {
      const upstream = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&addressdetails=0&q=${encodeURIComponent(query)}`,
        { headers: { accept: "application/json", "accept-language": "fr", "user-agent": "mariage-version-fr-grec/1.0" } },
      );
      return new Response(await upstream.text(), {
        status: upstream.status,
        headers: { "content-type": "application/json", "cache-control": "private, max-age=86400" },
      });
    } catch (e) {
      return json({ error: String(e?.message || e) }, 502);
    }
  }

  // Les validations vivent à part : un nouveau versement de l'arbre ne les efface pas.
  if (route === "valides") {
    const current = (await store.get("valides.json", { type: "json", consistency: "strong" })) || {};
    if (req.method === "GET") return json(current);
    if (req.method !== "POST") return json({ error: "méthode refusée" }, 405);
    const body = await req.json().catch(() => null);
    const keys = body?.keys;
    if (!Array.isArray(keys) || keys.length > 500 || !keys.every((k) => typeof k === "string" && k.length <= 600)) {
      return json({ error: "demande invalide" }, 400);
    }
    for (const k of keys) {
      if (body.valid) current[k] = current[k] || new Date().toISOString();
      else delete current[k];
    }
    await store.setJSON("valides.json", current);
    return json(current);
  }

  if (route === "tree") {
    const tree = await store.get("tree.json", { type: "text" });
    if (!tree) return json({ error: "arbre absent" }, 404);
    return new Response(tree, {
      headers: { "content-type": "application/json", "cache-control": "private, no-store" },
    });
  }

  if (route === "verifier") {
    const data = await store.get("verifier.json", { type: "text" });
    if (!data) return json({ error: "aucune proposition" }, 404);
    return new Response(data, {
      headers: { "content-type": "application/json", "cache-control": "private, no-store" },
    });
  }

  if (route.startsWith("media/")) {
    const name = route.slice("media/".length);
    if (!/^[A-Za-z0-9_.-]+$/.test(name)) return json({ error: "nom invalide" }, 400);
    const data = await store.get(`media/${name}`, { type: "arrayBuffer" });
    if (!data) return new Response("introuvable", { status: 404 });
    const ext = name.split(".").pop().toLowerCase();
    return new Response(data, {
      headers: {
        "content-type": MIME[ext] || "application/octet-stream",
        "cache-control": "private, max-age=86400",
      },
    });
  }

  return json({ error: "route inconnue" }, 404);
};

export const config = {
  path: "/api/genealogie/*",
};
