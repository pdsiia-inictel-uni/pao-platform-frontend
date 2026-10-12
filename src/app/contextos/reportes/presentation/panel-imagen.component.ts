import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { IconoComponent } from '../../../compartido/ui/icono.component';
import { PropiedadesImagen } from '../domain/vuelo.model';
import { colorDeEstado } from '../infrastructure/capa-resultados.factory';

/** Métricas de una imagen del vuelo, ancladas a su punto en el mapa. */
@Component({
  selector: 'app-panel-imagen',
  standalone: true,
  imports: [IconoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="panel" [class.panel--fallo]="esFallo()">
      <header class="panel__cabecera">
        <span class="panel__punto" [style.background]="color()"></span>
        <div class="panel__identidad">
          <h3 class="panel__titulo">Imagen {{ datos().image_index }}</h3>
          <p class="panel__archivo" [title]="datos().filename">{{ datos().filename }}</p>
        </div>
        <button type="button" class="panel__cerrar" (click)="cerrar.emit()" aria-label="Cerrar">
          <app-icono nombre="close" />
        </button>
      </header>

      @if (esFallo()) {
        <!--
          El texto importa. «Sin datos» sugeriría que no hay nada ahí; lo que
          ocurre es que el dron SÍ voló ese punto y el procesamiento no pudo
          medirlo. Y un 0 % sería directamente falso.
        -->
        <p class="panel__aviso">
          <app-icono nombre="warning_amber" />
          El vuelo cubrió este punto, pero el procesamiento no pudo medirlo.
          No hay cobertura, área ni conteo de árboles.
        </p>
      } @else {
        <dl class="panel__metricas">
          <div>
            <dt>Cobertura</dt>
            <dd>{{ numero(datos().cobertura_pct, 2) }} <span>%</span></dd>
          </div>
          <div>
            <dt>Área de aguajal</dt>
            <dd>{{ numero(datos().area_m2, 2) }} <span>m²</span></dd>
          </div>
          <div>
            <dt>Árboles</dt>
            <dd>{{ datos().arboles_count ?? '—' }}</dd>
          </div>
        </dl>
      }

      <footer class="panel__pie">
        <span class="panel__coord">{{ coordenada() }}</span>
      </footer>
    </article>
  `,
  styles: `
    .panel {
      min-width: 15rem; max-width: 19rem;
      background: var(--card); color: var(--ink);
      border: 1px solid var(--border); border-radius: var(--radius-sm);
      box-shadow: var(--shadow-xl);
      padding: .7rem .8rem; font-size: .82rem;
    }
    .panel--fallo { border-color: rgba(220, 38, 38, .5); }

    .panel__cabecera { display: flex; align-items: flex-start; gap: .5rem; }
    .panel__punto { flex: 0 0 auto; width: .8rem; height: .8rem; border-radius: 50%;
                    margin-top: .2rem; border: 1px solid rgba(255, 255, 255, .9); }
    .panel__identidad { flex: 1 1 auto; min-width: 0; }
    .panel__titulo { margin: 0; font-size: .9rem; font-weight: 600; }
    .panel__archivo { margin: .1rem 0 0; font-size: .7rem; opacity: .7;
                      overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

    .panel__cerrar { flex: 0 0 auto; background: transparent; border: 0; cursor: pointer;
                     color: inherit; opacity: .6; padding: .1rem; line-height: 0;
                     font-size: 18px; }
    .panel__cerrar:hover { opacity: 1; }

    .panel__aviso { display: flex; gap: .4rem; align-items: flex-start;
                    margin: .6rem 0 0; padding: .5rem .6rem; border-radius: .4rem;
                    background: var(--danger-bg); color: #b91c1c; font-size: .78rem; }
    .panel__aviso app-icono { flex: 0 0 auto; font-size: 16px; }

    .panel__metricas { display: grid; grid-template-columns: 1fr 1fr 1fr;
                       gap: .5rem; margin: .7rem 0 0; }
    .panel__metricas div { min-width: 0; }
    .panel__metricas dt { font-size: .68rem; text-transform: uppercase;
                          letter-spacing: .03em; opacity: .65; }
    .panel__metricas dd { margin: .15rem 0 0; font-size: .95rem; font-weight: 600;
                          font-variant-numeric: tabular-nums; }
    .panel__metricas dd span { font-size: .7rem; font-weight: 400; opacity: .7; }

    .panel__pie { margin-top: .6rem; padding-top: .5rem;
                  border-top: 1px solid rgba(127, 127, 127, .2); }
    .panel__coord { font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
                    font-size: .7rem; opacity: .75; }
  `,
})
export class PanelImagenComponent {
  readonly datos = input.required<PropiedadesImagen>();
  readonly lon = input.required<number>();
  readonly lat = input.required<number>();

  readonly cerrar = output<void>();

  protected readonly esFallo = computed(() => this.datos().estado !== 'OK');

  protected readonly color = computed(() =>
    colorDeEstado(this.datos().estado, this.datos().cobertura_pct),
  );

  protected readonly coordenada = computed(
    () => `${this.lat().toFixed(6)}, ${this.lon().toFixed(6)}`,
  );

  /** `—` y no `0` cuando falta el dato: son cosas distintas y se leen distinto. */
  protected numero(valor: number | null, decimales: number): string {
    return valor === null ? '—' : valor.toFixed(decimales);
  }
}
