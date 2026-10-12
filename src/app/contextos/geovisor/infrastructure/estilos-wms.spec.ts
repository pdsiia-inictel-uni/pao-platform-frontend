import { describe, expect, it } from 'vitest';

import { RAMPA_INDICE, colorDeIndice, sldDeIndice } from './estilos-wms';

describe('estilo del índice de vegetación', () => {

  it('nombra la capa que va a pintar', () => {
    const sld = sldDeIndice('cargas:carga-abcdef123456');

    expect(sld).toContain('<Name>cargas:carga-abcdef123456</Name>');
    expect(sld).toContain('<ColorMap type="ramp">');
  });

  it('abre la rampa en transparente por los dos extremos', () => {
    // Es lo que impide que el «sin dato» de un NDVI —−9999 o el mínimo de
    // float32— se pinte del color del primer tramo, es decir, como si fuera agua.
    const sld = sldDeIndice('cargas:carga-abcdef123456') ?? '';

    expect(sld).toContain('quantity="-1.0001" opacity="0"');
    expect(sld).toContain('quantity="1.0001" opacity="0"');
  });

  it('cubre el rango completo del índice', () => {
    expect(RAMPA_INDICE[0].valor).toBe(-1);
    expect(RAMPA_INDICE[RAMPA_INDICE.length - 1].valor).toBe(1);
  });

  it('rechaza un nombre de capa que no es un identificador OGC', () => {
    // El nombre lo genera el servidor; aun así no se incrusta nada que no lo
    // parezca, porque acaba dentro de un documento XML.
    expect(sldDeIndice('cargas:carga"><script>')).toBeNull();
    expect(sldDeIndice('')).toBeNull();
  });

  it('da el color con el que el mapa pinta un valor', () => {
    expect(colorDeIndice(-1)).toBe('#A50026');
    expect(colorDeIndice(1)).toBe('#006837');
    // Entre dos tramos, el color intermedio.
    expect(colorDeIndice(0.05)).toMatch(/^#[0-9A-F]{6}$/);
    // Fuera del rango no hay color de índice: es un valor que no es un índice.
    expect(colorDeIndice(-9999)).toBe('#94A3B8');
  });
});
