import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { CargasApi } from '../../infrastructure/cargas.api';
import { CargaAceptada, RestriccionesDeCarga } from '../../domain/carga.model';
import { ToastService } from '../../../../compartido/ui/toast.service';
import { IconoComponent } from '../../../../compartido/ui/icono.component';
import { environment } from '../../../../../environments/environment';
import { formatearTamano, validarArchivo, validarFirma } from '../../domain/validacion-tiff';

/**
 * Zona de carga de ortofotos: arrastrar y soltar, o selector tradicional.
 *
 * <p>Los dos caminos no son alternativas estéticas. El arrastre no es operable
 * con teclado ni con un lector de pantalla, así que un `<input type="file">`
 * real —visible y enfocable, no escondido tras un `div`— es la única vía
 * accesible. Aquí el input es el control primario y la zona de arrastre lo
 * envuelve: quien puede arrastrar, arrastra; quien no, tabula.
 *
 * <p>Todos los manejadores son enlaces de Angular. No hay atributos `on*` en
 * línea, que la CSP de producción bloquearía y que `scripts/check-csp.mjs`
 * convierte en un error de build.
 */
@Component({
  selector: 'app-zona-carga',
  standalone: true,
  imports: [IconoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './zona-carga.component.html',
  styleUrl: './zona-carga.component.scss',
})
export class ZonaCargaComponent implements OnInit {

  private readonly api = inject(CargasApi);
  private readonly toasts = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  /** Se emite cuando el servidor ha aceptado y publicado la ortofoto. */
  readonly cargaCompletada = output<CargaAceptada>();

  private readonly entrada = viewChild.required<ElementRef<HTMLInputElement>>('entradaArchivo');

  // ── Estado visible ────────────────────────────────────────────────────────
  protected readonly restricciones = signal<RestriccionesDeCarga>(RESTRICCIONES_POR_DEFECTO);
  protected readonly arrastrando = signal(false);
  protected readonly subiendo = signal(false);
  protected readonly progreso = signal(0);
  protected readonly estado = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly avisos = signal<readonly string[]>([]);
  protected readonly nombreArchivo = signal<string | null>(null);

  /**
   * Contador de eventos de arrastre en lugar de un booleano.
   *
   * <p>`dragleave` se dispara también al pasar sobre un elemento hijo, así que
   * con un simple booleano el resaltado parpadea mientras se mueve el cursor por
   * dentro de la zona. Contando entradas y salidas, solo se apaga cuando el
   * puntero sale de verdad.
   */
  private profundidadArrastre = 0;

  ngOnInit(): void {
    // Las restricciones vienen del servidor para que su límite y el mensaje que
    // ve el usuario no puedan divergir. Si la petición falla se usan las del
    // entorno: es preferible validar con una cifra algo desfasada a no validar.
    this.api
      .restricciones()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (reglas) => this.restricciones.set(reglas),
        error: () => this.restricciones.set(RESTRICCIONES_POR_DEFECTO),
      });
  }

  // ── Arrastrar y soltar ────────────────────────────────────────────────────

  protected alEntrarArrastre(evento: DragEvent): void {
    evento.preventDefault();
    this.profundidadArrastre++;
    this.arrastrando.set(true);
  }

  protected alArrastrarSobre(evento: DragEvent): void {
    // Sin esto el navegador abre el archivo en una pestaña y se pierde todo.
    evento.preventDefault();
    if (evento.dataTransfer) {
      evento.dataTransfer.dropEffect = 'copy';
    }
  }

  protected alSalirArrastre(evento: DragEvent): void {
    evento.preventDefault();
    this.profundidadArrastre = Math.max(0, this.profundidadArrastre - 1);
    if (this.profundidadArrastre === 0) {
      this.arrastrando.set(false);
    }
  }

  protected alSoltar(evento: DragEvent): void {
    evento.preventDefault();
    this.profundidadArrastre = 0;
    this.arrastrando.set(false);

    const archivos = evento.dataTransfer?.files;
    if (!archivos || archivos.length === 0) {
      return;
    }
    if (archivos.length > 1) {
      this.toasts.info('Se subirá solo el primer archivo: las ortofotos se cargan de una en una.');
    }
    void this.procesar(archivos[0]);
  }

  // ── Selector tradicional ──────────────────────────────────────────────────

  protected alSeleccionar(evento: Event): void {
    const entrada = evento.target as HTMLInputElement;
    const archivo = entrada.files?.[0];
    if (archivo) {
      void this.procesar(archivo);
    }
    // Se limpia para que volver a elegir el MISMO archivo dispare el evento:
    // sin esto, reintentar tras un error exige seleccionar otro fichero primero.
    entrada.value = '';
  }

  // ── Flujo de carga ────────────────────────────────────────────────────────

  private async procesar(archivo: File): Promise<void> {
    if (this.subiendo()) {
      return;
    }

    this.error.set(null);
    this.avisos.set([]);
    this.nombreArchivo.set(`${archivo.name} · ${formatearTamano(archivo.size)}`);

    // 1) Comprobaciones inmediatas sobre nombre, tipo y tamaño.
    const previa = validarArchivo(archivo, this.restricciones());
    if (!previa.valido) {
      this.fallar(previa.mensaje!);
      return;
    }

    // 2) Firma del contenido: 4 bytes, instantáneo, y descarta un archivo
    //    renombrado antes de transferir nada.
    const firma = await validarFirma(archivo);
    if (!firma.valido) {
      this.fallar(firma.mensaje!);
      return;
    }

    this.subir(archivo);
  }

  private subir(archivo: File): void {
    this.subiendo.set(true);
    this.progreso.set(0);
    this.estado.set('Preparando la carga…');

    this.api
      .subir(archivo)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (evento) => {
          this.progreso.set(evento.porcentaje);
          this.estado.set(evento.estado);

          if (evento.resultado) {
            this.completar(evento.resultado);
          }
        },
        error: (err: unknown) => {
          // Este componente redacta sus propios errores: el interceptor global
          // deja pasar 413, 422 y 429 sin notificar precisamente para que el
          // mensaje aparezca aquí, junto al control que lo provocó, y no como un
          // aviso flotante desconectado del formulario.
          this.fallar(this.toasts.mensajeDeError(
            err, 'No se pudo cargar la ortofoto. Inténtelo de nuevo.'));
        },
      });
  }

  private completar(resultado: CargaAceptada): void {
    this.subiendo.set(false);
    this.progreso.set(100);
    this.estado.set('');
    this.nombreArchivo.set(null);
    this.avisos.set(resultado.avisos);

    this.toasts.success(`«${resultado.capa.titulo}» está lista para consultar.`);
    this.cargaCompletada.emit(resultado);
  }

  private fallar(mensaje: string): void {
    this.subiendo.set(false);
    this.progreso.set(0);
    this.estado.set('');
    this.error.set(mensaje);
  }

  protected descartarError(): void {
    this.error.set(null);
    this.nombreArchivo.set(null);
  }

  protected descartarAvisos(): void {
    this.avisos.set([]);
  }

  /** Delega el clic de la zona en el input real: un solo camino, no dos. */
  protected abrirSelector(): void {
    this.entrada().nativeElement.click();
  }

  protected get aceptaAtributo(): string {
    return this.restricciones().extensionesPermitidas.join(',');
  }
}

/**
 * Respaldo si `GET /cargas/restricciones` no responde. Deben coincidir con los
 * valores por defecto de `application.yml`; la fuente de verdad es el servidor.
 */
const RESTRICCIONES_POR_DEFECTO: RestriccionesDeCarga = {
  tamanoMaximoBytes: environment.carga.tamanoMaximoMb * 1024 * 1024,
  tamanoMaximoMb: environment.carga.tamanoMaximoMb,
  megapixelesMaximos: 800,
  extensionesPermitidas: ['.tif', '.tiff', '.kmz'],
  tiposMimePermitidos: [
    'image/tiff',
    'image/tif',
    'application/vnd.google-earth.kmz',
    'application/zip',
    'application/x-zip-compressed',
  ],
  maxCargasSimultaneas: 50,
};
