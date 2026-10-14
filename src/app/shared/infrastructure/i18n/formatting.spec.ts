import { describe, expect, it } from 'vitest';

import { formatDate, formatFigure, formatNumber } from './formatting';
import { supportedLanguage } from './language';

describe('figures of the report', () => {

  it('in Spanish use the format of the report itself', () => {
    expect(formatFigure('77288.57', 'es')).toBe('77 288,57');
    expect(formatFigure('2576', 'es')).toBe('2 576');
    expect(formatFigure('24.39', 'es')).toBe('24,39');
    expect(formatFigure('1.0100', 'es')).toBe('1,0100');
  });

  it('in English use the English notation', () => {
    expect(formatFigure('77288.57', 'en')).toBe('77,288.57');
    expect(formatFigure('2576', 'en')).toBe('2,576');
  });

  it('do not touch texts nor invent a value where there is none', () => {
    expect(formatFigure('GPU NVIDIA / CUDA', 'es')).toBe('GPU NVIDIA / CUDA');
    expect(formatFigure(null, 'en')).toBe('—');
  });

  it('keep the sign', () => {
    expect(formatNumber(-4614.531, 'es', 3)).toBe('-4 614,531');
  });
});

describe('dates and languages', () => {

  it('writes a date without a time zone shift', () => {
    expect(formatDate('2025-12-18', 'en')).toContain('2025');
    expect(formatDate('2025-12-18', 'es')).toContain('18');
    expect(formatDate(null, 'es')).toBe('—');
  });

  it('only accepts the languages of the interface', () => {
    expect(supportedLanguage('es-PE')).toBe('es');
    expect(supportedLanguage('en-GB')).toBe('en');
    expect(supportedLanguage('fr')).toBe('en');
    expect(supportedLanguage(null)).toBe('en');
  });
});
