import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INDEX_POLL_MS } from '../../../../reports/domain/model/flight.entity';
import { ProjectFiles } from './project-files';

const flight = (indexStatus: string | null) => ({
  flightId: 1, flightCode: 'z1-v4', reportId: indexStatus && 'x', indexStatus, chatAvailable: indexStatus === 'READY',
  filename: 'datos_vuelo.json', palms: 90, photos: 16, capturedOn: null,
});

describe('ProjectFiles: uploading the report later', () => {
  let fixture: ComponentFixture<ProjectFiles>;
  let http: HttpTestingController;
  const offered = () => !!fixture.nativeElement.querySelector('app-report-upload');
  const flights = () => http.expectOne((r) => r.url.endsWith('/projects/7/flights'));

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ProjectFiles],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideTranslateService()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ProjectFiles);
    fixture.componentRef.setInput('projectId', 7);
    fixture.componentRef.setInput('show', 'report');
    fixture.detectChanges();
  });
  afterEach(() => vi.useRealTimers());

  it('offers it without flights, and with flights that have no report', () => {
    flights().flush([]);
    fixture.detectChanges();
    expect(offered()).toBe(true);

    fixture.componentInstance['onChanged']();
    flights().flush([flight(null)]);
    fixture.detectChanges();
    expect(offered()).toBe(true);
  });

  it('does not offer it once there is a report', () => {
    flights().flush([flight('READY')]);
    fixture.detectChanges();
    expect(offered()).toBe(false);
    expect(fixture.nativeElement.querySelector('.report__count').textContent).toContain('90');
  });

  it('offers asking only when the chat is ready', () => {
    const asked = vi.fn();
    fixture.componentInstance.openChat.subscribe(asked);
    flights().flush([flight('FAILED')]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.report__chat .btn')).toBeNull();

    fixture.componentInstance['onChanged']();
    flights().flush([flight('READY')]);
    fixture.detectChanges();
    fixture.nativeElement.querySelector('.report__chat .btn').click();
    expect(asked).toHaveBeenCalledOnce();
  });

  it('offers it again when the report could not be processed', () => {
    flights().flush([flight('FAILED')]);
    fixture.detectChanges();
    expect(offered()).toBe(true);
  });

  it('does not offer it when the server could not say whether there is one', () => {
    flights().flush(null, { status: 500, statusText: 'Error' });
    fixture.detectChanges();
    expect(offered()).toBe(false);
  });

  it('asks again while the server indexes the report, and stops when it is ready', () => {
    vi.useFakeTimers();
    flights().flush([{ ...flight('INDEXING'), indexProgress: 46 }]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-index-progress').textContent).toContain('46 %');
    vi.advanceTimersByTime(INDEX_POLL_MS);
    flights().flush([flight('READY')]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-index-progress')).toBeNull();
    vi.advanceTimersByTime(60000);
    http.verify();
  });

  it('deletes the report only after confirming, and then offers uploading another', () => {
    flights().flush([flight('READY')]);
    fixture.detectChanges();
    fixture.nativeElement.querySelector('.report__delete').click();
    http.expectNone((r) => r.method === 'DELETE');

    fixture.componentInstance['confirmDelete']();
    const request = http.expectOne((r) => r.method === 'DELETE');
    expect(request.request.url).toMatch(/\/projects\/7\/flights\/1\/report$/);
    request.flush(null, { status: 204, statusText: 'No Content' });
    flights().flush([]);
    fixture.detectChanges();
    expect(offered()).toBe(true);
  });

  it('deletes the KML and then offers uploading another', () => {
    flights().flush([]);
    fixture.componentRef.setInput('show', 'kml');
    fixture.detectChanges();
    const layers = () => http.expectOne((r) => r.method === 'GET' && r.url.endsWith('/projects/7/vector-layers'));
    layers().flush([{ slug: 'vector-a', title: 'palmeras', featureCount: 1 }]);
    http.expectOne((r) => r.url.endsWith('.geojson')).flush({ features: [] });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.upload')).toBeNull();

    fixture.nativeElement.querySelector('.delete-link').click();
    fixture.componentInstance['confirmDelete']();
    http.expectOne((r) => r.method === 'DELETE' && r.url.endsWith('/vector-layers/vector-a')).flush(null);
    layers().flush([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.upload')).not.toBeNull();
  });
});
