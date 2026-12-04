import { useState } from "react";
import { Lock } from "lucide-react";
import { login } from "../api";

export default function Login({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(false);
    const ok = await login(password).catch(() => false);
    setBusy(false);
    if (ok) onDone();
    else setError(true);
  };

  return (
    <main className="relative grid min-h-full place-items-center overflow-hidden px-6">
      <svg className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.12]" aria-hidden>
        <defs>
          <pattern id="branches" width="160" height="160" patternUnits="userSpaceOnUse">
            <path d="M80 160V100M80 100C80 80 50 70 40 40M80 100C80 80 110 70 120 40M40 40C35 25 20 20 10 0M40 40C45 25 55 15 60 0M120 40C115 25 105 15 100 0M120 40C125 25 140 20 150 0" fill="none" stroke="#d6b878" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#branches)" />
      </svg>

      <form onSubmit={submit} className="relative w-full max-w-sm text-center">
        <p className="g-accent text-sm uppercase tracking-[0.35em] text-[var(--g-gold)]">Renoux · famille</p>
        <h1 className="g-display mt-3 text-4xl leading-tight sm:text-5xl">Notre arbre généalogique</h1>
        <p className="g-accent mx-auto mt-4 max-w-xs text-lg text-[var(--g-cream-dim)]">
          Un espace réservé à la famille. Entrez le mot de passe qui vous a été transmis.
        </p>

        <div className="relative mt-8">
          <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--g-gold)]" />
          <input
            type="password"
            autoFocus
            autoComplete="current-password"
            className="g-input !py-3"
            placeholder="Mot de passe"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={error}
          />
        </div>
        {error && <p className="mt-3 text-sm text-[var(--g-terracotta)]">Ce n'est pas le bon mot de passe.</p>}
        <button type="submit" disabled={busy || !password} className="g-btn mt-5 w-full justify-center !py-3 !text-base" aria-pressed="true">
          {busy ? "Ouverture…" : "Entrer"}
        </button>
      </form>
    </main>
  );
}
