import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Project } from '../../../../projects/domain/model/project.entity';
import { INDEX_POLL_MS } from '../../../../reports/domain/model/flight.entity';
import { GREETING_MS, MapViewer } from './map-viewer';

const flight = (indexStatus: string, indexProgress: number | null = null) => ({
  flightId: 1, flightCode: 'z1-v4', reportId: 'x', indexStatus, indexProgress,
  chatAvailable: indexStatus === 'READY',
});

/** Publishing opens the viewer while the server still indexes: the page must not need a reload. */
describe('MapViewer: a report still being indexed', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('follows it until the chat is ready, and then stops asking', () => {
    vi.useFakeTimers();
    // The test browser does not have it and OpenLayers asks for it.
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
    TestBed.configureTestingModule({
      imports: [MapViewer],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), provideTranslateService()],
    });
    const http = TestBed.inject(HttpTestingController);
    const viewer = TestBed.createComponent(MapViewer).componentInstance;
    const flights = () => http.expectOne((r) => r.url.endsWith('/projects/7/flights'));

    viewer['openProject']({ id: 7, name: 'P', canEdit: true, flights: 1, vectorLayers: 1 } as unknown as Project);
    flights().flush([flight('INDEXING', 46)]);
    http.match((r) => r.url.endsWith('/projects/7/summary'));
    expect(viewer['flights']()[0].indexProgress).toBe(46);

    vi.advanceTimersByTime(INDEX_POLL_MS);
    flights().flush([flight('READY')]);
    expect(viewer['flights']()[0].chatAvailable).toBe(true);
    http.expectOne((r) => r.url.endsWith('/projects/7/summary')); // the chat button wakes up

    TestBed.tick();
    expect(viewer['greeting']()).toBe(true);
    vi.advanceTimersByTime(GREETING_MS);
    expect(viewer['greeting']()).toBe(false);

    vi.advanceTimersByTime(60_000);
    http.expectNone((r) => r.url.endsWith('/projects/7/flights'));
  });
});
