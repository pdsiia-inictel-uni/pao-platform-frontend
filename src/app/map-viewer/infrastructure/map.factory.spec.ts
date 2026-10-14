import { describe, expect, it } from 'vitest';

import { LayerSummary } from '../../catalog/domain/model/raster-layer.entity';
import { createRasterLayer } from './map.factory';

const LAYER: LayerSummary = {
  slug: 'upload-abcdef123456',
  title: 'ndvi-single-band',
  wmsLayer: 'uploads:upload-abcdef123456',
  nativeSrid: 32718,
  extent: { minLon: -73.75, minLat: -4.92, maxLon: -73.71, maxLat: -4.88 },
  gsdCm: 5,
  capturedOn: null,
};

function params(layer: LayerSummary): Record<string, unknown> {
  return createRasterLayer(layer).getSource()!.getParams() as Record<string, unknown>;
}

describe('raster layer of the viewer', () => {

  it('a colour layer is requested as is, tiled', () => {
    const p = params(LAYER);

    expect(p['LAYERS']).toBe('uploads:upload-abcdef123456');
    expect(p['TILED']).toBe(true);
    expect(p['SLD_BODY']).toBeUndefined();
  });

  it('a vegetation index carries its style in the request', () => {
    const p = params({ ...LAYER, representation: 'INDEX_RAMP' });

    expect(p['SLD_BODY']).toContain('<ColorMap type="ramp">');
    expect(p['SLD_BODY']).toContain('<Name>uploads:upload-abcdef123456</Name>');
  });

  it('and has NO TILED: a cached tile was generated with the default style', () => {
    // With TILED, GeoServer can serve the tile from GeoWebCache. The request
    // would carry the style, the response would arrive in greyscale, and nothing
    // on the way would give it away: the index would read as if it had no ramp.
    expect(params({ ...LAYER, representation: 'INDEX_RAMP' })['TILED']).toBeUndefined();
  });
});
