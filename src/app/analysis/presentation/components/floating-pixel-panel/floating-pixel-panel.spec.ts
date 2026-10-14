import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideTestTranslations } from '../../../../../testing/translations';
import { PixelSample } from '../../../domain/model/pixel-sample.entity';
import { FloatingPixelPanel } from './floating-pixel-panel';

/**
 * Tests of the floating panel of raster values.
 *
 * <p>The rendered HTML is checked and not the internal state: what the requirement
 * asks for is that the user SEES the numbers. They run with the real translation
 * files, in English and in Spanish.
 */
describe('FloatingPixelPanel', () => {

  let fixture: ComponentFixture<FloatingPixelPanel>;

  const fullSample: PixelSample = {
    slug: 'upload-example',
    coordinate: {
      wgs84: { lon: -74.9976, lat: -9.9533 },
      utm: { zone: '18S', easting: 500263.07, northing: 8899750.82, epsg: 32718 },
    },
    noData: false,
    bands: [
      { name: 'BLUE_BAND', value: 127 },
      { name: 'RED_BAND', value: 6 },
      { name: 'ALPHA_BAND', value: 255 },
      { name: 'GREEN_BAND', value: 248 },
    ],
    color: { hex: '#06F87F', rgb: 'rgb(6, 248, 127)' },
    queriedAt: '2026-08-05T17:08:15.423Z',
  };

  async function create(language: 'en' | 'es' = 'en'): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [FloatingPixelPanel],
      providers: [provideTestTranslations(language)],
    }).compileComponents();

    fixture = TestBed.createComponent(FloatingPixelPanel);
  }

  function render(sample: PixelSample | null, state: 'loading' | 'ready' | 'error' = 'ready'): string {
    fixture.componentRef.setInput('sample', sample);
    fixture.componentRef.setInput('state', state);
    fixture.detectChanges();
    return fixture.nativeElement.textContent as string;
  }

  describe('in English', () => {
    beforeEach(() => create('en'));

    it('shows the numeric value of the four bands', () => {
      const text = render(fullSample);

      expect(text).toContain('Red');
      expect(text).toContain('6');
      expect(text).toContain('Green');
      expect(text).toContain('248');
      expect(text).toContain('Blue');
      expect(text).toContain('127');
      expect(text).toContain('Alpha');
      expect(text).toContain('255');
    });

    it('sorts the bands R, G, B, A even if they arrive unordered', () => {
      render(fullSample);

      const rows = fixture.nativeElement.querySelectorAll('.bands tbody tr th');
      const labels = Array.from(rows, (r) => (r as HTMLElement).textContent?.trim());

      expect(labels).toEqual(['Red', 'Green', 'Blue', 'Alpha']);
    });

    it('shows the HEX and the rgb() notation of the colour', () => {
      const text = render(fullSample);

      expect(text).toContain('#06F87F');
      expect(text).toContain('rgb(6, 248, 127)');
    });

    it('applies the real colour to the swatch', () => {
      render(fullSample);

      const swatch = fixture.nativeElement.querySelector('.color__swatch') as HTMLElement;
      expect(swatch).not.toBeNull();
      // The browser normalizes the hex to rgb() when reading the style.
      expect(swatch.style.backgroundColor).toBe('rgb(6, 248, 127)');
    });

    it('shows the UTM and geographic coordinates', () => {
      const text = render(fullSample);

      expect(text).toContain('-74.997600');
      expect(text).toContain('-9.953300');
      expect(text).toContain('18S');
      expect(text).toContain('EPSG:32718');
    });

    it('says «No data» when the backend marks noData', () => {
      const text = render({ ...fullSample, noData: true, bands: [], color: null });

      expect(text).toContain('No data');
      expect(text).toContain('outside the area covered');
    });

    /**
     * The case a black colour would disguise as a measurement: the pixel exists,
     * brings its four bands, but it is transparent. Without this notice, RGB(0,0,0)
     * would read as «real black».
     */
    it('says «No data» when ALPHA_BAND is 0, even if bands arrive', () => {
      const text = render({
        ...fullSample,
        noData: false,
        bands: [
          { name: 'RED_BAND', value: 0 },
          { name: 'GREEN_BAND', value: 0 },
          { name: 'BLUE_BAND', value: 0 },
          { name: 'ALPHA_BAND', value: 0 },
        ],
        color: { hex: '#000000', rgb: 'rgb(0, 0, 0)' },
      });

      expect(text).toContain('No data');
      expect(text).toContain('ALPHA_BAND = 0');
      // And the band table must not be painted as if it were a valid measurement.
      expect(fixture.nativeElement.querySelector('.bands')).toBeNull();
    });

    it('shows the loading state while GetFeatureInfo answers', () => {
      expect(render(null, 'loading')).toContain('Querying the raster');
    });

    it('shows the error state', () => {
      expect(render(null, 'error')).toContain('The pixel could not be queried');
    });
  });

  describe('in Spanish', () => {
    beforeEach(() => create('es'));

    it('labels the bands and the states in Spanish', () => {
      const text = render(fullSample);
      expect(text).toContain('Rojo');
      expect(text).toContain('Verde');
      expect(render(null, 'error')).toContain('No se pudo consultar el píxel');
    });

    it('writes the UTM metres as the reports do', () => {
      expect(render(fullSample)).toContain('500 263,07 E');
    });
  });
});
