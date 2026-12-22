import { describe, expect, it } from 'vitest';
import { layerPreview } from './project-files';

const palm = (lon: number, lat: number, especie: string, cientifico: string) => ({
  geometry: { type: 'Point', coordinates: [lon, lat] },
  properties: { attributes: { especie, nombre_cientifico: cientifico } },
});

describe('layerPreview', () => {
  it('draws each palm in the colour of its species and counts them', () => {
    const pv = layerPreview([
      palm(-74.5, -8.38, 'Aguaje', 'Mauritia flexuosa'),
      palm(-74.499, -8.381, 'Aguaje', 'Mauritia flexuosa'),
      palm(-74.498, -8.379, 'Huasaí', 'Euterpe precatoria'),
    ])!;
    expect(pv.dots.length).toBe(3);
    expect(pv.dots[0].color).toBe('#EAB308');
    expect(pv.dots[2].color).toBe('#8E44AD');
    expect(pv.species?.map((s) => [s.key, s.count])).toEqual([['huasai', 1], ['aguaje', 2]]);
  });

  it('keeps every dot inside its drawing, north up', () => {
    const pv = layerPreview([palm(-74.5, -8.38, 'Aguaje', 'Mauritia flexuosa'),
                             palm(-74.49, -8.37, 'Aguaje', 'Mauritia flexuosa')])!;
    for (const d of pv.dots) {
      expect(d.x).toBeGreaterThanOrEqual(0);
      expect(d.x).toBeLessThanOrEqual(pv.width);
      expect(d.y).toBeGreaterThanOrEqual(0);
      expect(d.y).toBeLessThanOrEqual(pv.height);
    }
    expect(pv.dots[1].y).toBeLessThan(pv.dots[0].y); // the northern palm is higher
  });

  it('has nothing to draw without points', () => {
    expect(layerPreview([{ geometry: { type: 'LineString', coordinates: [[0, 0], [1, 1]] }, properties: null }]))
      .toBeNull();
  });
});
