import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { Icon } from '../../../../shared/presentation/components/icon/icon';

/** Zoom steps of the reader, in % of the page width at 100 %. */
export const ZOOM_STEPS = [50, 75, 100, 125, 150, 200] as const;
/** Width of a page at 100 %: the one it is rendered at, so it stays sharp. */
const PAGE_WIDTH_PX = 820;

/** The next zoom step up (+1) or down (−1); `null` is «fit to width». */
export function nextZoom(current: number | null, step: 1 | -1, fitPercent: number): number {
  const from = current ?? fitPercent;
  const steps = step > 0 ? ZOOM_STEPS.filter((z) => z > from + 0.5) : ZOOM_STEPS.filter((z) => z < from - 0.5);
  if (steps.length === 0) {
    return step > 0 ? ZOOM_STEPS[ZOOM_STEPS.length - 1] : ZOOM_STEPS[0];
  }
  return step > 0 ? steps[0] : steps[steps.length - 1];
}

@Component({
  selector: 'app-pdf-reader',
  imports: [Icon, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="reader">
      <div class="bar" role="toolbar" [attr.aria-label]="'reader.toolbar' | translate">
        <div class="bar__group">
          <button type="button" class="tool" [disabled]="current() <= 1" (click)="goTo(current() - 1)">
            <app-icon name="chevron_left" [label]="'files.previous' | translate" />
          </button>
          <label class="bar__page">
            <span class="visually-hidden">{{ 'reader.go-to' | translate }}</span>
            <input type="text" inputmode="numeric" [value]="current()" (change)="typed($event)"
                   (keydown.enter)="typed($event)" />
          </label>
          <span class="bar__total">/ {{ total() }}</span>
          <button type="button" class="tool" [disabled]="current() >= total()" (click)="goTo(current() + 1)">
            <app-icon name="chevron_right" [label]="'files.next' | translate" />
          </button>
        </div>
        <div class="bar__group">
          <button type="button" class="tool" [disabled]="percent() <= zoomMin" (click)="zoomBy(-1)">
            <app-icon name="remove" [label]="'reader.zoom-out' | translate" />
          </button>
          <span class="bar__zoom" aria-live="polite">{{ percent() }} %</span>
          <button type="button" class="tool" [disabled]="percent() >= zoomMax" (click)="zoomBy(1)">
            <app-icon name="add" [label]="'reader.zoom-in' | translate" />
          </button>
          <button type="button" class="tool tool--text" [class.tool--on]="zoom() === null" (click)="zoom.set(null)"
                  [attr.aria-pressed]="zoom() === null">
            <app-icon name="crop_free" /> {{ 'reader.fit' | translate }}
          </button>
        </div>
      </div>

      <div #desk class="desk" tabindex="0" [attr.aria-label]="'reader.document' | translate">
        @for (n of pages(); track n) {
          <div class="sheet" [attr.data-page]="n" [style.width]="sheetWidth()">
            <img [src]="pageUrl()(n)" loading="lazy" decoding="async" width="893" height="1263"
                 [alt]="'files.page-alt' | translate: { page: n, total: total() }" />
          </div>
        }
      </div>
    </div>
  `,
  styles: `
    :host { display: block; }
    .reader { overflow: hidden; border: 1px solid var(--gris-300); border-radius: var(--radio-md); }

    .bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 16px;
           padding: 6px 10px; color: #f5f5f4; background: #3a3a3c; }
    .bar__group { display: flex; align-items: center; gap: 4px; }
    .bar__page input { width: 3rem; height: 26px; padding: 0 4px; font: inherit; font-size: var(--texto-xs);
                       text-align: center; color: #fff; background: #2a2a2c; border: 1px solid #5a5a5e;
                       border-radius: var(--radio-sm); font-variant-numeric: tabular-nums; }
    .bar__page input:focus { outline: 2px solid var(--marca-300); outline-offset: 0; }
    .bar__total, .bar__zoom { min-width: 2.6rem; font-size: var(--texto-xs); color: #d6d3d1;
                              font-variant-numeric: tabular-nums; text-align: center; }

    .tool { display: inline-flex; align-items: center; justify-content: center; gap: 4px; min-width: 28px;
            height: 28px; padding: 0 6px; font: inherit; font-size: var(--texto-xs); color: #f5f5f4;
            background: transparent; border: 0; border-radius: var(--radio-sm); cursor: pointer; }
    .tool app-icon { font-size: 18px; }
    .tool--text app-icon { font-size: 15px; }
    .tool:hover:not(:disabled) { background: #505054; }
    .tool:focus-visible { outline: 2px solid var(--marca-300); }
    .tool:disabled { opacity: .35; cursor: default; }
    .tool--on { background: #505054; }

    /* The desk: the grey of a classic reader, the pages centred on it. */
    /* «safe»: a page wider than the desk scrolls from its left edge, never cut. */
    .desk { position: relative; display: flex; flex-direction: column; align-items: safe center; gap: 14px;
            height: min(78vh, 1100px); padding: 16px; overflow: auto; background: #525659; }
    .desk:focus-visible { outline: 2px solid var(--marca-300); outline-offset: -2px; }
    .sheet { flex-shrink: 0; max-width: none; background: #fff; box-shadow: 0 2px 8px rgba(0, 0, 0, .35); }
    /* An A4 page keeps its room before it loads. */
    .sheet img { display: block; width: 100%; height: auto; aspect-ratio: 595 / 842; }

    @media (max-width: 560px) {
      .desk { height: 70vh; padding: 8px; gap: 8px; }
    }
  `,
})
export class PdfReader {
  private readonly destroyRef = inject(DestroyRef);

  /** Builds the URL of page N; whoever knows the report decides it. */
  readonly pageUrl = input.required<(page: number) => string>();
  readonly total = input.required<number>();

  protected readonly zoomMin = ZOOM_STEPS[0];
  protected readonly zoomMax = ZOOM_STEPS[ZOOM_STEPS.length - 1];

  /** `null`: the pages take the width of the desk («fit to width»), the default. */
  protected readonly zoom = signal<number | null>(null);
  protected readonly current = signal(1);
  private readonly deskWidth = signal(PAGE_WIDTH_PX);

  private readonly desk = viewChild.required<ElementRef<HTMLElement>>('desk');

  protected readonly pages = computed(() => Array.from({ length: Math.max(1, this.total()) }, (_, i) => i + 1));
  /** The zoom «fit to width» stands for, to show it and to step from it. */
  private readonly fitPercent = computed(() => Math.round((this.deskWidth() / PAGE_WIDTH_PX) * 100));
  protected readonly percent = computed(() => this.zoom() ?? this.fitPercent());
  protected readonly sheetWidth = computed(() => {
    const zoom = this.zoom();
    return zoom === null ? '100%' : `${Math.round((PAGE_WIDTH_PX * zoom) / 100)}px`;
  });

  constructor() {
    afterNextRender(() => {
      const desk = this.desk().nativeElement;
      // The page in view is the one at the top third of the desk.
      const seen = new IntersectionObserver((entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            this.current.set(Number((e.target as HTMLElement).dataset['page']));
          }
        }
      }, { root: desk, rootMargin: '0px 0px -66% 0px' });
      desk.querySelectorAll('.sheet').forEach((s) => seen.observe(s));
      const sized = new ResizeObserver(() => this.deskWidth.set(Math.max(200, desk.clientWidth - 32)));
      sized.observe(desk);
      this.destroyRef.onDestroy(() => {
        seen.disconnect();
        sized.disconnect();
      });
    });
  }

  protected goTo(page: number): void {
    const n = Math.min(this.total(), Math.max(1, Math.round(page)));
    const sheet = this.desk().nativeElement.querySelector<HTMLElement>(`[data-page="${n}"]`);
    if (sheet) {
      this.desk().nativeElement.scrollTo({ top: sheet.offsetTop - 16, behavior: 'smooth' });
    }
    this.current.set(n);
  }

  protected typed(event: Event): void {
    const field = event.target as HTMLInputElement;
    const n = Number(field.value);
    if (Number.isFinite(n) && n >= 1) {
      this.goTo(n);
    }
    field.value = String(this.current());
  }

  protected zoomBy(step: 1 | -1): void {
    this.zoom.set(nextZoom(this.zoom(), step, this.fitPercent()));
  }
}
