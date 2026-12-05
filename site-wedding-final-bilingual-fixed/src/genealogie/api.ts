import type { GTree, GVerifier } from "./types";

export async function hasSession() {
  const r = await fetch("/api/genealogie/session", { credentials: "same-origin" });
  return r.ok;
}

export async function login(password: string) {
  const r = await fetch("/api/genealogie/login", {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ password }),
  });
  return r.ok;
}

export async function logout() {
  await fetch("/api/genealogie/logout", { method: "POST", credentials: "same-origin" });
}

/** Les propositions à vérifier ; null tant qu'aucune n'a été versée. */
export async function loadVerifier(): Promise<GVerifier | null> {
  const r = await fetch("/api/genealogie/verifier", { credentials: "same-origin" });
  return r.ok ? r.json() : null;
}

export async function loadTree(): Promise<GTree> {
  const r = await fetch("/api/genealogie/tree", { credentials: "same-origin" });
  if (!r.ok) throw new Error(`arbre indisponible (${r.status})`);
  return r.json();
}
