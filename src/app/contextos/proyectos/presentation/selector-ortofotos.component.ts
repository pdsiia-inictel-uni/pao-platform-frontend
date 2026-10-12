import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { IconoComponent } from '../../../compartido/ui/icono.component';
import { CargandoComponent } from '../../../compartido/ui/cargando.component';
import { Ortofoto } from '../domain/proyecto.model';
import { TipoProducto } from '../../catalogo/domain/capa-raster.model';
import { RAMPA_INDICE } from '../../geovisor/infrastructure/estilos-wms';
import { formatearFecha } from '../../reportes/domain/vuelo.model';

/** Ícono de cada tipo de capa. El mismo que usa el formulario de subida. */
const ICONOS: Record<TipoProducto, string> = {
  ORTOMOSAICO: 'terrain',
  INDICE_VEGETACION: 'eco',
  MAPA_CALOR: 'whatshot',
  IMAGEN_SATELITAL: 'satellite',
};

/**
 * Capas del proyecto abierto, tal como las lista el servidor.
 *
 * <p><strong>Cada una dice qué es y de qué vuelo.</strong> Es lo que hace que dos
 * capas del mismo proyecto se distingan cuando comparten nombre, que es el caso
 * normal y no la excepción: el software emisor las llama todas igual.
 *
 * <p>Una visible a la vez: superponer dos capas con canal alfa produce colores
 * mezclados que se leerían como mediciones, y la consulta de píxel dejaría de
 * tener una capa a la que referirse sin ambigüedad.
 *
 * <p>Cuando la capa activa es un índice de vegetación se muestra su rampa: el
 * color por sí solo no dice si un verde es 0,4 o 0,9.
 */
@Component({
  selector: 'app-selector-ortofotos',
  standalone: true,
  imports: [IconoComponent, CargandoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="panel-seccion" aria-labelledby="capas-titulo">
      <header class="panel-seccion__cabecera">
        <h2 id="capas-titulo" class="panel-seccion__titulo">Capas</h2>
        @if (!cargando()) {
          <span class="panel-seccion__cuenta">{{ ortofotos().length }}</span>
        }
      </header>

      @if (cargando()) {
        <app-cargando mensaje="Cargando capas…" />
      } @else if (ortofotos().length === 0) {
        <p class="panel-texto">
          Este proyecto aún no tiene capas. Súbalas desde «Añadir archivos»:
          ortomosaicos, índices de vegetación, mapas de calor o imágenes satelitales.
        </p>
      } @else {
        <ul class="panel-lista">
          @for (o of ortofotos(); track o.slug) {
            <li>
              <button
                type="button"
                class="panel-fila"
                [class.panel-fila--activa]="o.slug === slugActivo()"
                [attr.aria-pressed]="o.slug === slugActivo()"
                [title]="o.slug === slugActivo() ? 'Ocultar la capa' : 'Mostrar la capa en el mapa'"
                (click)="alternar(o)"
              >
                <app-icono class="panel-fila__icono" [nombre]="icono(o)" />
                <span class="panel-fila__texto">
                  <span class="panel-fila__titulo">{{ o.titulo }}</span>
                  <span class="panel-fila__meta">
                    <span class="tipo">{{ o.etiquetaTipo }}</span>
                    @if (o.codigoVuelo) {
                      <span class="panel-codigo">{{ o.codigoVuelo }}</span>
                    }
                    @if (o.fechaCaptura) {
                      <span>{{ fecha(o.fechaCaptura) }}</span>
                    }
                    @if (o.gsdCm) {
                      <span>{{ o.gsdCm }} cm/px</span>
                    }
                  </span>
                </span>
                <app-icono class="panel-fila__ojo"
                           [nombre]="o.slug === slugActivo() ? 'visibility' : 'visibility_off'" />
              </button>
            </li>
          }
        </ul>

        @if (indiceActivo()) {
          <div class="leyenda">
            <p class="leyenda__titulo">Índice de vegetación</p>
            <div class="rampa" role="img" aria-label="Escala del índice, de −1 a 1"
                 [style.background-image]="degradado()"></div>
            <div class="rampa__marcas" aria-hidden="true">
              <span>−1</span><span>0</span><span>0,5</span><span>1</span>
            </div>
            <p class="leyenda__nota">
              Valores altos (verde) indican vegetación densa y vigorosa; los bajos,
              suelo desnudo o agua. Las zonas sin dato no se pintan.
            </p>
          </div>
        }
      }
    </section>
  `,
  styles: `
    .panel-fila__ojo { font-size: 18px; color: var(--subtle); }
    .panel-fila--activa .panel-fila__ojo { color: var(--pri); }

    .tipo {
      padding: 1px 6px;
      font-size: 10.5px;
      font-weight: 600;
      color: var(--ink-secondary);
      background: var(--bg-alt);
      border-radius: var(--radius-full);
    }

    /* El separador «·» del panel no debe aparecer tras la etiqueta de tipo. */
    .panel-fila__meta > .tipo + span::before { content: none; margin-right: 0; }

    .leyenda {
      margin-top: 14px;
      padding-top: 14px;
      border-top: 1px dashed var(--border);
    }

    .leyenda__titulo {
      margin: 0 0 8px;
      font-size: 12px;
      font-weight: 600;
      color: var(--ink-secondary);
    }

    .rampa {
      height: 10px;
      border-radius: 3px;
    }

    .rampa__marcas {
      display: flex;
      justify-content: space-between;
      margin-top: 4px;
      font-size: 10.5px;
      font-variant-numeric: tabular-nums;
      color: var(--muted);
    }

    .leyenda__nota {
      margin: 8px 0 0;
      font-size: 11.5px;
      line-height: 1.45;
      color: var(--muted);
    }
  `,
})
export class SelectorOrtofotosComponent {
  readonly ortofotos = input.required<readonly Ortofoto[]>();
  readonly cargando = input(false);
  readonly slugActivo = input<string | null>(null);

  /** `null` significa «apagar la capa». */
  readonly seleccionar = output<Ortofoto | null>();

  protected readonly fecha = formatearFecha;

  /** La capa visible se pinta con la rampa del índice: hay que explicarla. */
  protected readonly indiceActivo = computed(() =>
    this.ortofotos().some(
      (o) => o.slug === this.slugActivo() && o.representacion === 'RAMPA_INDICE',
    ),
  );

  /** El degradado se construye con los MISMOS tramos que el estilo del mapa. */
  protected readonly degradado = computed(() => {
    const tramos = RAMPA_INDICE.map(
      (t) => `${t.color} ${Math.round(((t.valor + 1) / 2) * 100)}%`,
    );
    return `linear-gradient(to right, ${tramos.join(', ')})`;
  });

  protected icono(o: Ortofoto): string {
    return ICONOS[o.tipoProducto] ?? 'layers';
  }

  protected alternar(o: Ortofoto): void {
    this.seleccionar.emit(o.slug === this.slugActivo() ? null : o);
  }
}
