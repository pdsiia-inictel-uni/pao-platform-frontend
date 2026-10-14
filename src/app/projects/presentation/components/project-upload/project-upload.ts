import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { ProductType } from '../../../../catalog/domain/model/raster-layer.entity';
import { Icon } from '../../../../shared/presentation/components/icon/icon';
import { PRODUCT_ICONS } from '../layer-selector/layer-selector';

/** Which files an upload carries, and what the layer represents. */
export interface UploadFiles {
  readonly report: File | null;
  readonly layer: File | null;
  readonly type: ProductType;
}

/**
 * The four products that reach the geoportal.
 *
 * <p>`pattern` only SUGGESTS the type from the file name —an «NDVI_parinari.tif»
 * is almost always an index—. It suggests, it does not decide: whoever exports
 * writes the name, and a wrong type changes how the layer is painted.
 */
const TYPES: readonly { readonly type: ProductType; readonly pattern: RegExp }[] = [
  { type: 'ORTHOMOSAIC', pattern: /orto|ortho|mosaic|rgb|dron|drone/i },
  { type: 'VEGETATION_INDEX', pattern: /ndvi|ndre|gndvi|savi|evi|[ií]ndice|index|vegeta/i },
  { type: 'HEATMAP', pattern: /heat|calor|densidad|density|cobertura|coverage/i },
  { type: 'SATELLITE_IMAGE', pattern: /sentinel|landsat|planet|sat[eé]l|spot|rapideye/i },
];

/** The same caps the server applies; here only to warn before uploading. */
const MAX_LAYER_MB = 200;
const MAX_REPORT_MB = 25;
const LAYER_EXTENSIONS = ['.tif', '.tiff', '.kmz'];

/**
 * Upload of files to the open project: the PDF report, a layer, or both.
 *
 * <p>A single action for what the user lives as a single gesture —both files come
 * out of the same folder of the processing software—. The flight code is not
 * asked: it is written inside the PDF and the server reads it from there.
 *
 * <p><strong>The layer type is asked</strong>, and it is the only thing asked.
 * The server cannot deduce it from the file: a three band GeoTIFF can be an
 * orthomosaic or a satellite scene, and a KMZ with a PNG can be a heatmap or an
 * orthomosaic exported to Google Earth. Both what is accepted —a single band only
 * makes sense in an index— and how the layer is painted depend on that answer.
 *
 * <p><strong>Collapsible.</strong> It is used once per campaign and the rest of the
 * time the project is queried, so it takes one row except when the project is
 * still empty: then it is the only thing that can be done and it opens by itself.
 */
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
              <input class="visually-hidden" type="file" accept="application/pdf,.pdf"
                     [disabled]="uploading()" (change)="choose('report', $event)" />
            </label>
          }
        </li>

        <li class="file" [class.file--chosen]="!!layer()">
          <app-icon class="file__icon" [name]="layer() ? 'check_circle' : 'layers'" />
          <span class="file__text">
            <span class="file__type">{{ 'upload.layer' | translate }}</span>
            <span class="file__name" [title]="layer()?.name ?? ''">
              {{ layer()?.name ?? ('upload.none-chosen' | translate) }}
            </span>
          </span>
          @if (layer()) {
            <button type="button" class="btn-icon" [disabled]="uploading()" (click)="removeLayer()">
              <app-icon name="close" [label]="'upload.remove-layer' | translate" />
            </button>
          } @else {
            <label class="btn btn--soft btn--compact">
              {{ 'upload.choose' | translate }}
              <input class="visually-hidden" type="file" accept=".kmz,.tif,.tiff"
                     [disabled]="uploading()" (change)="choose('layer', $event)" />
            </label>
          }
        </li>
      </ul>

      <!-- ── What the layer is. Only when there is one: without a file there is nothing to type. ── -->
      @if (layer()) {
        <fieldset class="types">
          <legend class="types__title">{{ 'upload.what-is-it' | translate }}</legend>
          @for (option of types; track option.type) {
            <label class="type" [class.type--chosen]="type() === option.type">
              <input type="radio" name="layer-type" class="visually-hidden"
                     [value]="option.type" [checked]="type() === option.type"
                     [disabled]="uploading()" (change)="chooseType(option.type)" />
              <app-icon class="type__icon" [name]="icons[option.type]" />
              <span class="type__text">
                <span class="type__label">{{ 'product-types.' + option.type + '.label' | translate }}</span>
                <span class="type__hint">{{ 'product-types.' + option.type + '.hint' | translate }}</span>
              </span>
            </label>
          }
          @if (suggested()) {
            <p class="types__suggestion">
              <app-icon name="info" />
              {{ 'upload.suggested' | translate }}
            </p>
          }
        </fieldset>
      }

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
      font-size: 18px;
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
      font-size: 12.5px;
      font-weight: 600;
      line-height: 1.3;
      color: var(--ink);
    }

    .file__name {
      overflow: hidden;
      font-size: 11.5px;
      line-height: 1.4;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: var(--muted);
    }

    .file--chosen .file__name { color: var(--ink-secondary); }

    /* ── Layer type ── */
    .types {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin: 0 0 12px;
      padding: 10px;
      border: 1px solid var(--border);
      border-radius: var(--radius-sm);
      background: var(--bg-alt);
    }

    .types__title {
      padding: 0 0 4px;
      font-size: 12px;
      font-weight: 600;
      color: var(--ink-secondary);
    }

    .type {
      display: grid;
      grid-template-columns: 20px minmax(0, 1fr);
      align-items: start;
      gap: 10px;
      padding: 7px 8px;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 6px;
      cursor: pointer;
      transition: border-color var(--transition), background var(--transition);
    }

    .type:hover { border-color: var(--pri); }

    .type:focus-within {
      outline: 2px solid var(--pri);
      outline-offset: 1px;
    }

    .type--chosen {
      background: var(--pri-bg);
      border-color: var(--pri);
    }

    .type__icon { margin-top: 1px; font-size: 18px; color: var(--muted); }
    .type--chosen .type__icon { color: var(--pri); }

    .type__text { display: flex; flex-direction: column; gap: 1px; min-width: 0; }

    .type__label {
      font-size: 12.5px;
      font-weight: 600;
      color: var(--ink);
    }

    .type__hint {
      font-size: 11px;
      line-height: 1.35;
      color: var(--muted);
    }

    .types__suggestion {
      display: flex;
      align-items: center;
      gap: 6px;
      margin: 2px 0 0;
      font-size: 11px;
      color: var(--muted);
    }

    .types__suggestion app-icon { font-size: 14px; color: var(--pri); }

    .error {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      margin: 0 0 12px;
      padding: 8px 10px;
      font-size: 12px;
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

  readonly upload = output<UploadFiles>();

  protected readonly types = TYPES;
  protected readonly icons = PRODUCT_ICONS;

  protected readonly report = signal<File | null>(null);
  protected readonly layer = signal<File | null>(null);
  protected readonly type = signal<ProductType>('ORTHOMOSAIC');
  protected readonly error = signal<string | null>(null);

  /** The file name proposed the type and the user has not touched it yet. */
  private readonly typeSuggested = signal(false);
  protected readonly suggested = computed(() => this.typeSuggested() && this.layer() !== null);

  protected choose(which: 'report' | 'layer', event: Event): void {
    const field = event.target as HTMLInputElement;
    const file = field.files?.[0] ?? null;
    // Cleared so that choosing the SAME file again fires the event: without it,
    // retrying after a failure would do nothing.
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
    if (file) {
      this.suggestType(file.name);
    }
  }

  protected chooseType(type: ProductType): void {
    this.type.set(type);
    this.typeSuggested.set(false);
  }

  /**
   * Local check: the server repeats it, because the name and size a client sends
   * are not evidence of anything. Here it only avoids spending a 200 MB upload on
   * something that will be rejected.
   *
   * @returns `true` if the file is not accepted
   */
  private reject(which: 'report' | 'layer', file: File): boolean {
    const maxMb = which === 'report' ? MAX_REPORT_MB : MAX_LAYER_MB;
    if (file.size > maxMb * 1024 * 1024) {
      this.error.set(this.translate.instant('upload.too-large', { name: file.name, max: maxMb }));
      return true;
    }
    const name = file.name.toLowerCase();
    const accepted = which === 'report'
      ? name.endsWith('.pdf')
      : LAYER_EXTENSIONS.some((extension) => name.endsWith(extension));

    if (!accepted) {
      this.error.set(which === 'report'
        ? this.translate.instant('upload.report-must-be-pdf')
        : this.translate.instant('upload.layer-format', { extensions: LAYER_EXTENSIONS.join(', ') }));
      return true;
    }
    return false;
  }

  /** «NDVI_parinari_v4.tif» → vegetation index. Only a suggestion. */
  private suggestType(name: string): void {
    const found = TYPES.find((option) => option.pattern.test(name));
    this.type.set(found?.type ?? 'ORTHOMOSAIC');
    this.typeSuggested.set(found !== undefined);
  }

  protected removeLayer(): void {
    this.layer.set(null);
    this.typeSuggested.set(false);
    this.type.set('ORTHOMOSAIC');
  }

  protected send(): void {
    const report = this.report();
    const layer = this.layer();
    if (!report && !layer) {
      return;
    }
    this.upload.emit({ report, layer, type: this.type() });
    this.report.set(null);
    this.removeLayer();
    this.error.set(null);
  }
}
