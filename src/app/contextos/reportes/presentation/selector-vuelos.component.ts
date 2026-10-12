import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { IconoComponent } from '../../../compartido/ui/icono.component';
import { CargandoComponent } from '../../../compartido/ui/cargando.component';
import { Vuelo, formatearFecha } from '../domain/vuelo.model';
import { LEYENDA } from '../infrastructure/capa-resultados.factory';

/**
 * Vuelos del proyecto y leyenda de la capa de resultados.
 *
 * <p><strong>Un vuelo a la vez.</strong> Dos vuelos de la misma zona se solapan
 * casi punto por punto sobre el terreno, así que superponerlos produciría una
 * nube en la que no se distingue de cuál es cada marca. La comparación entre
 * versiones es una pregunta —«¿mejoró la cobertura entre v4 y v5?»— y se
 * responde con cifras, no encimando dos capas.
 *
 * <p><strong>Los vuelos sin reporte se listan igual</strong>, desactivados y con
 * su estado. Ocultarlos daría a entender que no existen; mostrarlos deja claro
 * que existen y que les falta el PDF.
 */
@Component({
  selector: 'app-selector-vuelos',
  standalone: true,
  imports: [IconoComponent, CargandoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="panel-seccion" aria-labelledby="vuelos-titulo">
      <header class="panel-seccion__cabecera">
        <h2 id="vuelos-titulo" class="panel-seccion__titulo">Vuelos y resultados</h2>
        @if (!cargando()) {
          <span class="panel-seccion__cuenta">{{ vuelos().length }}</span>
        }
      </header>

      @if (cargando()) {
        <app-cargando mensaje="Cargando vuelos…" />
      } @else if (vuelos().length === 0) {
        <p class="panel-texto">
          Este proyecto todavía no tiene vuelos. Se registran solos al subir el
          reporte PDF de cada uno.
        </p>
      } @else {
        <ul class="panel-lista">
          @for (vuelo of vuelos(); track vuelo.flightId) {
            <li class="vuelo">
              <button
                type="button"
                class="panel-fila"
                [class.panel-fila--activa]="vuelo.flightId === vueloActivoId()"
                [disabled]="vuelo.reportStatus !== 'READY'"
                [attr.aria-pressed]="vuelo.flightId === vueloActivoId()"
                [title]="titulo(vuelo)"
                (click)="alternar(vuelo)"
              >
                <app-icono class="panel-fila__icono"
                           [nombre]="vuelo.flightId === vueloActivoId() ? 'visibility' : 'visibility_off'" />
                <span class="panel-fila__texto">
                  <span class="panel-fila__titulo panel-codigo">{{ vuelo.flightCode }}</span>
                  <span class="panel-fila__meta">
                    @if (vuelo.captureDate) {
                      <span>{{ fecha(vuelo.captureDate) }}</span>
                    }
                  </span>
                </span>
                <span class="estado" [class]="'estado estado--' + clase(vuelo)">
                  {{ etiquetaEstado(vuelo) }}
                </span>
              </button>

              <!--
                §11.1: la subida del PDF vive JUNTO al vuelo. Es una operación
                independiente de la ortofoto: el PDF es opcional y puede
                adjuntarse después.
              -->
              <label class="btn-icono" [title]="tituloSubida(vuelo)">
                <input class="visualmente-oculto" type="file" accept="application/pdf,.pdf"
                       [attr.aria-label]="tituloSubida(vuelo)"
                       [disabled]="subiendo() === vuelo.flightId"
                       (change)="alElegirArchivo(vuelo, $event)" />
                <app-icono [nombre]="subiendo() === vuelo.flightId
                    ? 'hourglass_empty'
                    : (vuelo.reportStatus ? 'refresh' : 'upload_file')" />
              </label>
            </li>
          }
        </ul>
      }

      @if (vueloActivoId() !== null) {
        <div class="leyenda">
          <p class="leyenda__titulo">Cobertura de aguajal por imagen (%)</p>
          <div class="rampa" role="img"
               [attr.aria-label]="'Escala de cobertura de 0 a más de ' + ultimoTramo + ' %'">
            @for (tramo of leyenda.cobertura; track tramo.color) {
              <span [style.background-color]="tramo.color"></span>
            }
          </div>
          <div class="rampa__marcas" aria-hidden="true">
            @for (tramo of leyenda.cobertura; track tramo.color) {
              <span>{{ tramo.hasta === null ? '≥ ' + tramo.desde : tramo.desde }}</span>
            }
          </div>

          <ul class="leyenda__categorias">
            <li>
              <span class="punto" [style.background-color]="leyenda.fallo"></span>
              <span><strong>Sin procesar</strong> — el vuelo cubrió el punto, pero no se pudo medir</span>
            </li>
            <li>
              <span class="punto" [style.background-color]="leyenda.pendiente"></span>
              <span><strong>Pendiente</strong> — el reporte la registra como pendiente</span>
            </li>
          </ul>

          @if (totalPuntos() !== null) {
            <dl class="cifras cifras--dos">
              <div><dt>Imágenes</dt><dd>{{ totalPuntos() }}</dd></div>
              <div>
                <dt>Sin procesar</dt>
                <dd [class.cifra--alerta]="fallidas() > 0">{{ fallidas() }}</dd>
              </div>
            </dl>
          }
        </div>
      }
    </section>
  `,
  styles: `
    .vuelo { display: flex; align-items: center; gap: 2px; }
    .vuelo .panel-fila { flex: 1 1 auto; min-width: 0; }

    /* ── Leyenda ── */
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
      display: grid;
      grid-template-columns: repeat(6, 1fr);
      height: 10px;
      overflow: hidden;
      border-radius: 3px;
    }

    .rampa__marcas {
      display: grid;
      grid-template-columns: repeat(6, 1fr);
      margin-top: 4px;
      font-size: 10.5px;
      font-variant-numeric: tabular-nums;
      color: var(--muted);
    }

    .leyenda__categorias {
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin: 12px 0 0;
      padding: 0;
    }

    .leyenda__categorias li {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      font-size: 12px;
      line-height: 1.4;
      color: var(--muted);
    }

    .leyenda__categorias strong { font-weight: 600; color: var(--ink); }

    .punto {
      flex-shrink: 0;
      width: 11px;
      height: 11px;
      margin-top: 3px;
      border: 2px solid #fff;
      border-radius: 50%;
      box-shadow: 0 0 0 1px var(--border);
    }
  `,
})
export class SelectorVuelosComponent {
  readonly vuelos = input.required<readonly Vuelo[]>();
  readonly cargando = input(false);
  readonly vueloActivoId = input<number | null>(null);
  readonly totalPuntos = input<number | null>(null);
  readonly fallidas = input(0);
  /** Vuelo cuyo reporte se está subiendo, para desactivar su botón. */
  readonly subiendo = input<number | null>(null);

  /** `null` significa «apagar la capa». */
  readonly seleccionar = output<Vuelo | null>();
  readonly subirReporte = output<{ vuelo: Vuelo; archivo: File }>();

  protected readonly leyenda = LEYENDA;
  protected readonly ultimoTramo = LEYENDA.cobertura[LEYENDA.cobertura.length - 1].desde;
  protected readonly fecha = formatearFecha;

  /**
   * Solo un reporte en READY tiene puntos que pintar: el botón de los demás está
   * desactivado. Un PROCESSING todavía no los ha escrito y un FAILED no los
   * tendrá nunca; dejarlo activo mostraría un mapa vacío sin explicar por qué.
   */
  protected alternar(vuelo: Vuelo): void {
    this.seleccionar.emit(vuelo.flightId === this.vueloActivoId() ? null : vuelo);
  }

  protected alElegirArchivo(vuelo: Vuelo, evento: Event): void {
    const entrada = evento.target as HTMLInputElement;
    const archivo = entrada.files?.[0];
    if (archivo) {
      this.subirReporte.emit({ vuelo, archivo });
    }
    // Se limpia para que elegir el MISMO archivo otra vez vuelva a disparar el
    // evento: sin esto, reintentar tras un fallo no haría nada.
    entrada.value = '';
  }

  protected tituloSubida(vuelo: Vuelo): string {
    return vuelo.reportStatus
      ? `Reemplazar el reporte de ${vuelo.flightCode} (se archiva el anterior)`
      : `Subir el reporte PDF de ${vuelo.flightCode}`;
  }

  /** Un reporte extraído pero aún sin indexar todavía no admite el chat. */
  protected clase(vuelo: Vuelo): string {
    if (vuelo.reportStatus === 'READY' && vuelo.indexStatus === 'FAILED') {
      return 'fallido';
    }
    if (vuelo.reportStatus === 'READY' && vuelo.indexStatus && vuelo.indexStatus !== 'READY') {
      return 'pendiente';
    }
    switch (vuelo.reportStatus) {
      case 'READY': return 'listo';
      case 'FAILED': return 'fallido';
      case null: return 'ausente';
      default: return 'pendiente';
    }
  }

  protected etiquetaEstado(vuelo: Vuelo): string {
    if (vuelo.reportStatus === 'READY' && vuelo.indexStatus === 'FAILED') {
      return 'Sin índice';
    }
    if (vuelo.reportStatus === 'READY' && vuelo.indexStatus && vuelo.indexStatus !== 'READY') {
      return 'Indexando';
    }
    switch (vuelo.reportStatus) {
      case 'READY': return 'Con reporte';
      case 'FAILED': return 'Con error';
      case 'PROCESSING': return 'Procesando';
      case 'PENDING': return 'En cola';
      default: return 'Sin reporte';
    }
  }

  protected titulo(vuelo: Vuelo): string {
    if (vuelo.reportStatus === 'READY') {
      return `Ver los resultados de ${vuelo.flightCode}`;
    }
    if (vuelo.reportStatus === null) {
      return 'Este vuelo aún no tiene reporte PDF cargado';
    }
    if (vuelo.reportStatus === 'FAILED') {
      return 'El reporte de este vuelo no se pudo procesar';
    }
    return 'El reporte se está procesando';
  }
}
