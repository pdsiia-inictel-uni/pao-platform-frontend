import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  Renderer2,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { Representation } from '../../../../catalog/domain/model/raster-layer.entity';
import { indexColor } from '../../../../map-viewer/infrastructure/wms-styles';
import { ToastStore } from '../../../../shared/application/toast.store';
import { formatDegrees, formatMetres } from '../../../../shared/infrastructure/geo/utm';
import { formatNumber } from '../../../../shared/infrastructure/i18n/formatting';
import { Icon } from '../../../../shared/presentation/components/icon/icon';
import { LoadingIndicator } from '../../../../shared/presentation/components/loading-indicator/loading-indicator';
import { BandValue, PixelSample } from '../../../domain/model/pixel-sample.entity';

/** State of the reading being shown. */
export type ReadingState = 'loading' | 'ready' | 'error';

/**
 * Floating panel of the pixel query, anchored to the coordinate of the click.
 *
 * <p>Reading the value of a pixel requires seeing the number and the point it came
 * from at the same time; with the result 380 px away, that correspondence had to
 * be rebuilt from memory on every click.
 *
 * <p><strong>Purely presentational.</strong> It knows nothing about OpenLayers and
 * makes no requests: it receives the already resolved sample and emits events.
 * {@link MapService} anchors it to the map, taking its host element into an
 * `ol/Overlay`. So it can be tested by passing it literal objects.
 *
 * <p><strong>CSP.</strong> Not a single inline handler. Closing with Escape uses
 * `@HostListener`, dragging uses `Renderer2.listen` —which registers the listeners
 * at run time, not in the markup— and the colour of the sample is applied with a
 * style binding. Nothing here would require `unsafe-inline` in `script-src`.
 */
@Component({
  selector: 'app-floating-pixel-panel',
  imports: [Icon, LoadingIndicator, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './floating-pixel-panel.html',
  styleUrl: './floating-pixel-panel.scss',
})
export class FloatingPixelPanel {

  private readonly toasts = inject(ToastStore);
  private readonly translate = inject(TranslateService);
  private readonly renderer = inject(Renderer2);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly sample = input<PixelSample | null>(null);
  readonly state = input<ReadingState>('ready');
  readonly layerTitle = input<string>('');
  /**
   * How the queried layer is painted. With `INDEX_RAMP`, what the server returns
   * is not colour components but the value of the index, and showing it as one
   * more band («GRAY_INDEX 0.73») would force translating it from memory.
   */
  readonly representation = input<Representation | undefined>(undefined);
  /** A pinned reading is not replaced when another point is queried. */
  readonly pinned = input<boolean>(false);
  /** The tracking switch is only offered in the active panel. */
  readonly allowsTracking = input<boolean>(true);
  readonly tracking = input<boolean>(false);

  readonly closed = output<void>();
  readonly pinnedChange = output<boolean>();
  readonly trackingChange = output<boolean>();

  private readonly handle = viewChild<ElementRef<HTMLElement>>('handle');

  /** Manual offset accumulated by dragging, in pixels. */
  private readonly offset = signal<{ x: number; y: number }>({ x: 0, y: 0 });

  protected readonly transform = computed(() => {
    const { x, y } = this.offset();
    return x === 0 && y === 0 ? null : `translate(${x}px, ${y}px)`;
  });

  /** Bands ordered R, G, B, A; any other band goes afterwards. */
  protected readonly sortedBands = computed<BandValue[]>(() => {
    const bands = this.sample()?.bands ?? [];
    const order = ['RED_BAND', 'GREEN_BAND', 'BLUE_BAND', 'ALPHA_BAND'];

    return [...bands].sort((a, b) => {
      const ia = order.indexOf(a.name.toUpperCase());
      const ib = order.indexOf(b.name.toUpperCase());
      return (ia === -1 ? order.length : ia) - (ib === -1 ? order.length : ib);
    });
  });

  /**
   * Zero alpha is the case that must be announced in words. The backend already
   * marks it with `noData`, but a pixel can come with bands and ALPHA_BAND = 0
   * anyway; then the colour would be black and read as a measurement.
   */
  protected readonly zeroAlpha = computed(() => {
    const alpha = this.sortedBands().find((b) => b.name.toUpperCase() === 'ALPHA_BAND');
    return alpha !== undefined && alpha.value === 0;
  });

  protected readonly noData = computed(() => this.sample()?.noData === true || this.zeroAlpha());

  // ── Vegetation index ──────────────────────────────────────────────────────

  /** Value of the index if the queried layer is one; `null` otherwise. */
  protected readonly indexValue = computed<number | null>(() => {
    if (this.representation() !== 'INDEX_RAMP') {
      return null;
    }
    const band = this.sample()?.bands.find((b) => b.name.toUpperCase() === 'GRAY_INDEX');
    return band?.value ?? null;
  });

  /** The same colour that value is painted with on the map. */
  protected readonly indexColor = computed(() => indexColor(this.indexValue() ?? NaN));

  /**
   * A value outside −1…1 is not an index: it is the filler the file uses to mark
   * «no data» (−9999 is the usual one). Saying it avoids reading it as a measurement.
   */
  protected readonly indexOutOfRange = computed(() => {
    const value = this.indexValue();
    return value !== null && (value < -1 || value > 1);
  });

  /**
   * Indicative reading of the value (translation key).
   *
   * <p>The bands commonly used for NDVI. Labelled as indicative on purpose: the
   * exact threshold between «sparse» and «moderate» depends on the species, the
   * date and the sensor, and presenting it as a verdict would give the number a
   * precision it does not have.
   */
  protected readonly indexInterpretation = computed(() => {
    const value = this.indexValue();
    if (value === null || this.indexOutOfRange()) {
      return '';
    }
    if (value < 0) return 'pixel.index.water';
    if (value < 0.2) return 'pixel.index.bare';
    if (value < 0.4) return 'pixel.index.sparse';
    if (value < 0.6) return 'pixel.index.moderate';
    return 'pixel.index.dense';
  });

  /** With decimals when it has them: an index lives between −1 and 1. */
  protected formattedValue(value: number): string {
    return formatNumber(Number(value.toFixed(4)), this.translate.getCurrentLang());
  }

  /** Translation key of a band, or `null` to show its raw name. */
  protected bandKey(name: string): string | null {
    const known = ['RED_BAND', 'GREEN_BAND', 'BLUE_BAND', 'ALPHA_BAND'];
    return known.includes(name.toUpperCase()) ? `pixel.bands.${name.toUpperCase()}` : null;
  }

  /**
   * Width of the bar proportional to the value, in percent.
   *
   * <p>Capped at 100: a 16-bit scene brings values up to 65,535, and without the cap
   * the bar would go out of the panel.
   */
  protected percent(value: number): number {
    return Math.max(0, Math.min(100, Math.round((value / 255) * 100)));
  }

  protected barColor(name: string): string {
    switch (name.toUpperCase()) {
      case 'RED_BAND':   return '#DC2626';
      case 'GREEN_BAND': return '#16A34A';
      case 'BLUE_BAND':  return '#2563EB';
      default:           return '#94A3B8';
    }
  }

  protected readonly degrees = formatDegrees;

  protected metres(value: number): string {
    return formatMetres(value, this.translate.getCurrentLang());
  }

  // ── Interaction ───────────────────────────────────────────────────────────

  protected close(): void {
    this.closed.emit();
  }

  /**
   * Escape closes the panel. It is listened to on the host itself and not on the
   * document: with several pinned readings at once, a global listener would close
   * all of them, when whoever presses Escape expects to close the one they are in.
   */
  @HostListener('keydown.escape', ['$event'])
  protected onEscape(event: Event): void {
    // Angular types the `$event` of a keyboard pseudo-event as Event, not as
    // KeyboardEvent: here only stopping the propagation is needed.
    event.stopPropagation();
    this.close();
  }

  protected togglePinned(): void {
    this.pinnedChange.emit(!this.pinned());
  }

  protected toggleTracking(): void {
    this.trackingChange.emit(!this.tracking());
  }

  // ── Dragging ──────────────────────────────────────────────────────────────

  /**
   * Manual repositioning with the pointer.
   *
   * <p>It moves the panel, NOT the anchor: the reading still belongs to the
   * coordinate where the click was made, so the offset is a simple visual
   * transformation. On release, the panel stays where it was left and keeps
   * following the point during the zoom and pan of the map.
   *
   * <p>`setPointerCapture` makes the drag survive taking the cursor out of the
   * panel: without it, a quick movement «drops» it half way.
   */
  protected startDrag(event: PointerEvent): void {
    // Main button only, and never from an interactive control.
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();

    const start = this.offset();
    const originX = event.clientX;
    const originY = event.clientY;

    const handle = this.handle()?.nativeElement;
    handle?.setPointerCapture(event.pointerId);

    const move = this.renderer.listen('document', 'pointermove', (e: PointerEvent) => {
      this.offset.set({
        x: start.x + (e.clientX - originX),
        y: start.y + (e.clientY - originY),
      });
    });

    const release = this.renderer.listen('document', 'pointerup', () => {
      move();
      release();
      handle?.releasePointerCapture(event.pointerId);
      this.keepInViewport();
    });
  }

  /**
   * Keeps the panel from staying outside the window after a long drag.
   *
   * <p>It is corrected on release and not during the movement: clamping on every
   * `pointermove` produces a panel that «sticks» to the edge and feels like the
   * drag broke.
   */
  private keepInViewport(): void {
    const box = this.host.nativeElement.getBoundingClientRect();
    const margin = 8;
    let { x, y } = this.offset();

    if (box.left < margin) {
      x += margin - box.left;
    } else if (box.right > window.innerWidth - margin) {
      x -= box.right - (window.innerWidth - margin);
    }

    if (box.top < margin) {
      y += margin - box.top;
    } else if (box.bottom > window.innerHeight - margin) {
      y -= box.bottom - (window.innerHeight - margin);
    }

    this.offset.set({ x, y });
  }

  // ── Copy ──────────────────────────────────────────────────────────────────

  /** Copies the sample as text to paste it into a field notebook. */
  protected async copy(): Promise<void> {
    const s = this.sample();
    if (!s) {
      return;
    }
    const t = (key: string, params?: object) => this.translate.instant(key, params);

    const lines = [
      `${t('pixel.copy.layer')}: ${this.layerTitle() || s.slug}`,
      `WGS84: ${formatDegrees(s.coordinate.wgs84.lon)}, ${formatDegrees(s.coordinate.wgs84.lat)}`,
      `UTM ${s.coordinate.utm.zone} (EPSG:${s.coordinate.utm.epsg}): ` +
        `${this.metres(s.coordinate.utm.easting)} E, ${this.metres(s.coordinate.utm.northing)} N`,
      this.noData()
        ? t('pixel.copy.no-data')
        : this.sortedBands().map((b) => `${b.name}=${b.value}`).join(' '),
      s.color && !this.noData() ? `${t('pixel.copy.color')}: ${s.color.hex} ${s.color.rgb}` : '',
      `${t('pixel.copy.queried')}: ${s.queriedAt}`,
    ].filter((line) => line.length > 0);

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      this.toasts.success(t('pixel.copy.done'));
    } catch {
      // Without clipboard permission (or a non secure context): it is said instead
      // of failing silently.
      this.toasts.warning(t('pixel.copy.denied'));
    }
  }
}
