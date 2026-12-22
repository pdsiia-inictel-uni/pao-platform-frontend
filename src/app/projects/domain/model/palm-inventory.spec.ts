import { describe, expect, it } from 'vitest';

import { LEGEND } from '../../../reports/infrastructure/results-layer.factory';
import {
  PALM_SPECIES,
  UNKNOWN_SPECIES_COLOR,
  confidenceLevel,
  palmFacts,
  speciesOf,
  summarizeSpecies,
} from './palm-inventory';

/** A palm as Telepalma writes it in `palmeras.kml` (ExtendedData, all text). */
function palm(especie: string, nombre: string, extra: Record<string, string> = {}): Record<string, string> {
  return { id: '1', especie, nombre_cientifico: nombre, confianza: '0.53', acuerdo_especie: '1.00',
           vistas: '2', diametro_copa_m: '3.5', lat: '-8.5889319', lon: '-74.6962724', ...extra };
}

describe('palm inventory (Telepalma KML)', () => {

  it('recognizes the species by name, with or without accents, or by scientific name', () => {
    expect(speciesOf(palm('Huasaí', 'Euterpe precatoria'))?.key).toBe('huasai');
    expect(speciesOf(palm('HUASAI', 'x'))?.key).toBe('huasai');
    expect(speciesOf(palm('Aguajes', 'Mauritia flexuosa'))?.key).toBe('aguaje');
  });

  it('keeps a species it does not know, in neutral grey, instead of losing it', () => {
    const s = speciesOf(palm('Shapaja', 'Attalea phalerata'));
    expect(s).toEqual({ key: 'shapaja', label: 'Shapaja', scientific: 'Attalea phalerata',
                        color: UNKNOWN_SPECIES_COLOR });
  });

  it('is not a palm without species or scientific name', () => {
    expect(speciesOf({ name: 'Parcela 3' })).toBeNull();
    expect(speciesOf({ especie: 'Aguaje' })).toBeNull();
    expect(speciesOf(null)).toBeNull();
  });

  it('counts the palms per species, in the order of the report', () => {
    const summary = summarizeSpecies([
      palm('Aguaje', 'Mauritia flexuosa'), palm('Huasaí', 'Euterpe precatoria'),
      palm('Aguaje', 'Mauritia flexuosa'), palm('Ungurahui', 'Oenocarpus bataua'),
    ]);
    expect(summary?.map((s) => [s.key, s.count])).toEqual([['huasai', 1], ['ungurahui', 1], ['aguaje', 2]]);
  });

  it('is not an inventory if any feature is not a palm, or if it is empty', () => {
    expect(summarizeSpecies([palm('Aguaje', 'Mauritia flexuosa'), { name: 'Límite' }])).toBeNull();
    expect(summarizeSpecies([])).toBeNull();
  });

  it('reads the attributes as numbers, and a missing one as null', () => {
    const facts = palmFacts(palm('Huasaí', 'Euterpe precatoria', { vistas: '', confianza: 'n/a' }));
    expect(facts).toMatchObject({ id: '1', agreement: 1, crownDiameterM: 3.5, lat: -8.5889319,
                                  lon: -74.6962724, views: null, confidence: null });
  });

  it('grades the confidence with the thresholds of the report', () => {
    expect(confidenceLevel(0.82)).toBe('high');
    expect(confidenceLevel(0.55)).toBe('medium');
    expect(confidenceLevel(0.41)).toBe('low');
  });

  it('never paints a species with the colours of a failed or pending image', () => {
    const colors = PALM_SPECIES.map((s) => s.color.toLowerCase());
    expect(colors).not.toContain(LEGEND.failed.toLowerCase());
    expect(colors).not.toContain(LEGEND.pending.toLowerCase());
    expect(new Set(colors).size).toBe(PALM_SPECIES.length);
  });
});
