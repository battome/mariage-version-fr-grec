export type Sex = "M" | "F" | "?";

export interface GEvent {
  /** Libellé tel que Geneanet l'affiche : Naissance, Baptême, Communion, Mariage… */
  type: string;
  /** Date en toutes lettres (« 2 juillet 1969 », « vers 1820 », « 1981 »). */
  date?: string;
  /** Année, pour trier et pour les étiquettes courtes. */
  year?: number;
  place?: string;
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
}

export interface GTree {
  generatedAt: string;
  rootId: number;
  /** Personnes mises en avant à l'ouverture (les mariés). */
  featured: number[];
  persons: Record<number, GPerson>;
}
