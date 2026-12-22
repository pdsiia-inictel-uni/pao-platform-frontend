import { describe, expect, it } from 'vitest';

import { LEGEND } from '../../reports/infrastructure/results-layer.factory';
import { VECTOR_PALETTE, palmRadiusPx, vectorColor } from './vector-layer.factory';

/** The colour of a KML layer identifies it in the list AND on the map. */
describe('colour of the vector layers', () => {

  it('never uses the colours of a failed or pending image', () => {
    expect(VECTOR_PALETTE).not.toContain(LEGEND.failed);
    expect(VECTOR_PALETTE).not.toContain(LEGEND.pending);
  });

  it('depends only on the slug: the same layer keeps its colour', () => {
    const slug = 'vector-abcdefghijklmnopqrstuvwxyz';
    expect(vectorColor(slug)).toBe(vectorColor(slug));
    expect(VECTOR_PALETTE).toContain(vectorColor(slug));
  });

  it('spreads different layers over the palette', () => {
    const colors = new Set(Array.from({ length: 60 }, (_, i) => vectorColor(`vector-${i}`)));
    expect(colors.size).toBeGreaterThan(VECTOR_PALETTE.length / 2);
  });
});

describe('size of a palm on the map', () => {

  it('is a small dot from afar', () => {
    expect(palmRadiusPx(50)).toBe(4.5);
  });

  it('grows only a little close up, whatever the crown, so it is easy to click', () => {
    expect(palmRadiusPx(0.1)).toBe(6);
    expect(palmRadiusPx(0.01)).toBe(6);
  });
});
