import { describe, expect, it } from 'vitest';

import { RestriccionesDeCarga } from './carga.model';
import { formatearTamano, validarArchivo, validarFirma } from './validacion-tiff';

/**
 * Los casos de firma son deliberadamente los mismos que los de
 * `SaneadoDeEntradaDeCargaTest` en el backend. La comprobación existe dos veces
 * —en TypeScript para no hacer esperar al usuario y en Java porque es la única
 * que cuenta— y esa duplicación solo es aceptable mientras ambas coincidan.
 */

const RESTRICCIONES: RestriccionesDeCarga = {
  tamanoMaximoBytes: 200 * 1024 * 1024,
  tamanoMaximoMb: 200,
  megapixelesMaximos: 800,
  extensionesPermitidas: ['.tif', '.tiff', '.kmz'],
  tiposMimePermitidos: [
    'image/tiff',
    'image/tif',
    'application/vnd.google-earth.kmz',
    'application/zip',
    'application/x-zip-compressed',
  ],
  maxCargasSimultaneas: 50,
};

function archivo(nombre: string, bytes: number[] | number, tipo = 'image/tiff'): File {
  const contenido = typeof bytes === 'number'
    ? new Uint8Array(bytes)
    : new Uint8Array(bytes);
  return new File([contenido], nombre, { type: tipo });
}

describe('validación previa al envío', () => {

  it('acepta .tif y .tiff sin distinguir mayúsculas', () => {
    expect(validarArchivo(archivo('vuelo.tif', 100), RESTRICCIONES).valido).toBe(true);
    expect(validarArchivo(archivo('vuelo.TIFF', 100), RESTRICCIONES).valido).toBe(true);
  });

  it('rechaza otra extensión con un mensaje que nombra el archivo', () => {
    const resultado = validarArchivo(archivo('documento.pdf', 100), RESTRICCIONES);

    expect(resultado.valido).toBe(false);
    expect(resultado.motivo).toBe('extension');
    expect(resultado.mensaje).toContain('documento.pdf');
    expect(resultado.mensaje).toContain('GeoTIFF');
  });

  it('rechaza un tipo MIME que contradice la extensión', () => {
    const resultado = validarArchivo(
      archivo('trampa.tif', 100, 'application/zip'), RESTRICCIONES);

    expect(resultado.valido).toBe(false);
    expect(resultado.motivo).toBe('tipo-mime');
  });

  it('acepta un tipo MIME vacío: para .tif muchos sistemas no lo informan', () => {
    expect(validarArchivo(archivo('vuelo.tif', 100, ''), RESTRICCIONES).valido).toBe(true);
  });

  it('rechaza un archivo vacío', () => {
    const resultado = validarArchivo(archivo('vacio.tif', 0), RESTRICCIONES);

    expect(resultado.valido).toBe(false);
    expect(resultado.motivo).toBe('vacio');
  });

  it('rechaza por tamaño indicando el real y el permitido', () => {
    const grande = new File([new Uint8Array(10)], 'enorme.tif', { type: 'image/tiff' });
    Object.defineProperty(grande, 'size', { value: 300 * 1024 * 1024 });

    const resultado = validarArchivo(grande, RESTRICCIONES);

    expect(resultado.valido).toBe(false);
    expect(resultado.motivo).toBe('demasiado-grande');
    expect(resultado.mensaje).toContain('300.0 MB');
    expect(resultado.mensaje).toContain('200 MB');
  });
});

describe('firma del contenido', () => {

  it('reconoce las cuatro variantes de TIFF, incluido BigTIFF', async () => {
    const variantes = [
      [0x49, 0x49, 0x2a, 0x00],
      [0x4d, 0x4d, 0x00, 0x2a],
      [0x49, 0x49, 0x2b, 0x00],
      [0x4d, 0x4d, 0x00, 0x2b],
    ];

    for (const firma of variantes) {
      const resultado = await validarFirma(archivo('v.tif', [...firma, 1, 2, 3]));
      expect(resultado.valido).toBe(true);
    }
  });

  it('detecta un archivo de otro tipo renombrado a .tif', async () => {
    // PK\x03\x04 es un ZIP; también lo son un .docx y un .xlsx.
    const resultado = await validarFirma(archivo('trampa.tif', [0x50, 0x4b, 0x03, 0x04]));

    expect(resultado.valido).toBe(false);
    expect(resultado.motivo).toBe('ilegible');
  });

  it('detecta un archivo truncado', async () => {
    const resultado = await validarFirma(archivo('truncado.tif', [0x49, 0x49]));

    expect(resultado.valido).toBe(false);
    expect(resultado.motivo).toBe('vacio');
  });

  it('rechaza el orden de bytes correcto con un número mágico erróneo', async () => {
    const resultado = await validarFirma(archivo('casi.tif', [0x49, 0x49, 0x29, 0x00]));

    expect(resultado.valido).toBe(false);
  });
});

describe('formato de tamaño', () => {

  it('escala la unidad según la magnitud', () => {
    expect(formatearTamano(512)).toBe('512 B');
    expect(formatearTamano(2048)).toBe('2 KB');
    expect(formatearTamano(5 * 1024 * 1024)).toBe('5.0 MB');
    expect(formatearTamano(3 * 1024 * 1024 * 1024)).toBe('3.00 GB');
  });
});

/**
 * El KMZ comparte todo el camino con el GeoTIFF salvo una cosa: qué firma se le
 * exige. Eso es justo lo que no puede relajarse, porque un KMZ es un ZIP y
 * aceptar «cualquiera de las dos firmas» dejaría pasar un ZIP renombrado a .tif,
 * que es el caso que esta validación existe para detectar.
 */
describe('KMZ', () => {

  const PK = [0x50, 0x4b, 0x03, 0x04];
  const TIFF = [0x49, 0x49, 0x2a, 0x00];

  it('acepta .kmz sin distinguir mayúsculas', () => {
    expect(validarArchivo(archivo('mosaico.kmz', 100, ''), RESTRICCIONES).valido).toBe(true);
    expect(validarArchivo(archivo('mosaico.KMZ', 100, ''), RESTRICCIONES).valido).toBe(true);
  });

  it('acepta los tipos MIME con los que los navegadores declaran un KMZ', () => {
    for (const tipo of ['application/vnd.google-earth.kmz', 'application/zip', '']) {
      expect(validarArchivo(archivo('m.kmz', 100, tipo), RESTRICCIONES).valido).toBe(true);
    }
  });

  it('el tipo MIME se contrasta con el formato de la extensión, no con toda la lista', () => {
    // application/zip es válido para un .kmz y no para un .tif, aunque el
    // servidor admita ambos tipos.
    expect(validarArchivo(archivo('m.kmz', 100, 'application/zip'), RESTRICCIONES).valido)
      .toBe(true);

    const resultado = validarArchivo(archivo('trampa.tif', 100, 'application/zip'), RESTRICCIONES);
    expect(resultado.valido).toBe(false);
    expect(resultado.motivo).toBe('tipo-mime');
  });

  it('reconoce la firma ZIP de un KMZ', async () => {
    const resultado = await validarFirma(archivo('m.kmz', [...PK, 1, 2, 3], ''));
    expect(resultado.valido).toBe(true);
  });

  it('detecta un TIFF renombrado a .kmz', async () => {
    const resultado = await validarFirma(archivo('trampa.kmz', [...TIFF, 1, 2], ''));

    expect(resultado.valido).toBe(false);
    expect(resultado.motivo).toBe('ilegible');
    expect(resultado.mensaje).toContain('KMZ');
  });

  it('sigue detectando un ZIP renombrado a .tif: la firma se elige por extensión', async () => {
    const resultado = await validarFirma(archivo('trampa.tif', [...PK, 1, 2]));

    expect(resultado.valido).toBe(false);
    expect(resultado.motivo).toBe('ilegible');
    expect(resultado.mensaje).toContain('GeoTIFF');
  });
});
