import { describe, expect, it } from 'vitest';

import { convertirAUtm, formatearDistancia, formatearSuperficie, zonaUtmDe } from './utm.util';

/**
 * Estos casos son deliberadamente los mismos que los de `ConversorUtmTest` en el
 * backend. La conversión UTM existe dos veces —en Java para la Muestra de Píxel
 * y en TypeScript para la lectura bajo el cursor— y esa duplicación solo es
 * aceptable mientras ambas den el mismo resultado. Si alguien toca una de las
 * dos, uno de los dos conjuntos de pruebas falla.
 */
describe('conversión UTM', () => {

  it('asigna la zona que corresponde a la longitud', () => {
    expect(zonaUtmDe(-180)).toBe(1);
    expect(zonaUtmDe(-78.0)).toBe(18);   // la zona 18 abarca [-78, -72)
    expect(zonaUtmDe(-75.0)).toBe(18);
    expect(zonaUtmDe(-73.7)).toBe(18);
    expect(zonaUtmDe(-72.1)).toBe(18);
    expect(zonaUtmDe(-72.0)).toBe(19);   // el límite superior ya es la siguiente
    expect(zonaUtmDe(180)).toBe(60);     // el borde pertenece a la última zona
  });

  it('proyecta un punto de Loreto a UTM 18S', () => {
    const utm = convertirAUtm(-73.7312, -4.9014);

    expect(utm.zona).toBe(18);
    expect(utm.hemisferioSur).toBe(true);
    expect(utm.designacion).toBe('18S');
    expect(utm.epsg).toBe(32718);
    expect(utm.norte).toBeGreaterThan(9_000_000);
    expect(utm.este).toBeGreaterThan(400_000);
    expect(utm.este).toBeLessThan(700_000);
  });

  it('sobre el meridiano central el este es exactamente el falso este', () => {
    const utm = convertirAUtm(-75.0, -5.0);

    expect(utm.zona).toBe(18);
    expect(utm.este).toBeCloseTo(500_000, 3);
  });

  it('en el hemisferio norte no aplica el falso norte', () => {
    const utm = convertirAUtm(-75.0, 5.0);

    expect(utm.hemisferioSur).toBe(false);
    expect(utm.designacion).toBe('18N');
    expect(utm.epsg).toBe(32618);
    expect(utm.norte).toBeLessThan(1_000_000);
  });
});

describe('formato de magnitudes', () => {

  it('expresa la distancia en metros por debajo del kilómetro', () => {
    expect(formatearDistancia(945.5)).toBe('945.50 m');
    expect(formatearDistancia(1500)).toBe('1.500 km');
  });

  it('expresa la superficie en hectáreas a partir de una hectárea', () => {
    // La hectárea es la unidad del dominio; por debajo se usan metros cuadrados
    // porque «0.02 ha» no es una cifra con la que se trabaje en campo.
    expect(formatearSuperficie(2500)).toBe('2500.00 m²');
    expect(formatearSuperficie(10_000)).toBe('1.0000 ha');
    expect(formatearSuperficie(42_350)).toBe('4.2350 ha');
  });
});
