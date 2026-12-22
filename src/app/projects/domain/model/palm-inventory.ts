
/** A species of the inventory and how it is drawn. */
export interface PalmSpecies {
  /** Stable identifier: the lower-case name without accents. */
  readonly key: string;
  readonly label: string;
  readonly scientific: string;
  readonly color: string;
}

/** How many palms of a species a layer carries. */
export interface SpeciesCount extends PalmSpecies {
  readonly count: number;
}

/** What a palm says about itself, already read as numbers. */
export interface PalmFacts {
  readonly species: PalmSpecies;
  readonly id: string | null;
  /** Confidence of the detector, 0–1. */
  readonly confidence: number | null;
  /** Share of the photos that agreed on the species, 0–1. */
  readonly agreement: number | null;
  /** Photos in which the palm was seen. */
  readonly views: number | null;
  readonly crownDiameterM: number | null;
  readonly lat: number | null;
  readonly lon: number | null;
}

/** The species Telepalma counts, in the order of its report. */
export const PALM_SPECIES: readonly PalmSpecies[] = [
  { key: 'huasai', label: 'Huasaí', scientific: 'Euterpe precatoria', color: '#8E44AD' },
  { key: 'ungurahui', label: 'Ungurahui', scientific: 'Oenocarpus bataua', color: '#2F6FDE' },
  { key: 'aguaje', label: 'Aguaje', scientific: 'Mauritia flexuosa', color: '#EAB308' },
];

/** A species the viewer does not know: drawn, counted and listed, in neutral grey. */
export const UNKNOWN_SPECIES_COLOR = '#94a3b8';

/** Attributes that mark a feature as a palm of the inventory. */
export const SPECIES_ATTRIBUTE = 'especie';
export const SCIENTIFIC_ATTRIBUTE = 'nombre_cientifico';

/** «Huasaí» → «huasai». Accents and case differ between files; the species does not. */
export function speciesKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_');
}

type Attributes = Readonly<Record<string, string>> | null | undefined;

/** Is this feature a palm of a Telepalma inventory? */
export function isPalm(attributes: Attributes): boolean {
  return !!attributes?.[SPECIES_ATTRIBUTE]?.trim() && !!attributes?.[SCIENTIFIC_ATTRIBUTE]?.trim();
}

/** The species of a palm. */
export function speciesOf(attributes: Attributes): PalmSpecies | null {
  if (!isPalm(attributes)) {
    return null;
  }
  const name = attributes![SPECIES_ATTRIBUTE].trim();
  const scientific = attributes![SCIENTIFIC_ATTRIBUTE].trim();
  const key = speciesKey(name);
  const known = PALM_SPECIES.find(
    (s) => s.key === key || speciesKey(s.scientific) === speciesKey(scientific),
  );
  return known ?? { key, label: name, scientific, color: UNKNOWN_SPECIES_COLOR };
}

/** Palms per species of a layer, known species first and in their order. */
export function summarizeSpecies(features: readonly Attributes[]): SpeciesCount[] | null {
  if (features.length === 0) {
    return null;
  }
  const counts = new Map<string, { species: PalmSpecies; count: number }>();
  for (const attributes of features) {
    const species = speciesOf(attributes);
    if (!species) {
      return null;
    }
    const entry = counts.get(species.key) ?? { species, count: 0 };
    entry.count++;
    counts.set(species.key, entry);
  }
  const order = (key: string) => {
    const i = PALM_SPECIES.findIndex((s) => s.key === key);
    return i < 0 ? PALM_SPECIES.length : i;
  };
  return [...counts.values()]
    .sort((a, b) => order(a.species.key) - order(b.species.key)
      || a.species.label.localeCompare(b.species.label))
    .map(({ species, count }) => ({ ...species, count }));
}

/** A number of the file («0.53»), or `null` if it is missing or not a number. */
function numberOf(value: string | undefined): number | null {
  if (value === undefined || value.trim() === '') {
    return null;
  }
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** The attributes of a palm as numbers, or `null` if it is not a palm. */
export function palmFacts(attributes: Attributes): PalmFacts | null {
  const species = speciesOf(attributes);
  if (!species) {
    return null;
  }
  const a = attributes!;
  return {
    species,
    id: a['id']?.trim() || null,
    confidence: numberOf(a['confianza']),
    agreement: numberOf(a['acuerdo_especie']),
    views: numberOf(a['vistas']),
    crownDiameterM: numberOf(a['diametro_copa_m']),
    lat: numberOf(a['lat']),
    lon: numberOf(a['lon']),
  };
}

/** How much to trust a detection, in the words of the panel. */
export type ConfidenceLevel = 'high' | 'medium' | 'low';

/** Thresholds of the Telepalma report: 0.40 is the minimum it accepts. */
export function confidenceLevel(confidence: number): ConfidenceLevel {
  if (confidence >= 0.7) {
    return 'high';
  }
  return confidence >= 0.5 ? 'medium' : 'low';
}
