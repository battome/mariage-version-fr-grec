import { useContext } from "react";
import { Check, Undo2 } from "lucide-react";
import { ValidationContext } from "../validation";
import type { GKeyed } from "../types";

/** « J'ai lu la fiche » : valide la proposition, ou annule la validation. */
export default function ValidateButton({ item }: { item: GKeyed }) {
  const { valides, busy, setValid } = useContext(ValidationContext);
  if (!item.key) return null;
  const done = Boolean(valides[item.key]);
  if (!done && item.needs && !valides[item.needs])
    return <p className="mt-2 text-xs italic text-[var(--g-cream-dim)]">Validez d'abord {item.needsName ?? "son enfant"}.</p>;
  return (
    <button className="g-btn mt-2 !py-1" disabled={busy} onClick={() => setValid(item.key!, !done)}>
      {done ? <Undo2 size={13} /> : <Check size={13} />}
      {done ? "Annuler la validation" : "Valider"}
    </button>
  );
}
