import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { formatDate, formatFigure, formatNumber } from '../../../../shared/infrastructure/i18n/formatting';
import { Icon } from '../../../../shared/presentation/components/icon/icon';
import { ReportPreview as ReportPreviewEntity } from '../../../domain/model/project.entity';

/**
 * Preview of a PDF report BEFORE registering it.
 *
 * <p>The user sees the pages as they are in the PDF and, next to them, what the
 * system read from them: the flight, the figures of the summary —the unreadable
 * ones, marked as such— and the warnings. It is the moment to notice that the PDF
 * of another flight was chosen, before anything is registered.
 *
 * <p>Only when confirmed does the report belong to the flight; when it finishes
 * being extracted and indexed, the chat about the PDF is enabled.
 *
 * <p>The pages arrive as PNG rendered by the server: the CSP forbids embedding a
 * PDF viewer (`frame-src` and `object-src` set to `'none'`), and an image from
 * the same origin fits in `img-src 'self'` without opening anything.
 */
@Component({
  selector: 'app-report-preview',
  imports: [Icon, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #dialog class="preview" aria-labelledby="preview-title" (cancel)="onCancel($event)">
      <header class="preview__header">
        <app-icon class="preview__icon" name="picture_as_pdf" />
        <div class="preview__titles">
          <h2 id="preview-title">{{ 'preview.title' | translate }}</h2>
          <p class="preview__file" [title]="preview().fileName">
            {{ preview().fileName }} · {{ size() }} · {{ 'preview.pages' | translate: { count: preview().pages } }}
          </p>
        </div>
      </header>

      <div class="preview__body">
        <!-- ── Pages ── -->
        <section class="pages" [attr.aria-label]="'preview.pages-label' | translate">
          <div class="pages__frame">
            <img [src]="pageUrl()(page())"
                 [alt]="'preview.page-alt' | translate: { page: page(), total: preview().pages }" />
          </div>
          <nav class="pages__nav" [attr.aria-label]="'preview.pages-nav' | translate">
            <button type="button" class="btn-icon" [disabled]="page() <= 1" (click)="goTo(page() - 1)">
              <app-icon name="chevron_left" [label]="'preview.previous-page' | translate" />
            </button>
            <span class="pages__indicator" aria-live="polite">
              {{ 'preview.page-of' | translate: { page: page(), total: preview().pages } }}
            </span>
            <button type="button" class="btn-icon" [disabled]="page() >= preview().pages"
                    (click)="goTo(page() + 1)">
              <app-icon name="chevron_right" [label]="'preview.next-page' | translate" />
            </button>
          </nav>
        </section>

        <!-- ── What was read ── -->
        <section class="data" [attr.aria-label]="'preview.data-label' | translate">
          @if (differentCode()) {
            <p class="alert alert--severe" role="alert">
              <app-icon name="warning_amber" />
              {{ 'preview.other-flight' | translate: { flight: preview().flight.code, expected: expectedFlight() } }}
            </p>
          }

          <div class="data-card">
            <h3>{{ 'preview.flight' | translate }}</h3>
            <p class="flight__code panel-code">{{ preview().flight.code }}</p>
            <dl class="pairs">
              @if (preview().flight.capturedOn; as d) {
                <dt>{{ 'preview.captured-on' | translate }}</dt><dd>{{ date(d) }}</dd>
              }
              <dt>{{ 'preview.zone-version' | translate }}</dt>
              <dd>{{ preview().flight.zone ?? '—' }} / {{ preview().flight.version ?? '—' }}</dd>
              @if (preview().flight.sourceFolder; as f) {
                <dt>{{ 'preview.folder' | translate }}</dt><dd class="wrap">{{ f }}</dd>
              }
            </dl>
          </div>

          <div class="data-card">
            <h3>{{ 'preview.images' | translate }}</h3>
            <ul class="counts">
              <li><strong>{{ preview().images.total }}</strong> {{ 'preview.images-total' | translate }}</li>
              <li class="counts--ok"><strong>{{ preview().images.ok }}</strong> {{ 'preview.images-ok' | translate }}</li>
              <li class="counts--failed"><strong>{{ preview().images.failed }}</strong> {{ 'preview.images-failed' | translate }}</li>
              @if (preview().images.pending) {
                <li><strong>{{ preview().images.pending }}</strong> {{ 'preview.images-pending' | translate }}</li>
              }
            </ul>
          </div>

          <div class="data-card">
            <h3>{{ 'preview.summary' | translate }}</h3>
            <table class="facts">
              <tbody>
                @for (f of preview().facts; track f.key) {
                  <tr [class.facts--unreadable]="!f.readable">
                    <th scope="row">{{ f.label }}</th>
                    <td>
                      @if (f.readable) {
                        {{ figure(f.value) }} {{ f.unit ?? '' }}
                      } @else {
                        <span class="unreadable"
                              [title]="'preview.original-text' | translate: { text: f.rawText ?? '' }">
                          <app-icon name="warning_amber" /> {{ 'preview.unreadable' | translate }}
                        </span>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          @if (assets().length) {
            <div class="data-card">
              <h3>{{ 'preview.declared-files' | translate }}</h3>
              <ul class="list">
                @for (a of assets(); track a.type) {
                  <li><span class="list__key">{{ 'assets.' + a.type | translate }}</span> {{ a.name }}</li>
                }
              </ul>
            </div>
          }

          @if (preview().warnings.length) {
            <div class="data-card">
              <h3>{{ 'preview.reading-warnings' | translate }}</h3>
              <ul class="list">
                @for (w of preview().warnings; track $index) {
                  <li class="alert"><app-icon name="info" /> {{ w.message }}</li>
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
      width: min(68rem, calc(100vw - 2rem));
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
    .preview__icon { font-size: 26px; color: var(--danger); }
    .preview__titles { min-width: 0; }
    .preview__header h2 { margin: 0; font-size: 1rem; }
    .preview__file { margin: .1rem 0 0; font-size: .78rem; color: var(--muted);
                     overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

    .preview__body { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
                     gap: 1rem; padding: 1rem 1.1rem; overflow: auto; min-height: 0; }
    @media (max-width: 900px) { .preview__body { grid-template-columns: 1fr; } }

    .pages { display: flex; flex-direction: column; gap: .5rem; min-width: 0; }
    .pages__frame { flex: 1 1 auto; overflow: auto; max-height: 64vh;
                    border: 1px solid var(--border); border-radius: var(--radius-sm);
                    background: #f1f5f9; }
    .pages__frame img { display: block; width: 100%; height: auto; }
    .pages__nav { display: flex; align-items: center; justify-content: center; gap: .75rem; }
    .pages__indicator { font-size: .8rem; color: var(--ink-secondary); }

    .data { display: flex; flex-direction: column; gap: .7rem; min-width: 0; }
    .data-card { padding: .7rem .8rem; border: 1px solid var(--border);
                 border-radius: var(--radius-sm); background: var(--card); }
    .data-card h3 { margin: 0 0 .45rem; font-size: .72rem; font-weight: 700; color: var(--muted);
                    text-transform: uppercase; letter-spacing: .06em; }
    .flight__code { margin: 0 0 .35rem; font-size: .95rem; font-weight: 700; }

    .pairs { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: .2rem .7rem;
             margin: 0; font-size: .8rem; }
    .pairs dt { color: var(--muted); }
    .pairs dd { margin: 0; }
    .wrap { overflow-wrap: anywhere; }

    .counts { display: flex; flex-wrap: wrap; gap: .4rem .9rem; margin: 0; padding: 0;
              list-style: none; font-size: .8rem; color: var(--ink-secondary); }
    .counts strong { color: var(--ink); font-size: .95rem; }
    .counts--ok strong { color: var(--success); }
    .counts--failed strong { color: var(--danger); }

    .facts { width: 100%; border-collapse: collapse; font-size: .78rem; }
    .facts th, .facts td { padding: .28rem .2rem; border-bottom: 1px solid var(--border);
                           text-align: left; vertical-align: top; }
    .facts th { font-weight: 500; color: var(--ink-secondary); }
    .facts td { font-variant-numeric: tabular-nums; white-space: nowrap; }
    .facts tr:last-child th, .facts tr:last-child td { border-bottom: 0; }
    .facts--unreadable { background: rgba(217, 119, 6, .08); }
    .unreadable { display: inline-flex; align-items: center; gap: .25rem;
                  color: #b45309; font-weight: 600; cursor: help; }

    .list { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column;
            gap: .3rem; font-size: .78rem; }
    .list__key { color: var(--muted); margin-right: .3rem; }

    .alert { display: flex; gap: .4rem; align-items: flex-start; margin: 0;
             font-size: .78rem; line-height: 1.45; }
    .alert app-icon { flex: 0 0 auto; font-size: 16px; color: var(--warning); }
    .alert--info { padding: .5rem .65rem; border-radius: var(--radius-sm); background: var(--pri-bg); }
    .alert--info app-icon { color: var(--pri); }
    .alert--severe { padding: .6rem .7rem; border-radius: var(--radius-sm);
                     background: var(--danger-bg); color: #991b1b; font-weight: 600; }
    .alert--severe app-icon { color: var(--danger); }

    .preview__actions { display: flex; align-items: center; gap: .6rem; padding: .8rem 1.1rem;
                        border-top: 1px solid var(--border); background: var(--bg-alt); }
    .preview__note { flex: 1 1 auto; margin: 0; font-size: .75rem; color: var(--muted); }
    @media (max-width: 600px) {
      .preview__actions { flex-wrap: wrap; }
      .preview__note { flex-basis: 100%; }
    }
  `,
})
export class ReportPreview {
  private readonly translate = inject(TranslateService);

  readonly preview = input.required<ReportPreviewEntity>();
  /** Builds the URL of page N; whoever knows the project decides it. */
  readonly pageUrl = input.required<(page: number) => string>();
  /** Flight from which replacing the report was asked, to warn if the PDF belongs to another one. */
  readonly expectedFlight = input<string | null>(null);
  readonly confirming = input(false);

  readonly confirm = output<void>();
  readonly discard = output<void>();

  protected readonly page = signal(1);

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly size = computed(() => {
    const kb = this.preview().sizeBytes / 1024;
    return kb < 1024
      ? `${Math.round(kb)} KB`
      : `${formatNumber(Number((kb / 1024).toFixed(1)), this.translate.getCurrentLang(), 1)} MB`;
  });

  protected readonly assets = computed(() =>
    Object.entries(this.preview().assets).map(([type, name]) => ({ type, name })),
  );

  protected readonly differentCode = computed(() => {
    const expected = this.expectedFlight();
    return expected !== null && expected !== this.preview().flight.code;
  });

  constructor() {
    // Native modal: it traps the focus, blocks the background and closes with Esc.
    afterNextRender(() => this.dialog().nativeElement.showModal());
  }

  protected date(iso: string): string {
    return formatDate(iso, this.translate.getCurrentLang());
  }

  protected figure(value: string | null): string {
    return formatFigure(value, this.translate.getCurrentLang());
  }

  protected goTo(number: number): void {
    this.page.set(Math.min(Math.max(1, number), this.preview().pages));
  }

  /** Esc means «Discard», except while confirming. */
  protected onCancel(event: Event): void {
    event.preventDefault();
    if (!this.confirming()) {
      this.discard.emit();
    }
  }
}
