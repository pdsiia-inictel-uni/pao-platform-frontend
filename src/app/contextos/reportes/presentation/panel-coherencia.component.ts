import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { IconoComponent } from '../../../compartido/ui/icono.component';
import { Ortofoto } from '../../proyectos/domain/proyecto.model';
import { Gravedad, Validacion } from '../domain/vuelo.model';

/**
 * Coherencia entre el reporte y la ortofoto del vuelo (§11.2).
 *
 * <p><strong>Qué error hace visible.</strong> Que la ortofoto publicada para un
 * vuelo sea la de otro. No rompe nada: el mapa se pinta, los puntos se pintan,
 * todo funciona — y lo que se está mirando no es el terreno del que habla el
 * reporte. Sin este panel no habría forma de enterarse.
 *
 * <p><strong>El estado correcto ocupa una línea.</strong> Un «todo correcto»
 * aparatoso se vuelve invisible en una semana, y entonces tampoco se ve el día
 * que pone otra cosa. Los avisos, en cambio, ocupan sitio.
 */
@Component({
  selector: 'app-panel-coherencia',
  standalone: true,
  imports: [IconoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (validacion(); as v) {
      <section class="panel-seccion" aria-labelledby="coherencia-titulo">
        <header class="panel-seccion__cabecera">
          <h2 id="coherencia-titulo" class="panel-seccion__titulo">Reporte y ortofoto</h2>
        </header>

        @if (peor() === 'CORRECTO') {
          <p class="correcto">
            <app-icono nombre="check_circle" />
            La ortofoto corresponde con el reporte.
          </p>
        } @else {
          <div class="aviso" [class.aviso--grave]="peor() === 'GRAVE'" role="status">
            <app-icono [nombre]="peor() === 'GRAVE' ? 'error_outline' : 'warning_amber'" />
            <div>
              <p class="aviso__titulo">
                {{ peor() === 'GRAVE' ? 'Revise la ortofoto' : 'Comprobación del vuelo' }}
              </p>
              <ul class="aviso__hallazgos">
                @for (h of v.hallazgos; track h.codigo) {
                  <li>{{ h.mensaje }}</li>
                }
              </ul>
            </div>
          </div>

          <!--
            Vincular desde aquí: es el sitio donde el usuario se entera de que
            falta, y obligarle a buscar otra pantalla para resolverlo es donde se
            abandona la tarea.
          -->
          @if (necesitaVincular() && candidatas().length > 0) {
            <p class="panel-texto vincular">Vincule una ortofoto del proyecto a este vuelo:</p>
            <ul class="panel-lista">
              @for (o of candidatas(); track o.slug) {
                <li>
                  <button type="button" class="panel-fila" [disabled]="vinculando() === o.slug"
                          (click)="vincular.emit(o.slug)">
                    <app-icono class="panel-fila__icono"
                               [nombre]="vinculando() === o.slug ? 'hourglass_empty' : 'layers'" />
                    <span class="panel-fila__texto">
                      <span class="panel-fila__titulo">{{ o.titulo }}</span>
                      <span class="panel-fila__meta">
                        <span>vinculada a <span class="panel-codigo">{{ o.codigoVuelo }}</span></span>
                      </span>
                    </span>
                    <span class="vincular__accion">Vincular</span>
                  </button>
                </li>
              }
            </ul>
          }
        }

        <!-- Lo comparado, siempre disponible: un aviso que no se puede
             comprobar obliga a creérselo. -->
        <details class="comparado">
          <summary>Ver qué se comparó</summary>
          <dl>
            <dt>El reporte declara</dt>
            <dd>
              @for (a of declarados(); track a) { <span>{{ a }}</span> }
            </dd>
            <dt>Publicado en este vuelo</dt>
            <dd>
              @if (v.publicadas.length === 0) {
                <span class="comparado__vacio">nada</span>
              } @else {
                @for (o of v.publicadas; track o.slug) { <span>{{ o.titulo }}</span> }
              }
            </dd>
          </dl>
        </details>
      </section>
    }
  `,
  styles: `
    .correcto {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 0;
      font-size: 12.5px;
      color: var(--success);
    }

    .correcto app-icono { font-size: 17px; }

    .aviso {
      display: flex;
      gap: 10px;
      padding: 10px 12px;
      background: #FFFBEB;
      border: 1px solid #FDE68A;
      border-left: 3px solid var(--warning);
      border-radius: 6px;
    }

    .aviso > app-icono { flex-shrink: 0; margin-top: 1px; font-size: 18px; color: var(--warning); }

    .aviso--grave {
      background: var(--danger-bg);
      border-color: #FECACA;
      border-left-color: var(--danger);
    }

    .aviso--grave > app-icono { color: var(--danger); }

    .aviso__titulo {
      margin: 0;
      font-size: 13px;
      font-weight: 600;
      color: var(--ink);
    }

    .aviso__hallazgos {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin: 4px 0 0;
      padding-left: 16px;
    }

    .aviso__hallazgos li { font-size: 12.5px; line-height: 1.45; }

    .vincular { margin: 12px 0 6px; }

    .vincular__accion {
      font-size: 12px;
      font-weight: 600;
      color: var(--pri);
    }

    .comparado { margin-top: 12px; font-size: 12px; }

    .comparado summary {
      cursor: pointer;
      color: var(--muted);
    }

    .comparado summary:hover { color: var(--ink); }

    .comparado dl { display: grid; gap: 4px; margin: 8px 0 0; }

    .comparado dt {
      margin-top: 4px;
      font-size: 10.5px;
      font-weight: 600;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--muted);
    }

    .comparado dd { display: flex; flex-wrap: wrap; gap: 4px; margin: 0; }

    .comparado dd span {
      padding: 1px 6px;
      font-family: var(--mono);
      font-size: 11px;
      background: var(--bg-alt);
      border: 1px solid var(--border);
      border-radius: 4px;
    }

    .comparado dd .comparado__vacio {
      font-family: var(--font);
      font-style: italic;
      color: var(--muted);
      background: transparent;
      border: 0;
    }
  `,
})
export class PanelCoherenciaComponent {
  readonly validacion = input<Validacion | null>(null);
  /** Ortofotos del proyecto: las candidatas a vincularse con el vuelo. */
  readonly ortofotos = input<readonly Ortofoto[]>([]);
  readonly vinculando = input<string | null>(null);

  readonly vincular = output<string>();

  /** La peor gravedad manda: es la que decide el color y el titular. */
  protected readonly peor = computed<Gravedad>(() => {
    const hallazgos = this.validacion()?.hallazgos ?? [];
    if (hallazgos.some((h) => h.gravedad === 'GRAVE')) return 'GRAVE';
    if (hallazgos.some((h) => h.gravedad === 'AVISO')) return 'AVISO';
    return 'CORRECTO';
  });

  protected readonly declarados = computed(() =>
    Object.values(this.validacion()?.declarados ?? {}).sort(),
  );

  protected readonly necesitaVincular = computed(() =>
    (this.validacion()?.hallazgos ?? []).some((h) => h.codigo === 'SIN_ORTOFOTO'),
  );

  /** Las del proyecto que aún no están publicadas para este vuelo. */
  protected readonly candidatas = computed(() => {
    const yaVinculadas = new Set((this.validacion()?.publicadas ?? []).map((o) => o.slug));
    return this.ortofotos().filter((o) => !yaVinculadas.has(o.slug));
  });
}
