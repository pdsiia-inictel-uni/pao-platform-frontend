import { describe, expect, it } from 'vitest';
import { ZOOM_STEPS, nextZoom } from './pdf-reader';

describe('nextZoom', () => {
  it('steps through the zoom levels', () => {
    expect(nextZoom(100, 1, 90)).toBe(125);
    expect(nextZoom(100, -1, 90)).toBe(75);
  });

  it('starts from what «fit to width» shows', () => {
    expect(nextZoom(null, 1, 90)).toBe(100);
    expect(nextZoom(null, -1, 90)).toBe(75);
  });

  it('stops at the ends', () => {
    expect(nextZoom(ZOOM_STEPS[ZOOM_STEPS.length - 1], 1, 90)).toBe(200);
    expect(nextZoom(ZOOM_STEPS[0], -1, 90)).toBe(50);
  });
});
