import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { CapaResumen } from '../../../catalogo/domain/capa-raster.model';
import { CargaEnSesion } from '../../../cargas/domain/carga.model';
import { IdMapaBase } from '../../infrastructure/mapas-base.config';
import { IconoComponent } from '../../../../compartido/ui/icono.component';
import { CargandoComponent } from '../../../../compartido/ui/cargando.component';
import { SelectorMapaBaseComponent } from './selector-mapa-base.component';

/**
 * Selector de capa ráster y de mapa base.
 *
 * <p>Solo una ortofoto visible a la vez, deliberadamente: superponer dos
 * ortofotos con canal alfa produce colores mezclados que se leerían como
 * mediciones, y la consulta de píxel dejaría de tener una capa a la que
 * referirse sin ambigüedad. Esa invariante sigue vigente con las cargas de la
 * fase 5: el catálogo y «mis cargas» son dos listas, pero comparten una única
 * selección, así que conmutar entre ellas es exactamente lo mismo que conmutar
 * entre dos capas del catálogo.
 *
 * <p><strong>Aquí ya no hay control de opacidad.</strong> Es la misma invariante
 * llevada hasta el final: una ortofoto traslúcida mezcla su color con el del
 * mapa base, y ese color mezclado es indistinguible a la vista del valor real
 * del píxel. En un visor de análisis eso no es un ajuste estético, es una
 * lectura falsa. La ortofoto se dibuja siempre opaca y lo que se ve es lo que la
 * consulta de píxel devuelve.
 */
@Component({
  selector: 'app-control-capas',
  standalone: true,
  imports: [IconoComponent, CargandoComponent, RouterLink, SelectorMapaBaseComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="capas" aria-labelledby="control-capas-titulo">

      <header class="capas__cabecera">
        <app-icono nombre="layers" />
        <h2 id="control-capas-titulo">Capas disponibles</h2>
      </header>

      @if (cargando()) {
        <app-cargando mensaje="Cargando catálogo…" />
      } @else if (capas().length === 0) {
        <p class="capas__vacio">
          No hay ortofotos publicadas en este momento.
        </p>
      } @else {
        <ul class="capas__lista">
          @for (capa of capas(); track capa.slug) {
            <li>
              <button
                type="button"
                class="capa"
                [class.capa--activa]="capa.slug === slugActivo()"
                [attr.aria-pressed]="capa.slug === slugActivo()"
                (click)="alternar(capa)"
              >
                <app-icono [nombre]="capa.slug === slugActivo() ? 'visibility' : 'visibility_off'" />
                <span class="capa__texto">
                  <span class="capa__titulo">{{ capa.titulo }}</span>
                  <span class="capa__meta">
                    @if (capa.fechaCaptura) {
                      <span>{{ capa.fechaCaptura }}</span>
                    }
                    @if (capa.gsdCm) {
                      <span>· {{ capa.gsdCm }} cm/px</span>
                    }
                    <span>· EPSG:{{ capa.sridNativo }}</span>
                  </span>
                </span>
              </button>

              <a
                class="capa__ficha"
                [routerLink]="['/capas', capa.slug]"
                [attr.aria-label]="'Ver ficha de ' + capa.titulo"
              >
                <app-icono nombre="info" />
              </a>
            </li>
          }
        </ul>
      }

      <!-- ══ Mis cargas (fase 5) ══════════════════════════════════════════
           Sección aparte y nunca mezclada con el catálogo: lo que aquí se ve
           no lo ve nadie más y solo quien lo subió puede borrarlo. Presentarlo
           junto a las capas oficiales sugeriría que la ortofoto quedó publicada
           para todos, que es justo lo que no ocurre.
      ═══════════════════════════════════════════════════════════════════════ -->
      @if (cargas().length > 0) {
        <div class="cargas">
          <div class="cargas__cabecera">
            <app-icono nombre="inventory_2" />
            <h3>Mis cargas</h3>
            <span class="cargas__contador">{{ cargas().length }}</span>
          </div>

          <!--
            El texto dice explícitamente que la carga permanece. Antes anunciaba
            que se eliminaba sola, y dejar ese mensaje ahora sería peor que no
            tener ninguno: alguien confiaría en una limpieza que ya no ocurre.
          -->
          <p class="cargas__nota">
            Solo visibles desde este navegador. Permanecen publicadas hasta que
            las elimine con el botón de borrar.
          </p>

          <ul class="capas__lista">
            @for (carga of cargas(); track carga.capa.slug) {
              <li>
                <button
                  type="button"
                  class="capa"
                  [class.capa--activa]="carga.capa.slug === slugActivo()"
                  [attr.aria-pressed]="carga.capa.slug === slugActivo()"
                  (click)="alternar(carga.capa)"
                >
                  <app-icono
                    [nombre]="carga.capa.slug === slugActivo() ? 'visibility' : 'visibility_off'"
                  />
                  <span class="capa__texto">
                    <span class="capa__titulo">{{ carga.capa.titulo }}</span>
                    <span class="capa__meta">
                      @if (carga.capa.gsdCm) {
                        <span>{{ carga.capa.gsdCm }} cm/px ·</span>
                      }
                      <span>EPSG:{{ carga.capa.sridNativo }}</span>
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  class="capa__eliminar"
                  [disabled]="eliminando() === carga.capa.slug"
                  [attr.aria-label]="'Eliminar ' + carga.capa.titulo"
                  [title]="'Eliminar ' + carga.capa.titulo"
                  (click)="cargaEliminada.emit(carga)"
                >
                  <app-icono nombre="delete" />
                </button>
              </li>
            }
          </ul>
        </div>
      }

      <!-- ── Mapa base ── -->
      <div class="ajuste">
        <app-selector-mapa-base
          [seleccionado]="mapaBase()"
          (seleccionCambiada)="mapaBaseCambiado.emit($event)"
        />
      </div>
    </section>
  `,
  styleUrl: './control-capas.component.scss',
})
export class ControlCapasComponent {

  readonly capas = input.required<readonly CapaResumen[]>();
  readonly slugActivo = input<string | null>(null);
  readonly cargando = input<boolean>(false);
  readonly mapaBase = input<IdMapaBase>('satelital');

  /** Ortofotos subidas desde este navegador (fase 5, requisito 7). */
  readonly cargas = input<readonly CargaEnSesion[]>([]);
  /** Slug cuya eliminación está en curso, para deshabilitar su botón. */
  readonly eliminando = input<string | null>(null);

  readonly capaSeleccionada = output<CapaResumen | null>();
  readonly mapaBaseCambiado = output<IdMapaBase>();
  readonly cargaEliminada = output<CargaEnSesion>();

  /** Un segundo clic sobre la capa activa la oculta. */
  protected alternar(capa: CapaResumen): void {
    this.capaSeleccionada.emit(capa.slug === this.slugActivo() ? null : capa);
  }
}
