// Verse tree.json et les photos dans Netlify Blobs via la fonction genealogie.
//
//   GENEALOGIE_UPLOAD_TOKEN=… node scripts/genealogie/upload.mjs <dossier> [https://alexiaalexandre.com]
//
// <dossier> contient tree.json et media/. Les photos déjà versées sont renvoyées (idempotent).

import fs from "node:fs";
import path from "node:path";

const [dir, site = "https://alexiaalexandre.com"] = process.argv.slice(2);
const token = process.env.GENEALOGIE_UPLOAD_TOKEN;
if (!dir || !token) {
  console.error("usage : GENEALOGIE_UPLOAD_TOKEN=… upload.mjs <dossier> [site]");
  process.exit(1);
}

const put = async (key, file) => {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const r = await fetch(`${site}/api/genealogie/upload/${key}`, {
      method: "PUT",
      headers: { authorization: `Bearer ${token}` },
      body: fs.readFileSync(file),
    });
    if (r.ok) return;
    if (attempt === 3) throw new Error(`${key} : HTTP ${r.status} ${await r.text()}`);
  }
};

const mediaDir = path.join(dir, "media");
const files = fs.existsSync(mediaDir) ? fs.readdirSync(mediaDir).filter((f) => !f.startsWith(".")) : [];
let done = 0;
const queue = [...files];
await Promise.all(
  Array.from({ length: 4 }, async () => {
    while (queue.length) {
      const f = queue.shift();
      await put(`media/${f}`, path.join(mediaDir, f));
      if (++done % 25 === 0) console.log(`photos : ${done}/${files.length}`);
    }
  }),
);
await put("tree.json", path.join(dir, "tree.json"));
console.log(`versé : tree.json + ${files.length} photos`);
