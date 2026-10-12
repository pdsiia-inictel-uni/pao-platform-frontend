import { describe, expect, it } from 'vitest';

import { cifra } from '../../proyectos/presentation/previa-reporte.component';
import { Vuelo, chatListo } from './vuelo.model';

const VUELO: Vuelo = {
  flightId: 1,
  flightCode: 'parinari-z1-v4',
  zone: 'z1',
  version: 'v4',
  captureDate: '2025-12-18',
  reportStatus: 'READY',
  reportId: 'x',
};

describe('disponibilidad del chat sobre el PDF', () => {

  it('lo decide el servidor: extraído no basta, tiene que estar indexado', () => {
    expect(chatListo({ ...VUELO, indexStatus: 'INDEXING', chatDisponible: false })).toBe(false);
    expect(chatListo({ ...VUELO, indexStatus: 'READY', chatDisponible: true })).toBe(true);
  });

  it('sin reporte o sin vuelo no hay chat', () => {
    expect(chatListo({ ...VUELO, reportStatus: null })).toBe(false);
    expect(chatListo(null)).toBe(false);
  });
});

describe('cifras de la vista previa', () => {

  it('usa el formato del propio reporte', () => {
    expect(cifra('77288.57')).toBe('77 288,57');
    expect(cifra('2576')).toBe('2 576');
    expect(cifra('24.39')).toBe('24,39');
  });

  it('no toca los textos ni inventa un valor donde no lo hay', () => {
    expect(cifra('GPU NVIDIA / CUDA')).toBe('GPU NVIDIA / CUDA');
    expect(cifra(null)).toBe('—');
  });
});
