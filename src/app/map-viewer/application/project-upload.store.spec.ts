import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ToastStore } from '../../shared/application/toast.store';
import { ProjectUploadStore } from './project-upload.store';

describe('ProjectUploadStore', () => {
  let store: ProjectUploadStore;
  let http: HttpTestingController;
  const uploaded = vi.fn();
  const report = new File(['{}'], 'datos_vuelo.json');
  const preview = () => http.expectOne((r) => r.url.endsWith('/projects/7/reports/previews'));
  const upload = () => http.expectOne((r) => r.url.endsWith('/projects/7/uploads'));

  beforeEach(() => {
    uploaded.mockClear();
    TestBed.configureTestingModule({
      providers: [ProjectUploadStore, provideHttpClient(), provideHttpClientTesting(), provideTranslateService()],
    });
    store = TestBed.inject(ProjectUploadStore);
    http = TestBed.inject(HttpTestingController);
    store.uploaded$.subscribe(uploaded);
  });

  it('registers a report only after it is reviewed and confirmed', () => {
    store.previewReport(7, report);
    preview().flush({});
    expect(store.pending()?.file).toBe(report);
    http.expectNone((r) => r.url.endsWith('/uploads'));

    store.confirmReport(7);
    upload().flush({ notes: [], layer: null });
    expect(store.pending()).toBeNull();
    expect(uploaded).toHaveBeenCalledOnce();
  });

  it('does not send a file of another format', () => {
    store.previewReport(7, new File(['x'], 'informe.pdf'));
    http.expectNone(() => true);
    expect(TestBed.inject(ToastStore).toasts()).toHaveLength(1);
  });

  it('keeps the report under review when registering it fails', () => {
    store.previewReport(7, report);
    preview().flush({});
    store.confirmReport(7);
    upload().flush({ message: 'no' }, { status: 422, statusText: 'x' });
    expect(store.pending()?.file).toBe(report);
    expect(store.confirming()).toBe(false);
    expect(uploaded).not.toHaveBeenCalled();
  });
});
