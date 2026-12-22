import { describe, expect, it } from 'vitest';

import { LayerSummary } from '../../catalog/domain/model/raster-layer.entity';
import { createRasterLayer } from './map.factory';

const LAYER: LayerSummary = {
  slug: 'aguajal-parinari',
  title: 'Parinari',
  wmsLayer: 'inictel:aguajal-parinari',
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

    expect(p['LAYERS']).toBe('inictel:aguajal-parinari');
    expect(p['TILED']).toBe(true);
  });
});
