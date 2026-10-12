import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { IconoComponent } from '../../../compartido/ui/icono.component';
import { TipoProducto } from '../../catalogo/domain/capa-raster.model';

/** Qué archivos lleva una subida, y qué representa la capa. */
export interface ArchivosDeCarga {
  readonly reporte: File | null;
  readonly ortofoto: File | null;
  readonly tipo: TipoProducto;
}

/**
 * Los cuatro productos que llegan al geoportal.
 *
 * <p>`patron` solo SUGIERE el tipo a partir del nombre del archivo —un
 * «NDVI_parinari.tif» casi siempre es un índice—. Sugiere, no decide: el nombre
 * lo escribe quien exporta, y equivocarse de tipo cambia cómo se pinta la capa.
 */
const TIPOS: readonly {
  readonly tipo: TipoProducto;
  readonly etiqueta: string;
  readonly icono: string;
  readonly pista: string;
  readonly patron: RegExp;
}[] = [
  {
    tipo: 'ORTOMOSAICO',
    etiqueta: 'Ortomosaico de dron',
    icono: 'terrain',
    pista: 'La imagen del vuelo en color (RGB o RGBA).',
    patron: /orto|mosaic|rgb|dron|drone/i,
  },
  {
    tipo: 'INDICE_VEGETACION',
    etiqueta: 'Índice de vegetación',
    icono: 'eco',
    pista: 'NDVI, NDRE, GNDVI… Una banda de valores; se pinta con rampa de color.',
    patron: /ndvi|ndre|gndvi|savi|evi|[ií]ndice|vegeta/i,
  },
  {
    tipo: 'MAPA_CALOR',
    etiqueta: 'Mapa de calor',
    icono: 'whatshot',
    pista: 'Cobertura o densidad ya coloreada.',
    patron: /heat|calor|densidad|cobertura/i,
  },
  {
    tipo: 'IMAGEN_SATELITAL',
    etiqueta: 'Imagen satelital',
    icono: 'satellite',
    pista: 'Escena de satélite en color verdadero.',
    patron: /sentinel|landsat|planet|sat[eé]l|spot|rapideye/i,
  },
];

/** Los mismos topes que aplica el servidor; aquí solo para avisar antes de subir. */
const MAX_CAPA_MB = 200;
const MAX_REPORTE_MB = 25;
const EXTENSIONES_CAPA = ['.tif', '.tiff', '.kmz'];

/**
 * Subida de archivos al proyecto abierto: el reporte PDF, una capa, o ambos.
 *
 * <p>Una sola acción para lo que el usuario vive como un solo gesto —los dos
 * archivos salen de la misma carpeta del software de procesamiento—. No se pide
 * el código de vuelo: viene escrito dentro del PDF y el servidor lo lee de ahí.
 *
 * <p><strong>El tipo de capa sí se pregunta</strong>, y es lo único que se
 * pregunta. El servidor no puede deducirlo del archivo: un GeoTIFF de tres
 * bandas puede ser un ortomosaico o una escena satelital, y un KMZ con un PNG
 * puede ser un mapa de calor o un ortomosaico exportado a Google Earth. De esa
 * respuesta dependen qué rasterizaciones se admiten —una sola banda solo tiene
 * sentido en un índice— y cómo se pinta la capa en el mapa.
 *
 * <p><strong>Plegable.</strong> Se sube una vez por campaña y se consulta el
 * resto del tiempo, así que ocupa una fila salvo cuando el proyecto aún está
 * vacío: entonces es lo único que se puede hacer con él y se abre sola.
 */
@Component({
  selector: 'app-carga-proyecto',
  standalone: true,
  imports: [IconoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <details class="panel-seccion carga" [open]="abierta()">
      <summary class="carga__resumen">
        <h2 class="panel-seccion__titulo">Añadir archivos</h2>
        <app-icono class="carga__flecha" nombre="chevron_right" />
      </summary>

      <p class="panel-texto">
        Suba el reporte PDF de un vuelo, una capa (GeoTIFF o KMZ) o ambos a la vez.
        El vuelo se identifica leyendo el reporte.
      </p>

      <ul class="archivos">
        <li class="archivo" [class.archivo--elegido]="!!reporte()">
          <app-icono class="archivo__icono" [nombre]="reporte() ? 'check_circle' : 'upload_file'" />
          <span class="archivo__texto">
            <span class="archivo__tipo">Reporte PDF</span>
            <span class="archivo__nombre" [title]="reporte()?.name ?? ''">
              {{ reporte()?.name ?? 'Ningún archivo elegido' }}
            </span>
          </span>
          @if (reporte()) {
            <button type="button" class="btn-icono" [disabled]="subiendo()" (click)="reporte.set(null)">
              <app-icono nombre="close" etiqueta="Quitar el reporte" />
            </button>
          } @else {
            <label class="btn btn--suave btn--compacto">
              Elegir
              <input class="visualmente-oculto" type="file" accept="application/pdf,.pdf"
                     [disabled]="subiendo()" (change)="elegir('reporte', $event)" />
            </label>
          }
        </li>

        <li class="archivo" [class.archivo--elegido]="!!ortofoto()">
          <app-icono class="archivo__icono" [nombre]="ortofoto() ? 'check_circle' : 'layers'" />
          <span class="archivo__texto">
            <span class="archivo__tipo">Capa: GeoTIFF o KMZ</span>
            <span class="archivo__nombre" [title]="ortofoto()?.name ?? ''">
              {{ ortofoto()?.name ?? 'Ningún archivo elegido' }}
            </span>
          </span>
          @if (ortofoto()) {
            <button type="button" class="btn-icono" [disabled]="subiendo()" (click)="quitarCapa()">
              <app-icono nombre="close" etiqueta="Quitar la capa" />
            </button>
          } @else {
            <label class="btn btn--suave btn--compacto">
              Elegir
              <input class="visualmente-oculto" type="file" accept=".kmz,.tif,.tiff"
                     [disabled]="subiendo()" (change)="elegir('ortofoto', $event)" />
            </label>
          }
        </li>
      </ul>

      <!-- ── Qué es la capa. Solo cuando hay una: sin archivo no hay nada que tipificar. ── -->
      @if (ortofoto()) {
        <fieldset class="tipos">
          <legend class="tipos__titulo">¿Qué es esta capa?</legend>
          @for (opcion of tipos; track opcion.tipo) {
            <label class="tipo" [class.tipo--elegido]="tipo() === opcion.tipo">
              <input type="radio" name="tipo-de-capa" class="visualmente-oculto"
                     [value]="opcion.tipo" [checked]="tipo() === opcion.tipo"
                     [disabled]="subiendo()" (change)="tipo.set(opcion.tipo)" />
              <app-icono class="tipo__icono" [nombre]="opcion.icono" />
              <span class="tipo__texto">
                <span class="tipo__etiqueta">{{ opcion.etiqueta }}</span>
                <span class="tipo__pista">{{ opcion.pista }}</span>
              </span>
            </label>
          }
          @if (sugerido()) {
            <p class="tipos__sugerencia">
              <app-icono nombre="info" />
              Sugerido por el nombre del archivo. Cámbielo si no es lo que subió.
            </p>
          }
        </fieldset>
      }

      @if (error(); as mensaje) {
        <p class="error" role="alert">
          <app-icono nombre="error_outline" />
          {{ mensaje }}
        </p>
      }

      <button type="button" class="btn btn--primario btn--bloque"
              [disabled]="subiendo() || (!reporte() && !ortofoto())"
              (click)="enviar()">
        <app-icono [nombre]="subiendo() ? 'hourglass_empty' : 'upload_file'" />
        {{ subiendo() ? 'Subiendo…' : 'Subir al proyecto' }}
      </button>
    </details>
  `,
  styles: `
    .carga__resumen {
      display: flex;
      align-items: center;
      gap: 8px;
      min-height: 30px;
      list-style: none;
      cursor: pointer;
    }

    .carga__resumen::-webkit-details-marker { display: none; }

    .carga__flecha {
      margin-left: auto;
      font-size: 18px;
      color: var(--muted);
      transition: transform var(--transition);
    }

    .carga[open] .carga__flecha { transform: rotate(90deg); }
    .carga[open] .carga__resumen { margin-bottom: 8px; }

    .archivos {
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin: 12px 0;
      padding: 0;
    }

    .archivo {
      display: grid;
      grid-template-columns: 20px minmax(0, 1fr) auto;
      align-items: center;
      gap: 10px;
      padding: 8px 8px 8px 10px;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: var(--radius-sm);
      transition: border-color var(--transition), background var(--transition);
    }

    .archivo--elegido {
      background: var(--success-bg);
      border-color: rgba(22, 163, 74, 0.4);
    }

    .archivo__icono { font-size: 18px; color: var(--muted); }
    .archivo--elegido .archivo__icono { color: var(--success); }

    .archivo__texto { display: flex; flex-direction: column; min-width: 0; }

    .archivo__tipo {
      font-size: 12.5px;
      font-weight: 600;
      line-height: 1.3;
      color: var(--ink);
    }

    .archivo__nombre {
      overflow: hidden;
      font-size: 11.5px;
      line-height: 1.4;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: var(--muted);
    }

    .archivo--elegido .archivo__nombre { color: var(--ink-secondary); }

    /* ── Tipo de capa ── */
    .tipos {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin: 0 0 12px;
      padding: 10px;
      border: 1px solid var(--border);
      border-radius: var(--radius-sm);
      background: var(--bg-alt);
    }

    .tipos__titulo {
      padding: 0 0 4px;
      font-size: 12px;
      font-weight: 600;
      color: var(--ink-secondary);
    }

    .tipo {
      display: grid;
      grid-template-columns: 20px minmax(0, 1fr);
      align-items: start;
      gap: 10px;
      padding: 7px 8px;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 6px;
      cursor: pointer;
      transition: border-color var(--transition), background var(--transition);
    }

    .tipo:hover { border-color: var(--pri); }

    .tipo:focus-within {
      outline: 2px solid var(--pri);
      outline-offset: 1px;
    }

    .tipo--elegido {
      background: var(--pri-bg);
      border-color: var(--pri);
    }

    .tipo__icono { margin-top: 1px; font-size: 18px; color: var(--muted); }
    .tipo--elegido .tipo__icono { color: var(--pri); }

    .tipo__texto { display: flex; flex-direction: column; gap: 1px; min-width: 0; }

    .tipo__etiqueta {
      font-size: 12.5px;
      font-weight: 600;
      color: var(--ink);
    }

    .tipo__pista {
      font-size: 11px;
      line-height: 1.35;
      color: var(--muted);
    }

    .tipos__sugerencia {
      display: flex;
      align-items: center;
      gap: 6px;
      margin: 2px 0 0;
      font-size: 11px;
      color: var(--muted);
    }

    .tipos__sugerencia app-icono { font-size: 14px; color: var(--pri); }

    .error {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      margin: 0 0 12px;
      padding: 8px 10px;
      font-size: 12px;
      line-height: 1.45;
      color: var(--danger);
      background: var(--danger-bg);
      border-radius: var(--radius-sm);
    }

    .error app-icono { flex-shrink: 0; margin-top: 1px; font-size: 16px; }
  `,
})
export class CargaProyectoComponent {
  readonly subiendo = input(false);
  /** Abierta de entrada: el visor la abre cuando el proyecto aún no tiene nada. */
  readonly abierta = input(false);

  readonly subir = output<ArchivosDeCarga>();

  protected readonly tipos = TIPOS;

  protected readonly reporte = signal<File | null>(null);
  protected readonly ortofoto = signal<File | null>(null);
  protected readonly tipo = signal<TipoProducto>('ORTOMOSAICO');
  protected readonly error = signal<string | null>(null);

  /** El tipo lo propuso el nombre del archivo y el usuario aún no lo ha tocado. */
  private readonly tipoSugerido = signal(false);
  protected readonly sugerido = computed(() => this.tipoSugerido() && this.ortofoto() !== null);

  protected elegir(cual: 'reporte' | 'ortofoto', evento: Event): void {
    const entrada = evento.target as HTMLInputElement;
    const archivo = entrada.files?.[0] ?? null;
    // Se limpia para que volver a elegir el MISMO archivo dispare el evento:
    // sin esto, reintentar tras un fallo no haría nada.
    entrada.value = '';

    if (archivo && this.rechazar(cual, archivo)) {
      return;
    }
    this.error.set(null);

    if (cual === 'reporte') {
      this.reporte.set(archivo);
      return;
    }
    this.ortofoto.set(archivo);
    if (archivo) {
      this.sugerirTipo(archivo.name);
    }
  }

  /**
   * Comprobación local: el servidor la repite, porque el nombre y el tamaño que
   * envía un cliente no son evidencia de nada. Aquí solo sirve para no gastar
   * una subida de 200 MB en algo que se va a rechazar.
   *
   * @returns `true` si el archivo no se acepta
   */
  private rechazar(cual: 'reporte' | 'ortofoto', archivo: File): boolean {
    const maximoMb = cual === 'reporte' ? MAX_REPORTE_MB : MAX_CAPA_MB;
    if (archivo.size > maximoMb * 1024 * 1024) {
      this.error.set(`«${archivo.name}» pesa más de ${maximoMb} MB, que es el máximo admitido.`);
      return true;
    }
    const nombre = archivo.name.toLowerCase();
    const admitida = cual === 'reporte'
      ? nombre.endsWith('.pdf')
      : EXTENSIONES_CAPA.some((extension) => nombre.endsWith(extension));

    if (!admitida) {
      this.error.set(cual === 'reporte'
        ? 'El reporte debe ser un archivo PDF.'
        : `Una capa se sube como GeoTIFF (${EXTENSIONES_CAPA.join(', ')}).`);
      return true;
    }
    return false;
  }

  /** «NDVI_parinari_v4.tif» → índice de vegetación. Solo una sugerencia. */
  private sugerirTipo(nombre: string): void {
    const encontrado = TIPOS.find((opcion) => opcion.patron.test(nombre));
    this.tipo.set(encontrado?.tipo ?? 'ORTOMOSAICO');
    this.tipoSugerido.set(encontrado !== undefined);
  }

  protected quitarCapa(): void {
    this.ortofoto.set(null);
    this.tipoSugerido.set(false);
    this.tipo.set('ORTOMOSAICO');
  }

  protected enviar(): void {
    const reporte = this.reporte();
    const ortofoto = this.ortofoto();
    if (!reporte && !ortofoto) {
      return;
    }
    this.subir.emit({ reporte, ortofoto, tipo: this.tipo() });
    this.reporte.set(null);
    this.quitarCapa();
    this.error.set(null);
  }
}
