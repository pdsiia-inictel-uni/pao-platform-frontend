import { describe, expect, it } from 'vitest';

import { crearCapaRaster } from './mapa.factory';
import { CapaResumen } from '../../catalogo/domain/capa-raster.model';

const CAPA: CapaResumen = {
  slug: 'carga-abcdef123456',
  titulo: 'ndvi-una-banda',
  wmsLayer: 'cargas:carga-abcdef123456',
  sridNativo: 32718,
  extension: { minLon: -73.75, minLat: -4.92, maxLon: -73.71, maxLat: -4.88 },
  gsdCm: 5,
  fechaCaptura: null,
};

function parametros(capa: CapaResumen): Record<string, unknown> {
  return crearCapaRaster(capa).getSource()!.getParams() as Record<string, unknown>;
}

describe('capa ráster del visor', () => {

  it('una capa en color se pide tal cual, con teselado', () => {
    const params = parametros(CAPA);

    expect(params['LAYERS']).toBe('cargas:carga-abcdef123456');
    expect(params['TILED']).toBe(true);
    expect(params['SLD_BODY']).toBeUndefined();
  });

  it('un índice de vegetación lleva su estilo en la petición', () => {
    const params = parametros({ ...CAPA, representacion: 'RAMPA_INDICE' });

    expect(params['SLD_BODY']).toContain('<ColorMap type="ramp">');
    expect(params['SLD_BODY']).toContain('<Name>cargas:carga-abcdef123456</Name>');
  });

  it('y NO lleva TILED: una tesela cacheada se generó con el estilo por defecto', () => {
    // Con TILED, GeoServer puede servir la tesela desde GeoWebCache. La petición
    // llevaría el estilo, la respuesta llegaría en escala de grises, y nada en el
    // camino lo delataría: el índice se leería como si no tuviera rampa.
    const params = parametros({ ...CAPA, representacion: 'RAMPA_INDICE' });

    expect(params['TILED']).toBeUndefined();
  });
});
