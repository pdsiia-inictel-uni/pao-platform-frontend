import { describe, expect, it } from 'vitest';

import { Flight, chatReady } from './flight.entity';

const FLIGHT: Flight = {
  flightId: 1,
  flightCode: 'parinari-z1-v4',
  zone: 'z1',
  version: 'v4',
  capturedOn: '2025-12-18',
  reportStatus: 'READY',
  reportId: 'x',
};

describe('availability of the chat about the PDF', () => {

  it('the server decides it: extracted is not enough, it must be indexed', () => {
    expect(chatReady({ ...FLIGHT, indexStatus: 'INDEXING', chatAvailable: false })).toBe(false);
    expect(chatReady({ ...FLIGHT, indexStatus: 'READY', chatAvailable: true })).toBe(true);
  });

  it('without report or without flight there is no chat', () => {
    expect(chatReady({ ...FLIGHT, reportStatus: null })).toBe(false);
    expect(chatReady(null)).toBe(false);
  });
});
