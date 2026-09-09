import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * Ícono local.
 *
 * <p>Envuelve el sistema de máscaras CSS heredado de la guía
 * (`.material-icons` + `.mi-*`, definidos en `src/fonts/fonts.css`). Los SVG se
 * sirven desde `assets/icons/`: ningún ícono viaja por un CDN, de modo que la
 * interfaz se ve igual con o sin salida a internet.
 *
 * <p>Accesibilidad: sin `etiqueta` el ícono es decorativo y se oculta a los
 * lectores de pantalla; con ella se anuncia como imagen. Es importante porque
 * varios controles del visor son solo icónicos.
 */
@Component({
  selector: 'app-icono',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span
      [class]="clases()"
      [attr.role]="etiqueta() ? 'img' : null"
      [attr.aria-label]="etiqueta() ?? null"
      [attr.aria-hidden]="etiqueta() ? null : 'true'"
    ></span>
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
    }
  `,
})
export class IconoComponent {
  /** Nombre del archivo SVG sin extensión, p. ej. `colorize`. */
  readonly nombre = input.required<string>();

  /** Texto alternativo. Omitir cuando el ícono acompaña a un texto visible. */
  readonly etiqueta = input<string | undefined>(undefined);

  protected readonly clases = computed(() => `material-icons mi-${this.nombre()}`);
}
