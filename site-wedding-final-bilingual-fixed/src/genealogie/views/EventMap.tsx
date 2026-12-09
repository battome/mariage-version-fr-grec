import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { LocateFixed, ZoomIn, ZoomOut } from "lucide-react";
import { feature } from "topojson-client";
import { geoCentroid, geoNaturalEarth1, geoPath, type GeoPermissibleObjects } from "d3-geo";
import world from "world-atlas/countries-110m.json";
import type { Family } from "../model";
import type { GEvent, GPerson } from "../types";

type Category = "birth" | "death" | "marriage" | "baptism" | "military" | "other";
type Coordinates = { lat: number; lon: number };

const CACHE_KEY = "genealogie-map-geocodes-v1";
const MAP_WIDTH = 960;
const MAP_HEIGHT = 500;
const CATEGORY_ORDER: Category[] = ["birth", "death", "marriage", "baptism", "military", "other"];
const CATEGORY_LABEL: Record<Category, string> = {
  birth: "Naissances",
  death: "Décès / inhumations",
  marriage: "Mariages / fiançailles",
  baptism: "Baptêmes / communions",
  military: "Faits militaires",
  other: "Autres événements",
};

const CATEGORY_COLOR: Record<Category, string> = {
  birth: "#d6b878",
  death: "#cf7e73",
  marriage: "#d38a6a",
  baptism: "#7fb3c8",
  military: "#9aa97a",
  other: "#b59acb",
};

const worldCountries = feature(
  world as never,
  (world as unknown as { objects: { countries: unknown } }).objects.countries as never,
).features;

const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

const LOCAL_PLACES: Record<string, Coordinates> = {
  paris: { lat: 48.8566, lon: 2.3522 },
  saumur: { lat: 47.2601, lon: -0.0769 },
  angers: { lat: 47.4784, lon: -0.5632 },
  nantes: { lat: 47.2184, lon: -1.5536 },
  rennes: { lat: 48.1173, lon: -1.6778 },
  tours: { lat: 47.3941, lon: 0.6848 },
  poitiers: { lat: 46.5802, lon: 0.3404 },
  bordeaux: { lat: 44.8378, lon: -0.5792 },
  toulouse: { lat: 43.6047, lon: 1.4442 },
  lyon: { lat: 45.764, lon: 4.8357 },
  marseille: { lat: 43.2965, lon: 5.3698 },
  athenes: { lat: 37.9838, lon: 23.7275 },
  athina: { lat: 37.9838, lon: 23.7275 },
  thessalonique: { lat: 40.6401, lon: 22.9444 },
  salonique: { lat: 40.6401, lon: 22.9444 },
  patras: { lat: 38.2466, lon: 21.7346 },
};

const COUNTRY_ALIASES: Record<string, string> = {
  france: "france",
  francais: "france",
  grece: "greece",
  greece: "greece",
  belgique: "belgium",
  belgium: "belgium",
  espagne: "spain",
  spain: "spain",
  portugal: "portugal",
  italie: "italy",
  italy: "italy",
  suisse: "switzerland",
  switzerland: "switzerland",
  allemagne: "germany",
  germany: "germany",
  angleterre: "united kingdom",
  "royaume uni": "united kingdom",
  "united kingdom": "united kingdom",
  irlande: "ireland",
  ireland: "ireland",
  canada: "canada",
  "etats unis": "united states of america",
  usa: "united states of america",
  "united states": "united states of america",
  maroc: "morocco",
  morocco: "morocco",
  algerie: "algeria",
  algeria: "algeria",
  tunisie: "tunisia",
  tunisia: "tunisia",
};

const countryCentroids = new Map(
  worldCountries.flatMap((country) => {
    const name = (country.properties as { name?: string } | null)?.name;
    if (!name) return [];
    const [lon, lat] = geoCentroid(country as GeoPermissibleObjects);
    return [[normalize(name), { lat, lon }] as const];
  }),
);

const approximateCoordinates = (place: string): Coordinates | undefined => {
  const value = normalize(place);
  const exact = Object.entries(LOCAL_PLACES).find(([name]) => new RegExp(`(^|[^a-z])${name}([^a-z]|$)`).test(value));
  if (exact) return exact[1];
  const country = Object.entries(COUNTRY_ALIASES).find(([alias]) => new RegExp(`(^|[^a-z])${alias}([^a-z]|$)`).test(value))?.[1];
  return country ? countryCentroids.get(country) : undefined;
};

const categoryOf = (type: string): Category => {
  const value = normalize(type);
  if (/bapt|communion|confirmation/.test(value)) return "baptism";
  if (/naissance|ne\b|birth/.test(value)) return "birth";
  if (/deces|inhum|mort|death/.test(value)) return "death";
  if (/mariage|fianc|union|marriage/.test(value)) return "marriage";
  if (/milit|armee|guerre|conscrit|regiment|service national|combat/.test(value)) return "military";
  return "other";
};

const yearOf = (event: GEvent) => event.year ?? (Number(event.date?.match(/\b(1[0-9]{3}|20[0-9]{2})\b/)?.[1]) || undefined);

const readCache = (): Record<string, Coordinates | null> => {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

type MapEvent = {
  key: string;
  person: GPerson;
  event: GEvent;
  eventIndex: number;
  category: Category;
  year?: number;
  place: string;
  coordinates?: Coordinates;
  approximate?: boolean;
};

type EventMapProps = {
  fam: Family;
  onSelect: (id: number) => void;
};

export default function EventMap({ fam, onSelect }: EventMapProps) {
  const people = fam.all();
  const [geocodes, setGeocodes] = useState<Record<string, Coordinates | null>>(readCache);
  const [failed, setFailed] = useState<Set<string>>(new Set());
  const [retryToken, setRetryToken] = useState(0);
  const [geocoding, setGeocoding] = useState<{ done: number; total: number; place: string } | null>(null);
  const [selected, setSelected] = useState<Set<Category>>(() => new Set(CATEGORY_ORDER));
  const [yearFrom, setYearFrom] = useState("");
  const [yearTo, setYearTo] = useState("");
  const [zoom, setZoom] = useState(1);

  const events = useMemo<MapEvent[]>(
    () =>
      people.flatMap((person) =>
        (person.events ?? []).map((event, eventIndex) => ({
          key: `${person.id}-${eventIndex}`,
          person,
          event,
          eventIndex,
          category: categoryOf(event.type),
          year: yearOf(event),
          place: event.place?.trim() || "",
          coordinates: event.coordinates,
        })),
      ),
    [people],
  );

  const places = useMemo(
    () => [...new Map(events.filter((event) => event.place).map((event) => [normalize(event.place), event.place])).values()],
    [events],
  );
  const placesKey = places.map(normalize).join("\u001f");
  const geocodesRef = useRef(geocodes);
  const placesRef = useRef(places);
  geocodesRef.current = geocodes;
  placesRef.current = places;

  useEffect(() => {
    localStorage.setItem(CACHE_KEY, JSON.stringify(geocodes));
  }, [geocodes]);

  useEffect(() => {
    let cancelled = false;
    const currentPlaces = placesRef.current;
    const currentGeocodes = geocodesRef.current;
    const pending = currentPlaces.filter((place) => !Object.prototype.hasOwnProperty.call(currentGeocodes, normalize(place)));
    if (!pending.length) {
      setGeocoding(null);
      return () => {
        cancelled = true;
      };
    }

    setGeocoding({ done: 0, total: pending.length, place: pending[0] });
    (async () => {
      for (let index = 0; index < pending.length; index += 1) {
        if (cancelled) return;
        const place = pending[index];
        if (index > 0) await wait(1100);
        if (cancelled) return;
        setGeocoding({ done: index, total: pending.length, place });
        try {
          const response = await fetch(`/api/genealogie/geocode?q=${encodeURIComponent(place)}`, { credentials: "same-origin" });
          const results = response.ok ? ((await response.json()) as Array<{ lat?: string; lon?: string }>) : [];
          const first = results[0];
          const coordinates = first?.lat && first.lon ? { lat: Number(first.lat), lon: Number(first.lon) } : null;
          setGeocodes((current) => ({ ...current, [normalize(place)]: coordinates }));
          if (!coordinates) setFailed((current) => new Set(current).add(normalize(place)));
        } catch {
          setFailed((current) => new Set(current).add(normalize(place)));
        }
      }
      if (!cancelled) setGeocoding(null);
    })();

    return () => {
      cancelled = true;
    };
  }, [placesKey, retryToken]);

  const locatedEvents = useMemo(
    () =>
      events
        .map((event) => {
          const exact = event.coordinates ?? (event.place ? geocodes[normalize(event.place)] ?? undefined : undefined);
          const approximate = !exact && event.place ? approximateCoordinates(event.place) : undefined;
          return { ...event, coordinates: exact ?? approximate, approximate: Boolean(!exact && approximate) };
        })
        .filter((event): event is MapEvent & { coordinates: Coordinates } => Boolean(event.coordinates)),
    [events, geocodes],
  );

  const from = yearFrom ? Number(yearFrom) : undefined;
  const to = yearTo ? Number(yearTo) : undefined;
  const visibleEvents = locatedEvents.filter(
    (event) =>
      selected.has(event.category) &&
      (from === undefined || (event.year !== undefined && event.year >= from)) &&
      (to === undefined || (event.year !== undefined && event.year <= to)),
  );

  const projection = useMemo(
    () => geoNaturalEarth1().fitExtent([[18, 18], [MAP_WIDTH - 18, MAP_HEIGHT - 18]], { type: "Sphere" }),
    [],
  );
  const path = useMemo(() => geoPath(projection), [projection]);

  const projectedEvents = useMemo(() => {
    const groups = new Map<string, number>();
    return visibleEvents.flatMap((event) => {
      const { lat, lon } = event.coordinates;
      const projected = projection([lon, lat]);
      if (!projected) return [];
      const groupKey = `${lat.toFixed(3)}:${lon.toFixed(3)}`;
      const index = groups.get(groupKey) ?? 0;
      groups.set(groupKey, index + 1);
      const groupSize = visibleEvents.filter((candidate) => `${candidate.coordinates.lat.toFixed(3)}:${candidate.coordinates.lon.toFixed(3)}` === groupKey).length;
      const angle = (index / Math.max(groupSize, 1)) * Math.PI * 2;
      const radius = groupSize > 1 ? 7 + Math.min(groupSize, 5) : 0;
      return [{ event, x: projected[0] + Math.cos(angle) * radius, y: projected[1] + Math.sin(angle) * radius }];
    });
  }, [projection, visibleEvents]);

  const unresolvedPlaces = places.filter((place) => geocodes[normalize(place)] === null || failed.has(normalize(place)));
  const locatedPlaceCount = places.length - unresolvedPlaces.length;

  const toggleCategory = (category: Category) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(category)) next.delete(category);
      else next.add(category);
      return next;
    });
  };

  const retryFailed = () => {
    setGeocodes((current) => {
      const next = { ...current };
      unresolvedPlaces.forEach((place) => delete next[normalize(place)]);
      return next;
    });
    setFailed(new Set());
    setRetryToken((value) => value + 1);
  };

  return (
    <section className="g-map-view" aria-labelledby="event-map-title">
      <div className="g-map-header">
        <div>
          <p className="g-accent text-[0.7rem] uppercase tracking-[0.25em] text-[var(--g-gold)]">Chronologie familiale</p>
          <h2 id="event-map-title" className="g-display text-2xl">Événements dans le monde</h2>
        </div>
        <p className="g-map-count" aria-live="polite">
          {geocoding
            ? `Carte en préparation · ${geocoding.done}/${geocoding.total} lieux traités`
            : `${visibleEvents.length} événement${visibleEvents.length === 1 ? "" : "s"} affiché${visibleEvents.length === 1 ? "" : "s"}`}
        </p>
      </div>

      <div className="g-map-controls" aria-label="Filtres de la carte">
        <button className="g-btn" aria-pressed={selected.size === CATEGORY_ORDER.length} onClick={() => setSelected(new Set(CATEGORY_ORDER))}>
          Tous les types
        </button>
        {CATEGORY_ORDER.map((category) => (
          <button
            key={category}
            className="g-btn g-map-filter"
            aria-pressed={selected.has(category)}
            onClick={() => toggleCategory(category)}
            style={{ "--map-category-color": CATEGORY_COLOR[category] } as CSSProperties}
          >
            <span className="g-map-swatch" aria-hidden />
            {CATEGORY_LABEL[category]}
          </button>
        ))}
        <label className="g-map-year-field">
          <span>De</span>
          <input className="g-map-year-input" type="number" inputMode="numeric" placeholder="année" value={yearFrom} onChange={(event) => setYearFrom(event.target.value)} />
        </label>
        <label className="g-map-year-field">
          <span>à</span>
          <input className="g-map-year-input" type="number" inputMode="numeric" placeholder="année" value={yearTo} onChange={(event) => setYearTo(event.target.value)} />
        </label>
      </div>

      <div className="g-map-status" aria-live="polite">
        {geocoding ? `Localisation de « ${geocoding.place} » (${geocoding.done + 1}/${geocoding.total})…` : `${locatedPlaceCount} lieu${locatedPlaceCount === 1 ? "" : "x"} localisé${locatedPlaceCount === 1 ? "" : "s"} sur ${places.length}`}
      </div>

      <div className="g-map-canvas">
        <svg viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`} role="img" aria-labelledby="event-map-title event-map-description">
          <desc id="event-map-description">Carte mondiale des événements familiaux filtrés. Chaque point peut ouvrir la fiche de la personne concernée.</desc>
          <path className="g-map-sphere" d={path({ type: "Sphere" } as GeoPermissibleObjects) || undefined} />
          <g transform={`translate(${(MAP_WIDTH * (1 - zoom)) / 2} ${(MAP_HEIGHT * (1 - zoom)) / 2}) scale(${zoom})`}>
            {worldCountries.map((country, index) => <path key={index} className="g-map-country" d={path(country as GeoPermissibleObjects) || undefined} />)}
            <path className="g-map-graticule" d={path({ type: "Sphere" } as GeoPermissibleObjects) || undefined} />
            {projectedEvents.map(({ event, x, y }) => (
              <g
                key={event.key}
                className="g-map-marker"
                role="button"
                tabIndex={0}
                aria-label={`${event.event.type}, ${event.place}, ${event.person.first} ${event.person.last}`}
                onClick={() => onSelect(event.person.id)}
                onKeyDown={(keyboardEvent) => {
                  if (keyboardEvent.key === "Enter" || keyboardEvent.key === " ") {
                    keyboardEvent.preventDefault();
                    onSelect(event.person.id);
                  }
                }}
              >
                <circle className={`g-map-point is-${event.category}${event.approximate ? " is-approximate" : ""}`} cx={x} cy={y} r={4.2} />
                <circle className={`g-map-point-ring is-${event.category}`} cx={x} cy={y} r={6.5} />
                <title>{`${event.event.type} · ${event.place}${event.year ? ` · ${event.year}` : ""} · ${event.person.first} ${event.person.last}${event.approximate ? " · position approximative" : ""}`}</title>
              </g>
            ))}
          </g>
        </svg>
        <div className="g-map-zoom-controls" aria-label="Contrôles de zoom">
          <button className="g-icon-btn" type="button" aria-label="Agrandir la carte" onClick={() => setZoom((value) => Math.min(4, value + 0.5))}>
            <ZoomIn size={16} />
          </button>
          <button className="g-icon-btn" type="button" aria-label="Réduire la carte" onClick={() => setZoom((value) => Math.max(1, value - 0.5))}>
            <ZoomOut size={16} />
          </button>
          <button className="g-icon-btn" type="button" aria-label="Réinitialiser le zoom" onClick={() => setZoom(1)}>
            <LocateFixed size={15} />
          </button>
        </div>
        {!geocoding && visibleEvents.length === 0 && <p className="g-map-empty">Aucun événement ne correspond à ces filtres.</p>}
      </div>

      <div className="g-map-footer">
        <div className="g-map-legend" aria-label="Légende des événements">
          {CATEGORY_ORDER.map((category) => (
            <span key={category} className="g-map-legend-item"><span className={`g-map-legend-dot is-${category}`} aria-hidden />{CATEGORY_LABEL[category]}</span>
          ))}
        </div>
        {unresolvedPlaces.length > 0 && (
          <button className="g-btn g-map-retry" onClick={retryFailed}>
            Relocaliser {unresolvedPlaces.length} lieu{unresolvedPlaces.length === 1 ? "" : "x"}
          </button>
        )}
      </div>
      <p className="g-map-attribution">Contours : Natural Earth · lieux : OpenStreetMap / Nominatim · les points pâles sont approximatifs</p>
    </section>
  );
}
