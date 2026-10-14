import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * Local icon.
 *
 * <p>Wraps the CSS mask system (`.material-icons` + `.mi-*`, defined in
 * `src/fonts/fonts.css`). The SVGs are served from `assets/icons/`: no icon
 * travels through a CDN, so the interface looks the same with or without
 * internet access.
 *
 * <p>Accessibility: without `label` the icon is decorative and hidden from
 * screen readers; with it, it is announced as an image. It matters because
 * several controls of the viewer are icon-only.
 */
@Component({
  selector: 'app-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span
      [class]="classes()"
      [attr.role]="label() ? 'img' : null"
      [attr.aria-label]="label() ?? null"
      [attr.aria-hidden]="label() ? null : 'true'"
    ></span>
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
    }
  `,
})
export class Icon {
  /** Name of the SVG file without extension, e.g. `colorize`. */
  readonly name = input.required<string>();

  /** Alternative text. Omit it when the icon goes with a visible text. */
  readonly label = input<string | undefined>(undefined);

  protected readonly classes = computed(() => `material-icons mi-${this.name()}`);
}
