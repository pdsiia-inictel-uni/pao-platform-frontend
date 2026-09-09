import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { PanelPixelFlotanteComponent } from './panel-pixel-flotante.component';
import { MuestraPixel } from '../../domain/muestra-pixel.model';

/**
 * Pruebas del panel flotante de valores ráster.
 *
 * <p>Existen por un fallo real: el panel no llegaba a mostrarse porque la
 * referencia de plantilla del visor se leía sin `{ read: ElementRef }`, y con
 * ello nunca se creaba el `ol/Overlay`. Ese fallo concreto vive en el visor y no
 * aquí, pero dejó claro que la parte que de verdad importa —que los cuatro
 * valores de banda acaben en el DOM— no tenía ninguna red que la sostuviera.
 *
 * <p>Se comprueba el HTML renderizado y no el estado interno: lo que el
 * requisito pide es que el usuario VEA los números.
 */
describe('PanelPixelFlotanteComponent', () => {

  let fixture: ComponentFixture<PanelPixelFlotanteComponent>;

  const muestraCompleta: MuestraPixel = {
    slug: 'carga-ejemplo',
    coordenada: {
      wgs84: { lon: -74.9976, lat: -9.9533 },
      utm: { zona: '18S', este: 500263.07, norte: 8899750.82, epsg: 32718 },
    },
    sinDato: false,
    bandas: [
      { nombre: 'BLUE_BAND', valor: 127 },
      { nombre: 'RED_BAND', valor: 6 },
      { nombre: 'ALPHA_BAND', valor: 255 },
      { nombre: 'GREEN_BAND', valor: 248 },
    ],
    color: { hex: '#06F87F', rgb: 'rgb(6, 248, 127)' },
    consultadoEn: '2026-08-05T17:08:15.423Z',
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PanelPixelFlotanteComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(PanelPixelFlotanteComponent);
  });

  function pintar(muestra: MuestraPixel | null, estado: 'cargando' | 'listo' | 'error' = 'listo'): string {
    fixture.componentRef.setInput('muestra', muestra);
    fixture.componentRef.setInput('estado', estado);
    fixture.detectChanges();
    return fixture.nativeElement.textContent as string;
  }

  it('muestra el valor numérico de las cuatro bandas', () => {
    const texto = pintar(muestraCompleta);

    expect(texto).toContain('Rojo');
    expect(texto).toContain('6');
    expect(texto).toContain('Verde');
    expect(texto).toContain('248');
    expect(texto).toContain('Azul');
    expect(texto).toContain('127');
    expect(texto).toContain('Alfa');
    expect(texto).toContain('255');
  });

  it('ordena las bandas R, G, B, A aunque lleguen desordenadas', () => {
    pintar(muestraCompleta);

    const filas = fixture.nativeElement.querySelectorAll('.bandas tbody tr th');
    const etiquetas = Array.from(filas, (f) => (f as HTMLElement).textContent?.trim());

    expect(etiquetas).toEqual(['Rojo', 'Verde', 'Azul', 'Alfa']);
  });

  it('muestra el HEX y la notación rgb() del color', () => {
    const texto = pintar(muestraCompleta);

    expect(texto).toContain('#06F87F');
    expect(texto).toContain('rgb(6, 248, 127)');
  });

  it('aplica el color real al bloque de muestra', () => {
    pintar(muestraCompleta);

    const bloque = fixture.nativeElement.querySelector('.color__muestra') as HTMLElement;
    expect(bloque).not.toBeNull();
    // El navegador normaliza el hexadecimal a rgb() al leer el estilo.
    expect(bloque.style.backgroundColor).toBe('rgb(6, 248, 127)');
  });

  it('muestra las coordenadas UTM y geográficas', () => {
    const texto = pintar(muestraCompleta);

    expect(texto).toContain('-74.997600');
    expect(texto).toContain('-9.953300');
    expect(texto).toContain('18S');
    expect(texto).toContain('EPSG:32718');
  });

  it('dice «Sin dato» cuando el backend marca sinDato', () => {
    const texto = pintar({ ...muestraCompleta, sinDato: true, bandas: [], color: null });

    expect(texto).toContain('Sin dato');
    expect(texto).toContain('fuera del área cubierta');
  });

  /**
   * El caso que un color negro disfrazaría de medición: el píxel existe, trae
   * sus cuatro bandas, pero es transparente. Sin este aviso, RGB(0,0,0) se
   * leería como «negro real».
   */
  it('dice «Sin dato» cuando ALPHA_BAND es 0, aunque vengan bandas', () => {
    const texto = pintar({
      ...muestraCompleta,
      sinDato: false,
      bandas: [
        { nombre: 'RED_BAND', valor: 0 },
        { nombre: 'GREEN_BAND', valor: 0 },
        { nombre: 'BLUE_BAND', valor: 0 },
        { nombre: 'ALPHA_BAND', valor: 0 },
      ],
      color: { hex: '#000000', rgb: 'rgb(0, 0, 0)' },
    });

    expect(texto).toContain('Sin dato');
    expect(texto).toContain('ALPHA_BAND = 0');
    // Y no debe pintarse la tabla de bandas como si fuera una medición válida.
    expect(fixture.nativeElement.querySelector('.bandas')).toBeNull();
  });

  it('muestra el estado de carga mientras responde GetFeatureInfo', () => {
    const texto = pintar(null, 'cargando');

    expect(texto).toContain('Consultando el ráster');
  });

  it('muestra el estado de error en español', () => {
    const texto = pintar(null, 'error');

    expect(texto).toContain('No se pudo consultar el píxel');
  });
});
