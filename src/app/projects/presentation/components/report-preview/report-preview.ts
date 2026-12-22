import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { formatDate, formatFigure, formatNumber } from '../../../../shared/infrastructure/i18n/formatting';
import { Icon } from '../../../../shared/presentation/components/icon/icon';
import { ReportPreview as ReportPreviewEntity } from '../../../domain/model/project.entity';

/** What a flight report says, to review it BEFORE registering it. */
@Component({
  selector: 'app-report-preview',
  imports: [Icon, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #dialog class="preview" aria-labelledby="preview-title" (cancel)="onCancel($event)">
      <header class="preview__header">
        <app-icon class="preview__icon" name="fact_check" />
        <div class="preview__titles">
          <h2 id="preview-title">{{ 'preview.title' | translate }}</h2>
          <p class="preview__file" [title]="preview().fileName">
            {{ preview().fileName }} · {{ size() }}
          </p>
        </div>
      </header>

      <div class="preview__body">
        <section class="data" [attr.aria-label]="'preview.data-label' | translate">
          <div class="data-card">
            <h3>{{ 'preview.flight' | translate }}</h3>
            <p class="flight__code panel-code">{{ preview().flight.code }}</p>
            <dl class="pairs">
              @if (preview().flight.capturedOn; as d) {
                <dt>{{ 'preview.captured-on' | translate }}</dt><dd>{{ date(d) }}</dd>
              }
              <dt>{{ 'preview.zone-version' | translate }}</dt>
              <dd>{{ preview().flight.zone ?? '—' }} / {{ preview().flight.version ?? '—' }}</dd>
              <dt>{{ 'preview.folder' | translate }}</dt><dd class="wrap">{{ preview().flight.sourceFolder }}</dd>
            </dl>
          </div>

          <div class="data-card">
            <h3>{{ 'preview.images' | translate }}</h3>
            <ul class="counts">
              <li><strong>{{ preview().images.total }}</strong> {{ 'preview.images-total' | translate }}</li>
              <li class="counts--ok"><strong>{{ preview().images.ok }}</strong> {{ 'preview.images-ok' | translate }}</li>
              <li class="counts--failed"><strong>{{ preview().images.failed }}</strong> {{ 'preview.images-failed' | translate }}</li>
            </ul>
          </div>

          <div class="data-card">
            <h3>{{ 'preview.summary' | translate }}</h3>
            <table class="facts">
              <tbody>
                @for (f of preview().facts; track f.key) {
                  <tr>
                    <th scope="row">{{ f.label }}</th>
                    <td>{{ figure(f.value) }} {{ f.unit ?? '' }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          @if (preview().warnings.length) {
            <div class="data-card">
              <h3>{{ 'preview.reading-warnings' | translate }}</h3>
              <ul class="list">
                @for (w of preview().warnings; track $index) {
                  <li class="alert"><app-icon name="info" /> {{ w }}</li>
                }
              </ul>
            </div>
          }

          @for (note of preview().notes; track $index) {
            <p class="alert alert--info"><app-icon name="info" /> {{ note }}</p>
          }
        </section>
      </div>

      <footer class="preview__actions">
        <p class="preview__note">{{ 'preview.confirm-note' | translate }}</p>
        <button type="button" class="btn btn--soft" [disabled]="confirming()" (click)="discard.emit()">
          {{ 'preview.discard' | translate }}
        </button>
        <button type="button" class="btn btn--primary" [disabled]="confirming()" (click)="confirm.emit()">
          <app-icon [name]="confirming() ? 'hourglass_empty' : 'check_circle'" />
          {{ (confirming() ? 'preview.confirming' : 'preview.confirm') | translate }}
        </button>
      </footer>
    </dialog>
  `,
  styles: `
    .preview {
      width: min(38rem, calc(100vw - 2rem));
      max-height: calc(100vh - 2rem);
      padding: 0;
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
      background: var(--card);
      color: var(--ink);
      box-shadow: 0 24px 64px rgba(15, 23, 42, .3);
    }
    .preview[open] { display: flex; flex-direction: column; }
    .preview::backdrop { background: rgba(15, 23, 42, .55); }

    .preview__header { display: flex; align-items: center; gap: .75rem;
                       padding: .9rem 1.1rem; border-bottom: 1px solid var(--border);
                       background: var(--bg-alt); }
    .preview__icon { font-size: 26px; color: var(--pri); }
    .preview__titles { min-width: 0; }
    .preview__header h2 { margin: 0; font-size: var(--texto-base); }
    .preview__file { margin: .1rem 0 0; font-size: var(--texto-xs); color: var(--muted);
                     overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

    .preview__body { padding: 1rem 1.1rem; overflow: auto; min-height: 0; }

    .data { display: flex; flex-direction: column; gap: .7rem; min-width: 0; }
    .data-card { padding: .7rem .8rem; border: 1px solid var(--border);
                 border-radius: var(--radius-sm); background: var(--card); }
    .data-card h3 { margin: 0 0 .45rem; font-size: var(--texto-sm); font-weight: var(--peso-seminegrita); color: var(--ink-secondary); }
    .flight__code { margin: 0 0 .35rem; font-size: var(--texto-base); font-weight: var(--peso-seminegrita); }

    .pairs { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: .2rem .7rem;
             margin: 0; font-size: var(--texto-sm); }
    .pairs dt { color: var(--muted); }
    .pairs dd { margin: 0; }
    .wrap { overflow-wrap: anywhere; }

    .counts { display: flex; flex-wrap: wrap; gap: .4rem .9rem; margin: 0; padding: 0;
              list-style: none; font-size: var(--texto-sm); color: var(--ink-secondary); }
    .counts strong { color: var(--ink); font-size: var(--texto-base); }
    .counts--ok strong { color: var(--success); }
    .counts--failed strong { color: var(--danger); }

    .facts { width: 100%; border-collapse: collapse; font-size: var(--texto-xs); }
    .facts th, .facts td { padding: .28rem .2rem; border-bottom: 1px solid var(--border);
                           text-align: left; vertical-align: top; }
    .facts th { font-weight: var(--peso-medio); color: var(--ink-secondary); }
    .facts td { font-variant-numeric: tabular-nums; white-space: nowrap; }
    .facts tr:last-child th, .facts tr:last-child td { border-bottom: 0; }
    .list { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column;
            gap: .3rem; font-size: var(--texto-xs); }

    .alert { display: flex; gap: .4rem; align-items: flex-start; margin: 0;
             font-size: var(--texto-xs); line-height: 1.45; }
    .alert app-icon { flex: 0 0 auto; font-size: 16px; color: var(--warning); }
    .alert--info { padding: .5rem .65rem; border-radius: var(--radius-sm); background: var(--pri-bg); }
    .alert--info app-icon { color: var(--pri); }

    .preview__actions { display: flex; align-items: center; gap: .6rem; padding: .8rem 1.1rem;
                        border-top: 1px solid var(--border); background: var(--bg-alt); }
    .preview__note { flex: 1 1 auto; margin: 0; font-size: var(--texto-xs); color: var(--muted); }
    @media (max-width: 600px) {
      .preview__actions { flex-wrap: wrap; }
      .preview__note { flex-basis: 100%; }
    }
  `,
})
export class ReportPreview {
  private readonly translate = inject(TranslateService);

  readonly preview = input.required<ReportPreviewEntity>();
  readonly confirming = input(false);

  readonly confirm = output<void>();
  readonly discard = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly size = computed(() => {
    const kb = this.preview().sizeBytes / 1024;
    return kb < 1024
      ? `${Math.round(kb)} KB`
      : `${formatNumber(Number((kb / 1024).toFixed(1)), this.translate.getCurrentLang(), 1)} MB`;
  });

  constructor() {
    // Native modal: it traps the focus, blocks the background and closes with Esc.
    afterNextRender(() => this.dialog().nativeElement.showModal());
  }

  protected date(iso: string): string {
    return formatDate(iso, this.translate.getCurrentLang());
  }

  protected figure(value: string): string {
    return formatFigure(value, this.translate.getCurrentLang());
  }

  /** Esc means «Discard», except while confirming. */
  protected onCancel(event: Event): void {
    event.preventDefault();
    if (!this.confirming()) {
      this.discard.emit();
    }
  }
}
