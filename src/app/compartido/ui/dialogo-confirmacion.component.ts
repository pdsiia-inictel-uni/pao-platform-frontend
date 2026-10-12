import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  input,
  output,
  viewChild,
} from '@angular/core';

import { IconoComponent } from './icono.component';

/**
 * Diálogo de confirmación para acciones irreversibles.
 *
 * <p><strong>Sobre `&lt;dialog&gt;` nativo y no un div con posición fija.</strong>
 * El elemento nativo trae gratis lo que un div obliga a reimplementar mal: el
 * foco queda atrapado dentro mientras está abierto, Escape lo cierra, el resto
 * de la página queda inerte para lectores de pantalla, y se pinta en la capa
 * superior del navegador —por encima del mapa y de cualquier `z-index`, sin
 * competir con ellos—.
 *
 * <p><strong>Lo que se destruye se enumera.</strong> Un «¿está seguro?» a secas
 * no informa de nada: quien lo lee ya sabía que iba a borrar algo. Lo útil es
 * decir QUÉ desaparece y qué no, y por eso el detalle se pasa como contenido.
 *
 * <p><strong>El botón peligroso no tiene el foco inicial.</strong> Lo tiene
 * Cancelar. Si el foco cayera en «Eliminar», un Intro de inercia —el mismo que
 * abrió el diálogo— borraría el proyecto sin que nadie leyera nada.
 */
@Component({
  selector: 'app-dialogo-confirmacion',
  standalone: true,
  imports: [IconoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #dialogo class="dialogo" (close)="cancelar.emit()" (cancel)="cancelar.emit()">
      <header class="dialogo__cabecera">
        <span class="dialogo__icono" [class.dialogo__icono--peligro]="peligroso()">
          <app-icono [nombre]="peligroso() ? 'warning_amber' : 'info'" />
        </span>
        <h2>{{ titulo() }}</h2>
      </header>

      <div class="dialogo__cuerpo">
        <p class="dialogo__mensaje">{{ mensaje() }}</p>
        <ng-content />
      </div>

      <footer class="dialogo__acciones">
        <button type="button" class="btn btn--suave" #cancelarBtn (click)="cerrar()">
          {{ textoCancelar() }}
        </button>
        <button type="button"
                class="btn"
                [class.btn--peligro]="peligroso()"
                [class.btn--primario]="!peligroso()"
                [disabled]="ocupado()"
                (click)="confirmar.emit()">
          <app-icono [nombre]="ocupado() ? 'hourglass_empty' : (peligroso() ? 'delete' : 'check_circle')" />
          {{ ocupado() ? 'Eliminando…' : textoConfirmar() }}
        </button>
      </footer>
    </dialog>
  `,
  styles: `
    .dialogo {
      width: min(28rem, calc(100vw - 2rem));
      margin: auto;
      padding: 0;
      color: var(--ink);
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
      box-shadow: var(--shadow-xl);
    }

    .dialogo::backdrop { background: rgba(15, 23, 42, 0.45); }

    .dialogo__cabecera {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 18px 20px 8px;
    }

    .dialogo__cabecera h2 { margin: 0; font-size: 16px; }

    .dialogo__icono {
      display: inline-flex;
      padding: 8px;
      font-size: 20px;
      color: var(--pri);
      background: var(--pri-bg);
      border-radius: 50%;
    }

    .dialogo__icono--peligro { color: var(--danger); background: var(--danger-bg); }

    .dialogo__cuerpo { padding: 0 20px; }

    .dialogo__mensaje { margin: 0; font-size: 13.5px; line-height: 1.5; }

    .dialogo__acciones {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      padding: 18px 20px 20px;
    }
  `,
})
export class DialogoConfirmacionComponent {
  readonly abierto = input(false);
  readonly titulo = input.required<string>();
  readonly mensaje = input.required<string>();
  readonly textoConfirmar = input('Confirmar');
  readonly textoCancelar = input('Cancelar');
  readonly peligroso = input(false);
  readonly ocupado = input(false);

  readonly confirmar = output<void>();
  readonly cancelar = output<void>();

  private readonly dialogo = viewChild<ElementRef<HTMLDialogElement>>('dialogo');
  private readonly cancelarBtn = viewChild<ElementRef<HTMLButtonElement>>('cancelarBtn');

  constructor() {
    effect(() => {
      const el = this.dialogo()?.nativeElement;
      if (!el) {
        return;
      }
      if (this.abierto() && !el.open) {
        // `showModal` y no `show`: es lo que activa el backdrop, el atrapado de
        // foco y la inercia del resto de la página.
        el.showModal();
        // El foco arranca en Cancelar, nunca en el botón destructivo.
        queueMicrotask(() => this.cancelarBtn()?.nativeElement.focus());
      } else if (!this.abierto() && el.open) {
        el.close();
      }
    });
  }

  /** Cierra por el camino del propio elemento, que emite `close`. */
  protected cerrar(): void {
    this.dialogo()?.nativeElement.close();
  }
}
