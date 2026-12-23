import type Map from 'ol/Map';
import Overlay from 'ol/Overlay';
import type { Positioning } from 'ol/Overlay';
import type { Coordinate } from 'ol/coordinate';

const PAN_INTO_VIEW = { margin: 12, animation: { duration: 250 } } as const;

/** Below this map width a floating panel does not fit beside its point. */
const NARROW_MAP_PX = 640;

/** Keeps a panel of the page anchored to a point of the map, whole on screen. */
export class AnchoredPanel {
  private overlay: Overlay | null = null;
  private resizes: ResizeObserver | null = null;

  constructor(private readonly map: () => Map | null) {}

  /** Without an element or a point, the panel is released. */
  sync(element: HTMLElement | undefined, point: Coordinate | undefined): void {
    const map = this.map();
    if (!map || !element || !point) {
      this.release();
      return;
    }
    this.overlay ??= this.attach(map, element);
    this.overlay.setPositioning(positioningFor(map, point));
    this.overlay.setPosition(point);
    // Two frames: the panel must be drawn before it can be measured.
    requestAnimationFrame(() => requestAnimationFrame(() => this.bringIntoView()));
  }

  release(): void {
    this.resizes?.disconnect();
    this.resizes = null;
    if (this.overlay) {
      this.map()?.removeOverlay(this.overlay);
      this.overlay = null;
    }
  }

  private attach(map: Map, element: HTMLElement): Overlay {
    const overlay = new Overlay({ element, stopEvent: true, insertFirst: false });
    map.addOverlay(overlay);
    this.resizes = new ResizeObserver(() => this.bringIntoView());
    this.resizes.observe(element);
    return overlay;
  }

  private bringIntoView(): void {
    if (this.overlay?.getPosition() && this.overlay.getElement()?.offsetWidth) {
      this.overlay.panIntoView(PAN_INTO_VIEW);
    }
  }
}

/** The panel opens towards the side with room. */
function positioningFor(map: Map, point: Coordinate): Positioning {
  const pixel = map.getPixelFromCoordinate(point);
  const size = map.getSize();
  if (!pixel || !size) {
    return 'bottom-left';
  }
  const horizontal = size[0] < NARROW_MAP_PX ? 'center' : pixel[0] > size[0] / 2 ? 'right' : 'left';
  const vertical = pixel[1] < size[1] / 2 ? 'top' : 'bottom';
  return `${vertical}-${horizontal}`;
}
