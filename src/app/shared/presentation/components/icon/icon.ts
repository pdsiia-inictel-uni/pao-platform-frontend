import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Local icon. */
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
