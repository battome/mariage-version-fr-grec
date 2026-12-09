export type Sex = "M" | "F" | "?";

export interface GEvent {
  /** Libellé tel que Geneanet l'affiche : Naissance, Baptême, Communion, Mariage… */
  type: string;
  /** Date en toutes lettres (« 2 juillet 1969 », « vers 1820 », « 1981 »). */
  date?: string;
  /** Année, pour trier et pour les étiquettes courtes. */
  year?: number;
  place?: string;
  /** Coordonnées facultatives, lorsqu'un lieu a été vérifié manuellement. */
  coordinates?: { lat: number; lon: number };
  /** Note attachée à l'événement (église, témoins…). */
  note?: string;
  /** Autres personnes nommées dans l'événement (conjoint, témoins). */
  with?: string;
}

export interface GMedia {
  id: string;
  file: string;
  title?: string;
  date?: string;
  type?: string;
}

export interface GUnion {
  spouse: number | null;
  spouseName?: string;
  /** Phrase complète de Geneanet (« Mariée le 12 septembre 1992, Saumur avec … »). */
  text: string;
  /** Note de l'union (lieu de la cérémonie, témoins…). */
  note?: string;
  children: number[];
}

export interface GPerson {
  id: number;
  first: string;
  last: string;
  sex: Sex;
  sosa?: number;
  /** Ligne d'en-tête de la fiche Geneanet, dans l'ordre d'affichage. */
  facts: string[];
  events: GEvent[];
  occupations: string[];
  parents: number[];
  unions: GUnion[];
  siblings: number[];
  notes: string[];
  sources: string[];
  /** Sections de la fiche qui ne rentrent dans aucune case : gardées telles quelles. */
  extra: { title: string; text: string }[];
  media: GMedia[];
  portrait?: string;
  birthYear?: number;
  deathYear?: number;
  /** Présent seulement dans l'arbre proposé (onglet « À vérifier »). */
  proposal?: GProposal;
}

/** Identité stable d'une proposition, pour la validation (calculée dans le navigateur). */
export interface GKeyed {
  key?: string;
  /** Propositions à valider d'abord (l'enfant d'un ancêtre ajouté, les personnes à rattacher). */
  needs?: { key: string; name: string }[];
}

/** Niveau de preuve d'une proposition. */
export type GConfidence = "acte" | "fort" | "moyen" | "faible" | "conteste";

export interface GLink {
  label: string;
  url: string;
}

export interface GChange extends GKeyed {
  id: number;
  /** Ce qui change : Naissance, Prénom, Décès… */
  field: string;
  old: string;
  new: string;
  confidence: GConfidence;
  source: string;
  links: GLink[];
}

export interface GProposal extends GKeyed {
  /** Ce que la validation fera, en une phrase. */
  what?: string;
  /** ajout : personne nouvelle ; modif : fiche à corriger ; suppr : fiche à retirer ; lien : parents déjà présents dans l'arbre. */
  kind: "ajout" | "modif" | "suppr" | "lien";
  confidence: GConfidence;
  source?: string;
  links?: GLink[];
  changes?: GChange[];
}

/** Résultat des recherches : propositions posées par-dessus l'arbre, jamais fusionnées d'office. */
export interface GVerifier {
  generatedAt: string;
  docs: { id: string; group: "rapport" | "historique"; title: string; md: string }[];
  additions: { child: number; person: GPerson }[];
  parentLinks: (GKeyed & { child: number; parents: number[]; confidence: GConfidence; source: string; links: GLink[] })[];
  changes: GChange[];
  removals: (GKeyed & { id: number; confidence: GConfidence; source: string; links: GLink[] })[];
}

export interface GTree {
  generatedAt: string;
  rootId: number;
  /** Personnes mises en avant à l'ouverture (les mariés). */
  featured: number[];
  persons: Record<number, GPerson>;
}
