import { describe, expect, it } from 'vitest';

import { LEYENDA, colorDeEstado, colorPorCobertura } from './capa-resultados.factory';

/**
 * El color de un punto es la única vía por la que este visor comunica un fallo
 * de procesamiento. Si esa correspondencia se rompe, no se rompe nada visible:
 * el mapa sigue pintándose y muestra algo distinto de lo que ocurrió.
 */
describe('color de los resultados por imagen', () => {

  it('el fallo NUNCA comparte color con un valor de cobertura', () => {
    // La comprobación de fondo de todo el diseño de la escala. Si algún día se
    // añadiera un tramo rojo «porque queda bien en el degradado», el punto de
    // mayor cobertura del vuelo —el mejor dato que hay— se leería como un error.
    const escala = new Set(LEYENDA.cobertura.map((t) => t.color));
    expect(escala.has(LEYENDA.fallo)).toBe(false);
    expect(escala.has(LEYENDA.pendiente)).toBe(false);
    expect(LEYENDA.fallo).not.toBe(LEYENDA.pendiente);
  });

  it('una imagen en FALLO es roja, sin mirar la cobertura', () => {
    expect(colorDeEstado('FALLO', null)).toBe(LEYENDA.fallo);
    // Aunque llegara un valor —no debería—, el estado manda: es el dato fiable.
    expect(colorDeEstado('FALLO', 63.63)).toBe(LEYENDA.fallo);
    expect(colorDeEstado('FALLO', 0)).toBe(LEYENDA.fallo);
  });

  it('una imagen PENDIENTE se distingue de una fallida', () => {
    expect(colorDeEstado('PENDIENTE', null)).toBe(LEYENDA.pendiente);
  });

  it('un OK sin cobertura no toma un color de la escala', () => {
    // No debería ocurrir —el esquema lo impide—, pero si ocurriera, elegir el
    // primer tramo lo pintaría como «cobertura muy baja», que es una lectura
    // falsa. Mejor marcarlo como indeterminado.
    expect(colorDeEstado('OK', null)).toBe(LEYENDA.pendiente);
  });

  it('la escala de cobertura es monótona y cubre 0-100', () => {
    const colores = [0, 4.9, 5, 9.9, 10, 19.9, 20, 34.9, 35, 54.9, 55, 100]
      .map(colorPorCobertura);
    expect(colores.every((c) => typeof c === 'string' && c.startsWith('#'))).toBe(true);

    // Los límites de tramo cambian de color; dentro de un tramo, no.
    expect(colorPorCobertura(4.9)).toBe(colorPorCobertura(0));
    expect(colorPorCobertura(5)).not.toBe(colorPorCobertura(4.9));
    expect(colorPorCobertura(100)).toBe(colorPorCobertura(55));
  });

  it('los valores reales del fixture caen donde deben', () => {
    // Índice 0: 8,36 % — cobertura baja.
    // Índice 162: 63,63 % — la más alta del vuelo.
    expect(colorPorCobertura(8.36)).not.toBe(colorPorCobertura(63.63));
    expect(colorDeEstado('OK', 63.63)).toBe(LEYENDA.cobertura.at(-1)!.color);
  });

  it('la leyenda no deja huecos entre tramos', () => {
    // Un hueco significaría que hay coberturas sin color declarado en la
    // leyenda, y el usuario vería en el mapa un color que la leyenda no explica.
    LEYENDA.cobertura.forEach((tramo, i) => {
      if (i === 0) {
        expect(tramo.desde).toBe(0);
        return;
      }
      expect(tramo.desde).toBe(LEYENDA.cobertura[i - 1].hasta);
    });
    expect(LEYENDA.cobertura.at(-1)!.hasta).toBeNull();
  });
});
