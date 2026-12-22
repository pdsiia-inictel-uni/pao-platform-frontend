import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { Icon } from '../../../../shared/presentation/components/icon/icon';
import { MAX_REPORT_MB, reportFileProblem } from '../../../domain/model/report-file';

/** Which files an upload carries. */
export interface UploadFiles {
  readonly report: File | null;
  readonly layer: File | null;
}

/** The same cap the server applies; here only to warn before uploading. */
const MAX_LAYER_MB = 25;

/** Upload of files to the open project: its flight report and its KML layer. */
@Component({
  selector: 'app-project-upload',
  imports: [Icon, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <details class="panel-section upload" [open]="open()">
      <summary class="upload__summary">
        <h2 class="panel-section__title">{{ 'upload.title' | translate }}</h2>
        <app-icon class="upload__arrow" name="chevron_right" />
      </summary>

      <p class="panel-text">{{ 'upload.intro' | translate }}</p>

      <ul class="files">
        @if (reportAllowed()) {
        <li class="file" [class.file--chosen]="!!report()">
          <app-icon class="file__icon" [name]="report() ? 'check_circle' : 'upload_file'" />
          <span class="file__text">
            <span class="file__type">{{ 'upload.report' | translate }}</span>
            <span class="file__name" [title]="report()?.name ?? ''">
              {{ report()?.name ?? ('upload.none-chosen' | translate) }}
            </span>
          </span>
          @if (report()) {
            <button type="button" class="btn-icon" [disabled]="uploading()" (click)="report.set(null)">
              <app-icon name="close" [label]="'upload.remove-report' | translate" />
            </button>
          } @else {
            <label class="btn btn--soft btn--compact">
              {{ 'upload.choose' | translate }}
              <input class="visually-hidden" type="file" accept="application/json,.json"
                     [disabled]="uploading()" (change)="choose('report', $event)" />
            </label>
          }
        </li>
        }

        @if (kmlAllowed()) {
        <li class="file" [class.file--chosen]="!!layer()">
          <app-icon class="file__icon" [name]="layer() ? 'check_circle' : 'layers'" />
          <span class="file__text">
            <span class="file__type">{{ 'upload.layer' | translate }}</span>
            <span class="file__name" [title]="layer()?.name ?? ''">
              {{ layer()?.name ?? ('upload.none-chosen' | translate) }}
            </span>
          </span>
          @if (layer()) {
            <button type="button" class="btn-icon" [disabled]="uploading()" (click)="layer.set(null)">
              <app-icon name="close" [label]="'upload.remove-layer' | translate" />
            </button>
          } @else {
            <label class="btn btn--soft btn--compact">
              {{ 'upload.choose' | translate }}
              <input class="visually-hidden" type="file" accept=".kml"
                     [disabled]="uploading()" (change)="choose('layer', $event)" />
            </label>
          }
        </li>
        }
      </ul>

      @if (error(); as message) {
        <p class="error" role="alert">
          <app-icon name="error_outline" />
          {{ message }}
        </p>
      }

      <button type="button" class="btn btn--primary btn--block"
              [disabled]="uploading() || (!report() && !layer())"
              (click)="send()">
        <app-icon [name]="uploading() ? 'hourglass_empty' : 'upload_file'" />
        {{ (uploading() ? 'upload.uploading' : 'upload.submit') | translate }}
      </button>
    </details>
  `,
  styles: `
    .upload__summary {
      display: flex;
      align-items: center;
      gap: 8px;
      min-height: 30px;
      list-style: none;
      cursor: pointer;
    }

    .upload__summary::-webkit-details-marker { display: none; }

    .upload__arrow {
      margin-left: auto;
      font-size: var(--texto-lg);
      color: var(--muted);
      transition: transform var(--transition);
    }

    .upload[open] .upload__arrow { transform: rotate(90deg); }
    .upload[open] .upload__summary { margin-bottom: 8px; }

    .files {
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin: 12px 0;
      padding: 0;
    }

    .file {
      display: grid;
      grid-template-columns: 20px minmax(0, 1fr) auto;
      align-items: center;
      gap: 10px;
      padding: 8px 8px 8px 10px;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: var(--radius-sm);
      transition: border-color var(--transition), background var(--transition);
    }

    .file--chosen {
      background: var(--success-bg);
      border-color: rgba(22, 163, 74, 0.4);
    }

    .file__icon { font-size: 18px; color: var(--muted); }
    .file--chosen .file__icon { color: var(--success); }

    .file__text { display: flex; flex-direction: column; min-width: 0; }

    .file__type {
      font-size: var(--texto-sm);
      font-weight: var(--peso-seminegrita);
      line-height: 1.3;
      color: var(--ink);
    }

    .file__name {
      overflow: hidden;
      font-size: var(--texto-xs);
      line-height: 1.4;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: var(--muted);
    }

    .file--chosen .file__name { color: var(--ink-secondary); }

    .error {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      margin: 0 0 12px;
      padding: 8px 10px;
      font-size: var(--texto-xs);
      line-height: 1.45;
      color: var(--danger);
      background: var(--danger-bg);
      border-radius: var(--radius-sm);
    }

    .error app-icon { flex-shrink: 0; margin-top: 1px; font-size: 16px; }
  `,
})
export class ProjectUpload {
  private readonly translate = inject(TranslateService);

  readonly uploading = input(false);
  /** Open from the start: the viewer opens it when the project has nothing yet. */
  readonly open = input(false);

  /** One report and one KML per project: what it already has is no longer offered. */
  readonly reportAllowed = input(true);
  readonly kmlAllowed = input(true);

  readonly upload = output<UploadFiles>();

  protected readonly report = signal<File | null>(null);
  protected readonly layer = signal<File | null>(null);
  protected readonly error = signal<string | null>(null);

  protected choose(which: 'report' | 'layer', event: Event): void {
    const field = event.target as HTMLInputElement;
    const file = field.files?.[0] ?? null;
    field.value = '';

    if (file && this.reject(which, file)) {
      return;
    }
    this.error.set(null);

    if (which === 'report') {
      this.report.set(file);
      return;
    }
    this.layer.set(file);
  }

  private reject(which: 'report' | 'layer', file: File): boolean {
    const isReport = which === 'report';
    const max = isReport ? MAX_REPORT_MB : MAX_LAYER_MB;
    const wrongType = isReport ? reportFileProblem(file) === 'not-json' : !file.name.toLowerCase().endsWith('.kml');
    if (wrongType) {
      this.error.set(this.translate.instant(isReport ? 'upload.report-must-be-json' : 'upload.layer-format'));
      return true;
    }
    if (file.size > max * 1024 * 1024) {
      this.error.set(this.translate.instant('upload.too-large', { name: file.name, max }));
      return true;
    }
    return false;
  }

  protected send(): void {
    const report = this.report();
    const layer = this.layer();
    if (!report && !layer) {
      return;
    }
    this.upload.emit({ report, layer });
    this.report.set(null);
    this.layer.set(null);
    this.error.set(null);
  }
}
