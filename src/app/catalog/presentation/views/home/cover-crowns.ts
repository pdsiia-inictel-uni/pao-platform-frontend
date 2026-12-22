import { PALM_SPECIES, UNKNOWN_SPECIES_COLOR } from '../../../../projects/domain/model/palm-inventory';

/** The cover photo of the home page and the palm crowns Telepalma found in it. */

export type CoverSpecies = 'huasai' | 'ungurahui' | 'aguaje';

export interface CoverCrown {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly species: CoverSpecies;
  readonly confidence: number;
}

export const COVER_PHOTO = {
  /** Original size 5280 × 3956 px, scaled for the web. */
  width: 1920,
  height: 1439,
  src: '/assets/img/aguajal-cover.jpg',
  srcSmall: '/assets/img/aguajal-cover-small.jpg',
} as const;

export const COVER_CROWNS: readonly CoverCrown[] = [
  { x: 0.2525, y: 0.9762, r: 0.0304, species: 'huasai', confidence: 0.70 },
  { x: 0.3031, y: 0.8493, r: 0.0284, species: 'huasai', confidence: 0.80 },
  { x: 0.3167, y: 0.2473, r: 0.0298, species: 'ungurahui', confidence: 0.75 },
  { x: 0.3335, y: 0.9637, r: 0.0309, species: 'huasai', confidence: 0.77 },
  { x: 0.3807, y: 0.8476, r: 0.0256, species: 'huasai', confidence: 0.62 },
  { x: 0.3921, y: 0.0617, r: 0.0282, species: 'huasai', confidence: 0.73 },
  { x: 0.4202, y: 0.1229, r: 0.0293, species: 'huasai', confidence: 0.75 },
  { x: 0.4209, y: 0.5219, r: 0.0293, species: 'huasai', confidence: 0.74 },
  { x: 0.5354, y: 0.2138, r: 0.0507, species: 'aguaje', confidence: 0.91 },
  { x: 0.5609, y: 0.8758, r: 0.0530, species: 'aguaje', confidence: 0.92 },
  { x: 0.5709, y: 0.9802, r: 0.0268, species: 'huasai', confidence: 0.62 },
  { x: 0.5902, y: 0.6199, r: 0.0283, species: 'huasai', confidence: 0.86 },
  { x: 0.6185, y: 0.8254, r: 0.0258, species: 'huasai', confidence: 0.42 },
  { x: 0.6514, y: 0.8826, r: 0.0300, species: 'huasai', confidence: 0.81 },
  { x: 0.6540, y: 0.7411, r: 0.0350, species: 'huasai', confidence: 0.79 },
  { x: 0.6610, y: 0.6771, r: 0.0247, species: 'huasai', confidence: 0.84 },
  { x: 0.6719, y: 0.9825, r: 0.0342, species: 'ungurahui', confidence: 0.70 },
  { x: 0.6953, y: 0.6861, r: 0.0240, species: 'huasai', confidence: 0.50 },
  { x: 0.7180, y: 0.7421, r: 0.0343, species: 'huasai', confidence: 0.85 },
  { x: 0.7250, y: 0.6757, r: 0.0316, species: 'huasai', confidence: 0.76 },
  { x: 0.7271, y: 0.5474, r: 0.0533, species: 'ungurahui', confidence: 0.90 },
  { x: 0.8029, y: 0.6204, r: 0.0449, species: 'aguaje', confidence: 0.91 },
  { x: 0.8103, y: 0.8443, r: 0.0363, species: 'aguaje', confidence: 0.65 },
  { x: 0.8208, y: 0.2859, r: 0.0342, species: 'ungurahui', confidence: 0.89 },
  { x: 0.8949, y: 0.8867, r: 0.0509, species: 'aguaje', confidence: 0.83 },
  { x: 0.9020, y: 0.7736, r: 0.0504, species: 'aguaje', confidence: 0.87 },
  { x: 0.9650, y: 0.9230, r: 0.0281, species: 'huasai', confidence: 0.55 },
];

/** Phones get the lighter copy of the same photo: the rings are fractions, they still fit. */
export function coverPhotoSrc(): string {
  return globalThis.matchMedia?.('(max-width: 767.98px)').matches ? COVER_PHOTO.srcSmall : COVER_PHOTO.src;
}

/** The colour of a crown: the one of its species in the palm inventory of the map. */
export function crownColor(crown: CoverCrown): string {
  return PALM_SPECIES.find((s) => s.key === crown.species)?.color ?? UNKNOWN_SPECIES_COLOR;
}
