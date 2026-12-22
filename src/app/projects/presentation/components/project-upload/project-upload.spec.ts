import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { describe, expect, it } from 'vitest';

import { ProjectUpload, UploadFiles } from './project-upload';

function setUp() {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideTranslateService()] });
  const fixture = TestBed.createComponent(ProjectUpload);
  const sent: UploadFiles[] = [];
  fixture.componentInstance.upload.subscribe((files) => sent.push(files));
  fixture.detectChanges();
  const host = fixture.nativeElement as HTMLElement;
  const choose = (name: string, accept = '.kml'): void => {
    const input = host.querySelector<HTMLInputElement>(`input[accept="${accept}"]`)!;
    Object.defineProperty(input, 'files', { value: [new File(['x'], name)], configurable: true });
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  return { fixture, host, sent, choose };
}

describe('upload of files to a project', () => {
  it.each(['palmas.kmz', 'orto.tif', 'orto.TIFF'])('refuses %s: only KML layers', (name) => {
    const { host, choose } = setUp();
    choose(name);
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('upload.layer-format');
    expect(host.querySelector<HTMLButtonElement>('.btn--primary')!.disabled).toBe(true);
  });

  it('refuses as report anything but the JSON of Telepalma', () => {
    const { host, choose } = setUp();
    choose('palmeras.kml', 'application/json,.json');
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('upload.report-must-be-json');
  });

  it('sends the report', () => {
    const { host, sent, choose } = setUp();
    choose('datos_vuelo.json', 'application/json,.json');
    host.querySelector<HTMLButtonElement>('.btn--primary')!.click();
    expect(sent.map((f) => [f.layer, f.report?.name])).toEqual([[null, 'datos_vuelo.json']]);
  });

  it('sends a KML', () => {
    const { host, sent, choose } = setUp();
    choose('palmeras.kml');
    host.querySelector<HTMLButtonElement>('.btn--primary')!.click();
    expect(sent.map((f) => [f.layer?.name, f.report])).toEqual([['palmeras.kml', null]]);
  });

  it('no longer offers a KML when the project has one', () => {
    const { fixture, host } = setUp();
    fixture.componentRef.setInput('kmlAllowed', false);
    fixture.detectChanges();
    expect(host.querySelectorAll('input[type="file"]').length).toBe(1);
  });
});
