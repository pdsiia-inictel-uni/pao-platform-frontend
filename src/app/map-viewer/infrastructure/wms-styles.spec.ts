import { describe, expect, it } from 'vitest';

import { INDEX_RAMP, indexColor, indexSld } from './wms-styles';

describe('style of the vegetation index', () => {

  it('names the layer it is going to paint', () => {
    const sld = indexSld('uploads:upload-abcdef123456');

    expect(sld).toContain('<Name>uploads:upload-abcdef123456</Name>');
    expect(sld).toContain('<ColorMap type="ramp">');
  });

  it('opens the ramp in transparent at both ends', () => {
    // It is what keeps the «no data» of an NDVI —−9999 or the float32 minimum—
    // from being painted with the colour of the first step, i.e. as water.
    const sld = indexSld('uploads:upload-abcdef123456') ?? '';

    expect(sld).toContain('quantity="-1.0001" opacity="0"');
    expect(sld).toContain('quantity="1.0001" opacity="0"');
  });

  it('covers the whole range of the index', () => {
    expect(INDEX_RAMP[0].value).toBe(-1);
    expect(INDEX_RAMP[INDEX_RAMP.length - 1].value).toBe(1);
  });

  it('rejects a layer name that is not an OGC identifier', () => {
    // The server generates the name; even so nothing that does not look like one
    // is embedded, because it ends up inside an XML document.
    expect(indexSld('uploads:upload"><script>')).toBeNull();
    expect(indexSld('')).toBeNull();
  });

  it('gives the colour the map paints a value with', () => {
    expect(indexColor(-1)).toBe('#A50026');
    expect(indexColor(1)).toBe('#006837');
    // Between two steps, the intermediate colour.
    expect(indexColor(0.05)).toMatch(/^#[0-9A-F]{6}$/);
    // Out of range there is no index colour: it is a value that is not an index.
    expect(indexColor(-9999)).toBe('#94A3B8');
  });
});
