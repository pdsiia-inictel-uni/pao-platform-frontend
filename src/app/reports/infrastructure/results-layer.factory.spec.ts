import { describe, expect, it } from 'vitest';

import { LEGEND, colorForCoverage, colorForStatus } from './results-layer.factory';

/**
 * The colour of a point is the only way this viewer communicates a processing
 * failure. If that mapping breaks, nothing visible breaks: the map keeps painting
 * and shows something different from what happened.
 */
describe('colour of the results per image', () => {

  it('failure NEVER shares a colour with a coverage value', () => {
    // The underlying check of the whole design of the scale. If some day a red
    // band were added «because it looks good in the gradient», the point of
    // highest coverage of the flight would read as an error.
    const scale = new Set(LEGEND.coverage.map((b) => b.color));
    expect(scale.has(LEGEND.failed)).toBe(false);
    expect(scale.has(LEGEND.pending)).toBe(false);
    expect(LEGEND.failed).not.toBe(LEGEND.pending);
  });

  it('a FAILED image is red, regardless of the coverage', () => {
    expect(colorForStatus('FAILED', null)).toBe(LEGEND.failed);
    // Even if a value arrived —it should not—, the status rules: it is the reliable data.
    expect(colorForStatus('FAILED', 63.63)).toBe(LEGEND.failed);
    expect(colorForStatus('FAILED', 0)).toBe(LEGEND.failed);
  });

  it('a PENDING image is told apart from a failed one', () => {
    expect(colorForStatus('PENDING', null)).toBe(LEGEND.pending);
  });

  it('an OK without coverage does not take a colour of the scale', () => {
    // It should not happen —the schema prevents it—, but if it did, choosing the
    // first band would paint it as «very low coverage», which is a false reading.
    expect(colorForStatus('OK', null)).toBe(LEGEND.pending);
  });

  it('the coverage scale is monotonic and covers 0-100', () => {
    const colors = [0, 4.9, 5, 9.9, 10, 19.9, 20, 34.9, 35, 54.9, 55, 100].map(colorForCoverage);
    expect(colors.every((c) => typeof c === 'string' && c.startsWith('#'))).toBe(true);

    // The band limits change colour; inside a band, they do not.
    expect(colorForCoverage(4.9)).toBe(colorForCoverage(0));
    expect(colorForCoverage(5)).not.toBe(colorForCoverage(4.9));
    expect(colorForCoverage(100)).toBe(colorForCoverage(55));
  });

  it('the real values of the fixture fall where they must', () => {
    // Index 0: 8.36 % — low coverage. Index 162: 63.63 % — the highest of the flight.
    expect(colorForCoverage(8.36)).not.toBe(colorForCoverage(63.63));
    expect(colorForStatus('OK', 63.63)).toBe(LEGEND.coverage.at(-1)!.color);
  });

  it('the legend leaves no gaps between bands', () => {
    // A gap would mean there are coverages without a colour declared in the
    // legend, and the user would see on the map a colour the legend does not explain.
    LEGEND.coverage.forEach((band, i) => {
      if (i === 0) {
        expect(band.from).toBe(0);
        return;
      }
      expect(band.from).toBe(LEGEND.coverage[i - 1].to);
    });
    expect(LEGEND.coverage.at(-1)!.to).toBeNull();
  });
});
