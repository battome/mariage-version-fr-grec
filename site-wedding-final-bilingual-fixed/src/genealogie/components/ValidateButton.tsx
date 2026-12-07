import { useContext } from "react";
import { Check, Undo2 } from "lucide-react";
import { ValidationContext } from "../validation";
import type { GKeyed } from "../types";

/** « J'ai lu la fiche » : valide la proposition, ou annule la validation. */
export default function ValidateButton({ item }: { item: GKeyed }) {
  const { valides, busy, setValid } = useContext(ValidationContext);
  if (!item.key) return null;
  const done = Boolean(valides[item.key]);
  const missing = item.needs?.filter((n) => !valides[n.key]);
  if (!done && missing?.length)
    return <p className="mt-2 text-xs italic text-[var(--g-cream-dim)]">Validez d'abord {missing.map((n) => n.name).join(", ")}.</p>;
  return (
    <button className="g-btn mt-2 !py-1" disabled={busy} onClick={() => setValid(item.key!, !done)}>
      {done ? <Undo2 size={13} /> : <Check size={13} />}
      {done ? "Annuler la validation" : "Valider"}
    </button>
  );
}
