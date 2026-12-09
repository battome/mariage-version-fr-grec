import { useEffect, useMemo, useState } from "react";
import { ClipboardCheck, GitFork, LayoutList, LogOut, MapPinned, Network, Search, SunMedium } from "lucide-react";
import { hasSession, loadTree, loadValides, loadVerifier, logout, saveValides, type Valides } from "./api";
import { applyValidated, dependents, listItems, remaining, ValidationContext, withKeys } from "./validation";
import { Family, fullName, matches, mergeProposals, years } from "./model";
import type { GTree, GVerifier } from "./types";
import Login from "./components/Login";
import PersonPanel from "./components/PersonPanel";
import { Avatar } from "./components/PersonNode";
import VerticalTree from "./views/VerticalTree";
import FanChart from "./views/FanChart";
import FreeTree from "./views/FreeTree";
import Directory from "./views/Directory";
import Verifier from "./views/Verifier";
import EventMap from "./views/EventMap";

type View = "vertical" | "fan" | "free" | "directory" | "map" | "verifier";

const VIEWS: { id: View; label: string; icon: typeof Network }[] = [
  { id: "vertical", label: "Vertical", icon: Network },
  { id: "fan", label: "Éventail", icon: SunMedium },
  { id: "free", label: "Arbre libre", icon: GitFork },
  { id: "directory", label: "Répertoire", icon: LayoutList },
  { id: "map", label: "Carte", icon: MapPinned },
];

const readHash = () => {
  const h = new URLSearchParams(location.hash.slice(1));
  return { view: (h.get("vue") as View) || undefined, id: h.get("p") ? Number(h.get("p")) : undefined };
};

function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  return (
    <div className="flex items-center gap-2 text-xs text-[var(--g-cream-dim)]">
      <span>{label}</span>
      <button className="g-icon-btn !h-7 !w-7" onClick={() => onChange(Math.max(min, value - 1))} aria-label={`${label} : moins`}>
        –
      </button>
      <span className="w-4 text-center text-[var(--g-cream)]">{value}</span>
      <button className="g-icon-btn !h-7 !w-7" onClick={() => onChange(Math.min(max, value + 1))} aria-label={`${label} : plus`}>
        +
      </button>
    </div>
  );
}

export default function App() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [tree, setTree] = useState<GTree | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>(readHash().view ?? "vertical");
  const [focusId, setFocusId] = useState<number | null>(readHash().id ?? null);
  const [panelId, setPanelId] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [up, setUp] = useState(3);
  const [down, setDown] = useState(2);
  const [fanGen, setFanGen] = useState(6);
  const [freeMode, setFreeMode] = useState<"descendants" | "ancestors">("ancestors");
  const [verifier, setVerifier] = useState<GVerifier | null>(null);
  const [vFocusId, setVFocusId] = useState<number | null>(null);
  const [valides, setValides] = useState<Valides>({});
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    hasSession().then(setAuthed).catch(() => setAuthed(false));
  }, []);

  useEffect(() => {
    if (!authed) return;
    loadTree()
      .then((t) => {
        setTree(t);
        setFocusId((id) => (id != null && t.persons[id] ? id : t.featured[0] ?? t.rootId));
      })
      .catch((e) => setError(String(e.message || e)));
    // Les propositions à vérifier sont facultatives : sans elles, l'onglet n'apparaît pas.
    loadVerifier().then(setVerifier).catch(() => setVerifier(null));
    loadValides().then(setValides).catch((e) => setSaveError(String(e.message || e)));
  }, [authed]);

  useEffect(() => {
    if (focusId != null) history.replaceState(null, "", `#vue=${view}&p=${focusId}`);
  }, [view, focusId]);

  const keyed = useMemo(() => (tree && verifier ? withKeys(tree, verifier) : null), [tree, verifier]);
  const items = useMemo(() => (tree && keyed ? listItems(tree, keyed) : []), [tree, keyed]);
  // L'arbre affiché : l'arbre d'origine plus ce qui a été validé à la main.
  const current = useMemo(() => (tree && keyed ? applyValidated(tree, keyed, valides) : tree), [tree, keyed, valides]);
  const fam = useMemo(() => (current ? new Family(current) : null), [current]);
  const todo = useMemo(() => (keyed ? remaining(keyed, valides) : null), [keyed, valides]);
  // L'arbre proposé : l'arbre affiché avec les propositions restantes posées dessus.
  const proposed = useMemo(() => (current && todo ? new Family(mergeProposals(current, todo)) : null), [current, todo]);
  const inVerifier = view === "verifier" && proposed != null;
  const focus = fam?.get(focusId);
  const panel = (inVerifier ? proposed : fam)?.get(panelId);

  const results = useMemo(() => (fam && query.length > 1 ? fam.all().filter((p) => matches(p, query)).slice(0, 8) : []), [fam, query]);

  if (authed === null) return null;
  if (!authed) return <Login onDone={() => setAuthed(true)} />;
  if (error)
    return (
      <div className="grid h-full place-items-center p-6 text-center">
        <p className="g-accent text-xl text-[var(--g-cream-dim)]">L'arbre n'a pas pu être chargé ({error}).</p>
      </div>
    );
  if (!fam || !focus)
    return (
      <div className="grid h-full place-items-center">
        <p className="g-accent animate-pulse text-2xl text-[var(--g-gold-soft)]">Les branches poussent…</p>
      </div>
    );

  const setValid = async (key: string, valid: boolean) => {
    setBusy(true);
    setSaveError(null);
    try {
      setValides(await saveValides(valid ? [key] : dependents(items, key), valid));
    } catch (e) {
      setSaveError(`La validation n'a pas été enregistrée : ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const select = (id: number) => {
    setPanelId(id);
    if (view !== "directory" && view !== "verifier") setFocusId(id);
  };
  const center = (id: number) => {
    if (inVerifier) return setVFocusId(id);
    setFocusId(id);
    if (view === "directory") setView("vertical");
  };

  return (
    <ValidationContext.Provider value={{ valides, busy, error: saveError, setValid }}>
    <div className="flex h-full flex-col">
      <header className="z-30 border-b border-[var(--g-line)] bg-[rgba(11,16,32,0.82)] px-4 py-3 backdrop-blur md:px-6">
        <div className="flex flex-wrap items-center gap-3">
          <div className="mr-2">
            <p className="g-accent text-[0.7rem] uppercase tracking-[0.3em] text-[var(--g-gold)]">Arbre de famille</p>
            <h1 className="g-display text-xl leading-tight">
              {view === "verifier" ? (
                "Recherches à vérifier"
              ) : (
                <>
                  {fullName(focus)} <span className="g-accent text-base text-[var(--g-cream-dim)]">{years(focus)}</span>
                </>
              )}
            </h1>
          </div>

          <div className="relative order-last w-full md:order-none md:ml-auto md:w-72">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--g-gold)]" />
            <input
              className="g-input"
              placeholder={`Chercher parmi ${fam.all().length} personnes`}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setSearchOpen(true);
              }}
              onFocus={() => setSearchOpen(true)}
              onBlur={() => setTimeout(() => setSearchOpen(false), 150)}
            />
            {searchOpen && results.length > 0 && view !== "directory" && (
              <ul className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-2xl border border-[var(--g-line)] bg-[#121a30] shadow-2xl">
                {results.map((p) => (
                  <li key={p.id}>
                    <button
                      className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-white/5"
                      onMouseDown={() => {
                        select(p.id);
                        setQuery("");
                      }}
                    >
                      <Avatar p={p} size={30} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm">{fullName(p)}</span>
                        <span className="block text-xs text-[var(--g-cream-dim)]">{years(p)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <nav className="flex flex-wrap gap-1.5" aria-label="Vue">
            {VIEWS.map((v) => (
              <button
                key={v.id}
                className="g-btn"
                aria-pressed={view === v.id}
                onClick={() => {
                  // Une fiche proposée n'existe pas dans l'arbre actuel : on ferme le panneau en quittant l'onglet.
                  if (view === "verifier") setPanelId(null);
                  setView(v.id);
                }}
              >
                <v.icon size={14} /> {v.label}
              </button>
            ))}
            {verifier && (
              <button className="g-btn" aria-pressed={view === "verifier"} onClick={() => { setPanelId(null); setView("verifier"); }}>
                <ClipboardCheck size={14} /> À vérifier
              </button>
            )}
          </nav>

          <button
            className="g-icon-btn"
            title="Se déconnecter"
            aria-label="Se déconnecter"
            onClick={async () => {
              await logout();
              setAuthed(false);
            }}
          >
            <LogOut size={15} />
          </button>
        </div>
      </header>

      <main className="relative min-h-0 flex-1">
        {view !== "directory" && view !== "verifier" && (
          <div className="absolute left-4 top-4 z-20 flex flex-wrap items-center gap-4 rounded-2xl border border-[var(--g-line)] bg-[rgba(11,16,32,0.78)] px-4 py-2 backdrop-blur">
            {view === "vertical" && (
              <>
                <Stepper label="Ancêtres" value={up} min={0} max={8} onChange={setUp} />
                <Stepper label="Descendants" value={down} min={0} max={6} onChange={setDown} />
              </>
            )}
            {view === "fan" && <Stepper label="Générations" value={fanGen} min={2} max={10} onChange={setFanGen} />}
            {view === "free" && (
              <div className="flex gap-1.5">
                <button className="g-btn !py-1" aria-pressed={freeMode === "ancestors"} onClick={() => setFreeMode("ancestors")}>
                  Ascendance
                </button>
                <button className="g-btn !py-1" aria-pressed={freeMode === "descendants"} onClick={() => setFreeMode("descendants")}>
                  Descendance
                </button>
              </div>
            )}
            {tree!.featured.length > 0 && (
              <div className="flex gap-1.5">
                {tree!.featured.map((id) => fam.get(id)).filter(Boolean).map((p) => (
                  <button key={p!.id} className="g-chip" onClick={() => select(p!.id)}>
                    <Avatar p={p!} size={20} /> {p!.first.split(" ")[0]}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {view === "vertical" && <VerticalTree fam={fam} focus={focus} up={up} down={down} onSelect={select} />}
        {view === "fan" && <FanChart fam={fam} focus={focus} generations={fanGen} onSelect={select} />}
        {view === "free" && <FreeTree fam={fam} focus={focus} mode={freeMode} onSelect={select} />}
        {view === "directory" && <Directory fam={fam} query={query} onSelect={select} />}
        {view === "map" && <EventMap fam={fam} onSelect={select} />}
        {view === "verifier" && proposed && verifier && (
          <Verifier v={todo!} items={items} fam={proposed} focus={proposed.get(vFocusId) ?? proposed.get(tree!.rootId)!} onFocus={setVFocusId} onSelect={select} onClosePanel={() => setPanelId(null)} />
        )}
      </main>

      {panel && <PersonPanel key={panel.id} fam={inVerifier ? proposed! : fam} p={panel} onSelect={select} onCenter={center} onClose={() => setPanelId(null)} />}
    </div>
    </ValidationContext.Provider>
  );
}
