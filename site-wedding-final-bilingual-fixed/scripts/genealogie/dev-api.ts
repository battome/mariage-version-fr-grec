// Fausse API /api/genealogie pour le serveur de développement Vite.
// Active seulement si GENEALOGIE_LOCAL_DIR pointe vers un dossier contenant tree.json et media/ (et, s'il existe, verifier.json).
// Mot de passe local : GENEALOGIE_PASSWORD (par défaut « dev »).
import fs from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";

export default function genealogieDevApi(): Plugin | false {
  const dir = process.env.GENEALOGIE_LOCAL_DIR;
  if (!dir) return false;
  const password = process.env.GENEALOGIE_PASSWORD || "dev";
  return {
    name: "genealogie-dev-api",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith("/api/genealogie/")) return next();
        const route = req.url.replace("/api/genealogie/", "").split("?")[0];
        const authed = /genealogie_session=ok/.test(req.headers.cookie || "");
        const send = (status: number, body: unknown, headers: Record<string, string> = {}) => {
          res.writeHead(status, { "content-type": "application/json", ...headers });
          res.end(JSON.stringify(body));
        };
        if (route === "login") {
          let body = "";
          for await (const c of req) body += c;
          const ok = JSON.parse(body || "{}").password === password;
          return ok ? send(200, { ok }, { "set-cookie": "genealogie_session=ok; Path=/" }) : send(401, { ok });
        }
        if (route === "logout") return send(200, { ok: true }, { "set-cookie": "genealogie_session=; Path=/; Max-Age=0" });
        if (!authed) return send(401, { error: "non connecté" });
        if (route === "session") return send(200, { ok: true });
        if (route === "geocode") {
          const query = new URL(req.url, "http://localhost").searchParams.get("q")?.trim();
          if (!query || query.length > 200) return send(400, { error: "lieu invalide" });
          try {
            const upstream = await fetch(
              `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&addressdetails=0&q=${encodeURIComponent(query)}`,
              { headers: { accept: "application/json", "accept-language": "fr", "user-agent": "mariage-version-fr-grec/1.0" } },
            );
            return send(upstream.status, await upstream.json());
          } catch (e) {
            return send(502, { error: String((e as Error).message || e) });
          }
        }
        if (route === "valides") {
          const f = path.join(dir, "valides.json");
          const current: Record<string, string> = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : {};
          if (req.method === "POST") {
            let body = "";
            for await (const c of req) body += c;
            const { keys, valid } = JSON.parse(body);
            for (const k of keys) {
              if (valid) current[k] = current[k] || new Date().toISOString();
              else delete current[k];
            }
            fs.writeFileSync(f, JSON.stringify(current));
          }
          return send(200, current);
        }
        if (route === "tree") {
          res.writeHead(200, { "content-type": "application/json" });
          return res.end(fs.readFileSync(path.join(dir, "tree.json")));
        }
        if (route === "verifier") {
          const f = path.join(dir, "verifier.json");
          if (!fs.existsSync(f)) return send(404, {});
          res.writeHead(200, { "content-type": "application/json" });
          return res.end(fs.readFileSync(f));
        }
        if (route.startsWith("media/")) {
          const f = path.join(dir, "media", path.basename(decodeURIComponent(route.slice(6))));
          if (!fs.existsSync(f)) return send(404, {});
          res.writeHead(200, { "content-type": f.endsWith(".pdf") ? "application/pdf" : "image/jpeg" });
          return res.end(fs.readFileSync(f));
        }
        send(404, {});
      });
    },
  };
}
