import { describe, expect, it } from 'vitest';

import { Flight, canUploadReport, chatReady, isIndexing } from './flight.entity';

const FLIGHT: Flight = {
  flightId: 1,
  flightCode: 'parinari-z1-v4',
  zone: 'z1',
  version: 'v4',
  capturedOn: '2025-12-18',
  reportId: 'x',
  filename: 'datos_vuelo.json',
  indexStatus: 'READY',
  indexProgress: null,
  chatAvailable: true,
  palms: 90,
  photos: 16,
};

describe('availability of the chat about the report', () => {

  it('the server decides it: registered is not enough, it must be indexed', () => {
    expect(chatReady({ ...FLIGHT, indexStatus: 'INDEXING', chatAvailable: false })).toBe(false);
    expect(chatReady({ ...FLIGHT, indexStatus: 'READY', chatAvailable: true })).toBe(true);
  });

  it('without report or without flight there is no chat', () => {
    expect(chatReady({ ...FLIGHT, reportId: null, chatAvailable: false })).toBe(false);
    expect(chatReady(null)).toBe(false);
  });
});

describe('state of the report', () => {

  it('is indexing until the index is ready or failed', () => {
    expect(isIndexing({ ...FLIGHT, indexStatus: 'PENDING' })).toBe(true);
    expect(isIndexing(FLIGHT)).toBe(false);
    expect(isIndexing({ ...FLIGHT, indexStatus: 'FAILED' })).toBe(false);
    expect(isIndexing({ reportId: null, indexStatus: null })).toBe(false);
  });

  it('only one that could not be processed gives its place', () => {
    expect(canUploadReport([])).toBe(true);
    expect(canUploadReport([FLIGHT])).toBe(false);
    expect(canUploadReport([{ ...FLIGHT, indexStatus: 'INDEXING' }])).toBe(false);
    expect(canUploadReport([{ ...FLIGHT, indexStatus: 'FAILED' }])).toBe(true);
  });
});
