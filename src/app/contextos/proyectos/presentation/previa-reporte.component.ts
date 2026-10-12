import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { IconoComponent } from '../../../compartido/ui/icono.component';
import { formatearFecha } from '../../reportes/domain/vuelo.model';
import { PreviaReporte } from '../domain/proyecto.model';

const ARCHIVOS: Record<string, string> = {
  heatmap_visual: 'Heatmap visual',
  raster_cobertura: 'Ráster de cobertura',
  kml: 'KML',
  kmz: 'KMZ',
};

/** «77288.57» → «77 288,57»: el mismo formato que el propio reporte. */
export function cifra(valor: string | null): string {
  if (valor === null || valor === '') {
    return '—';
  }
  if (!/^-?\d+(\.\d+)?$/.test(valor)) {
    return valor;
  }
  const [entero, decimales] = valor.split('.');
  const signo = entero.startsWith('-') ? '-' : '';
  const digitos = entero.replace('-', '').replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return signo + digitos + (decimales ? ',' + decimales : '');
}

/**
 * Vista previa de un reporte PDF ANTES de registrarlo.
 *
 * <p>El usuario ve las páginas tal como están en el PDF y, al lado, lo que el
 * sistema leyó de ellas: el vuelo, las cifras del resumen —las ilegibles,
 * marcadas como tales— y las advertencias. Es el momento de detectar que se
 * eligió el PDF de otro vuelo, antes de que nada quede registrado.
 *
 * <p>Solo al confirmar el reporte pasa a ser del vuelo; cuando termina de
 * extraerse e indexarse, se activa el chat sobre el PDF.
 *
 * <p>Las páginas llegan como PNG renderizados por el servidor: la CSP prohíbe
 * incrustar un visor de PDF (`frame-src` y `object-src` en `'none'`), y una
 * imagen del propio origen cabe en `img-src 'self'` sin abrir nada.
 */
@Component({
  selector: 'app-previa-reporte',
  standalone: true,
  imports: [IconoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #dialogo class="previa" aria-labelledby="previa-titulo"
            (cancel)="alCancelar($event)">
      <header class="previa__cabecera">
        <app-icono class="previa__icono" nombre="picture_as_pdf" />
        <div class="previa__titulos">
          <h2 id="previa-titulo">Vista previa del reporte</h2>
          <p class="previa__archivo" [title]="previa().nombreArchivo">
            {{ previa().nombreArchivo }} · {{ tamano() }} · {{ previa().paginas }} páginas
          </p>
        </div>
      </header>

      <div class="previa__cuerpo">
        <!-- ── Páginas ── -->
        <section class="paginas" aria-label="Páginas del PDF">
          <div class="paginas__marco">
            <img [src]="urlPagina()(pagina())"
                 [alt]="'Página ' + pagina() + ' de ' + previa().paginas + ' del reporte'" />
          </div>
          <nav class="paginas__nav" aria-label="Navegación entre páginas">
            <button type="button" class="btn-icono" [disabled]="pagina() <= 1" (click)="irA(pagina() - 1)">
              <app-icono nombre="chevron_left" etiqueta="Página anterior" />
            </button>
            <span class="paginas__indicador" aria-live="polite">
              Página {{ pagina() }} de {{ previa().paginas }}
            </span>
            <button type="button" class="btn-icono" [disabled]="pagina() >= previa().paginas"
                    (click)="irA(pagina() + 1)">
              <app-icono nombre="chevron_right" etiqueta="Página siguiente" />
            </button>
          </nav>
        </section>

        <!-- ── Lo que se leyó ── -->
        <section class="datos" aria-label="Datos leídos del reporte">
          @if (codigoDistinto()) {
            <p class="alerta alerta--grave" role="alert">
              <app-icono nombre="warning_amber" />
              Este PDF es del vuelo «{{ previa().vuelo.codigo }}», no de «{{ vueloEsperado() }}».
              Si confirma, se registrará en el vuelo que dice el PDF.
            </p>
          }

          <div class="tarjeta">
            <h3>Vuelo</h3>
            <p class="vuelo__codigo panel-codigo">{{ previa().vuelo.codigo }}</p>
            <dl class="pares">
              @if (previa().vuelo.fechaCaptura; as f) {
                <dt>Fecha de captura</dt><dd>{{ fecha(f) }}</dd>
              }
              <dt>Zona / versión</dt>
              <dd>{{ previa().vuelo.zona ?? '—' }} / {{ previa().vuelo.version ?? '—' }}</dd>
              @if (previa().vuelo.carpetaOrigen; as c) {
                <dt>Carpeta</dt><dd class="partir">{{ c }}</dd>
              }
            </dl>
          </div>

          <div class="tarjeta">
            <h3>Imágenes</h3>
            <ul class="conteos">
              <li><strong>{{ previa().imagenes.total }}</strong> en total</li>
              <li class="conteos--ok"><strong>{{ previa().imagenes.ok }}</strong> procesadas</li>
              <li class="conteos--fallo"><strong>{{ previa().imagenes.fallo }}</strong> con fallo</li>
              @if (previa().imagenes.pendientes) {
                <li><strong>{{ previa().imagenes.pendientes }}</strong> pendientes</li>
              }
            </ul>
          </div>

          <div class="tarjeta">
            <h3>Resumen del reporte</h3>
            <table class="hechos">
              <tbody>
                @for (h of previa().hechos; track h.clave) {
                  <tr [class.hechos--ilegible]="!h.legible">
                    <th scope="row">{{ h.etiqueta }}</th>
                    <td>
                      @if (h.legible) {
                        {{ valor(h.valor) }} {{ h.unidad ?? '' }}
                      } @else {
                        <span class="ilegible" [title]="'Texto original: ' + (h.textoOriginal ?? '')">
                          <app-icono nombre="warning_amber" /> ilegible en el PDF
                        </span>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          @if (archivos().length) {
            <div class="tarjeta">
              <h3>Archivos declarados</h3>
              <ul class="lista">
                @for (a of archivos(); track a.tipo) {
                  <li><span class="lista__clave">{{ a.etiqueta }}</span> {{ a.nombre }}</li>
                }
              </ul>
            </div>
          }

          @if (previa().advertencias.length) {
            <div class="tarjeta">
              <h3>Advertencias de la lectura</h3>
              <ul class="lista">
                @for (a of previa().advertencias; track $index) {
                  <li class="alerta"><app-icono nombre="info" /> {{ a.mensaje }}</li>
                }
              </ul>
            </div>
          }

          @for (aviso of previa().avisos; track $index) {
            <p class="alerta alerta--info"><app-icono nombre="info" /> {{ aviso }}</p>
          }
        </section>
      </div>

      <footer class="previa__acciones">
        <p class="previa__nota">
          Al confirmar, el reporte se extrae y se indexa para el chat. Mientras tanto
          el vuelo aparece como «Procesando».
        </p>
        <button type="button" class="btn btn--suave" [disabled]="confirmando()" (click)="descartar.emit()">
          Descartar
        </button>
        <button type="button" class="btn btn--primario" [disabled]="confirmando()" (click)="confirmar.emit()">
          <app-icono [nombre]="confirmando() ? 'hourglass_empty' : 'check_circle'" />
          {{ confirmando() ? 'Confirmando…' : 'Confirmar reporte' }}
        </button>
      </footer>
    </dialog>
  `,
  styles: `
    .previa {
      width: min(68rem, calc(100vw - 2rem));
      max-height: calc(100vh - 2rem);
      padding: 0;
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
      background: var(--card);
      color: var(--ink);
      box-shadow: 0 24px 64px rgba(15, 23, 42, .3);
    }
    .previa[open] { display: flex; flex-direction: column; }
    .previa::backdrop { background: rgba(15, 23, 42, .55); }

    .previa__cabecera { display: flex; align-items: center; gap: .75rem;
                        padding: .9rem 1.1rem; border-bottom: 1px solid var(--border);
                        background: var(--bg-alt); }
    .previa__icono { font-size: 26px; color: var(--danger); }
    .previa__titulos { min-width: 0; }
    .previa__cabecera h2 { margin: 0; font-size: 1rem; }
    .previa__archivo { margin: .1rem 0 0; font-size: .78rem; color: var(--muted);
                       overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

    .previa__cuerpo { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
                      gap: 1rem; padding: 1rem 1.1rem; overflow: auto; min-height: 0; }
    @media (max-width: 900px) { .previa__cuerpo { grid-template-columns: 1fr; } }

    .paginas { display: flex; flex-direction: column; gap: .5rem; min-width: 0; }
    .paginas__marco { flex: 1 1 auto; overflow: auto; max-height: 64vh;
                      border: 1px solid var(--border); border-radius: var(--radius-sm);
                      background: #f1f5f9; }
    .paginas__marco img { display: block; width: 100%; height: auto; }
    .paginas__nav { display: flex; align-items: center; justify-content: center; gap: .75rem; }
    .paginas__indicador { font-size: .8rem; color: var(--ink-secondary); }

    .datos { display: flex; flex-direction: column; gap: .7rem; min-width: 0; }
    .tarjeta { padding: .7rem .8rem; border: 1px solid var(--border);
               border-radius: var(--radius-sm); background: var(--card); }
    .tarjeta h3 { margin: 0 0 .45rem; font-size: .72rem; font-weight: 700; color: var(--muted);
                  text-transform: uppercase; letter-spacing: .06em; }
    .vuelo__codigo { margin: 0 0 .35rem; font-size: .95rem; font-weight: 700; }

    .pares { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: .2rem .7rem;
             margin: 0; font-size: .8rem; }
    .pares dt { color: var(--muted); }
    .pares dd { margin: 0; }
    .partir { overflow-wrap: anywhere; }

    .conteos { display: flex; flex-wrap: wrap; gap: .4rem .9rem; margin: 0; padding: 0;
               list-style: none; font-size: .8rem; color: var(--ink-secondary); }
    .conteos strong { color: var(--ink); font-size: .95rem; }
    .conteos--ok strong { color: var(--success); }
    .conteos--fallo strong { color: var(--danger); }

    .hechos { width: 100%; border-collapse: collapse; font-size: .78rem; }
    .hechos th, .hechos td { padding: .28rem .2rem; border-bottom: 1px solid var(--border);
                             text-align: left; vertical-align: top; }
    .hechos th { font-weight: 500; color: var(--ink-secondary); }
    .hechos td { font-variant-numeric: tabular-nums; white-space: nowrap; }
    .hechos tr:last-child th, .hechos tr:last-child td { border-bottom: 0; }
    .hechos--ilegible { background: rgba(217, 119, 6, .08); }
    .ilegible { display: inline-flex; align-items: center; gap: .25rem;
                color: #b45309; font-weight: 600; cursor: help; }

    .lista { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column;
             gap: .3rem; font-size: .78rem; }
    .lista__clave { color: var(--muted); margin-right: .3rem; }

    .alerta { display: flex; gap: .4rem; align-items: flex-start; margin: 0;
              font-size: .78rem; line-height: 1.45; }
    .alerta app-icono { flex: 0 0 auto; font-size: 16px; color: var(--warning); }
    .alerta--info { padding: .5rem .65rem; border-radius: var(--radius-sm); background: var(--pri-bg); }
    .alerta--info app-icono { color: var(--pri); }
    .alerta--grave { padding: .6rem .7rem; border-radius: var(--radius-sm);
                     background: var(--danger-bg); color: #991b1b; font-weight: 600; }
    .alerta--grave app-icono { color: var(--danger); }

    .previa__acciones { display: flex; align-items: center; gap: .6rem; padding: .8rem 1.1rem;
                        border-top: 1px solid var(--border); background: var(--bg-alt); }
    .previa__nota { flex: 1 1 auto; margin: 0; font-size: .75rem; color: var(--muted); }
    @media (max-width: 600px) {
      .previa__acciones { flex-wrap: wrap; }
      .previa__nota { flex-basis: 100%; }
    }
  `,
})
export class PreviaReporteComponent {
  readonly previa = input.required<PreviaReporte>();
  /** Construye la URL de la página N; la decide quien conoce el proyecto. */
  readonly urlPagina = input.required<(pagina: number) => string>();
  /** Vuelo desde el que se pidió reemplazar el reporte, para avisar si el PDF es de otro. */
  readonly vueloEsperado = input<string | null>(null);
  readonly confirmando = input(false);

  readonly confirmar = output<void>();
  readonly descartar = output<void>();

  protected readonly pagina = signal(1);
  protected readonly fecha = formatearFecha;
  protected readonly valor = cifra;

  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');

  protected readonly tamano = computed(() => {
    const kb = this.previa().tamanoBytes / 1024;
    return kb < 1024 ? `${Math.round(kb)} KB` : `${(kb / 1024).toFixed(1).replace('.', ',')} MB`;
  });

  protected readonly archivos = computed(() =>
    Object.entries(this.previa().archivos).map(([tipo, nombre]) => ({
      tipo, nombre, etiqueta: ARCHIVOS[tipo] ?? tipo,
    })),
  );

  protected readonly codigoDistinto = computed(() => {
    const esperado = this.vueloEsperado();
    return esperado !== null && esperado !== this.previa().vuelo.codigo;
  });

  constructor() {
    // Modal nativo: atrapa el foco, bloquea el fondo y se cierra con Esc.
    afterNextRender(() => this.dialogo().nativeElement.showModal());
  }

  protected irA(numero: number): void {
    this.pagina.set(Math.min(Math.max(1, numero), this.previa().paginas));
  }

  /** Esc equivale a «Descartar», salvo mientras se confirma. */
  protected alCancelar(evento: Event): void {
    evento.preventDefault();
    if (!this.confirmando()) {
      this.descartar.emit();
    }
  }
}
