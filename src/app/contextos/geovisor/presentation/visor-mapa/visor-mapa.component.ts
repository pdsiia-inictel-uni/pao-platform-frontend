import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnDestroy,
  effect,
  inject,
  input,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Subject, catchError, debounceTime, filter, of, switchMap, tap } from 'rxjs';

import Overlay from 'ol/Overlay';
import type { Coordinate } from 'ol/coordinate';
import type { Positioning } from 'ol/Overlay';

import { CapasApi } from '../../../catalogo/infrastructure/capas.api';
import { CargasApi } from '../../../cargas/infrastructure/cargas.api';
import { PixelApi } from '../../../analisis/infrastructure/pixel.api';
import { CapaResumen } from '../../../catalogo/domain/capa-raster.model';
import { CargaAceptada, CargaEnSesion } from '../../../cargas/domain/carga.model';
import { MuestraPixel } from '../../../analisis/domain/muestra-pixel.model';
import { MapaService, PuntoGeografico } from '../../infrastructure/mapa.service';
import { IdMapaBase } from '../../infrastructure/mapas-base.config';
import { PreferenciasVisorStore } from '../../application/preferencias-visor.store';
import { convertirAUtm } from '../../../../compartido/geo/utm.util';
import { ToastService } from '../../../../compartido/ui/toast.service';

import { EstadoLectura, PanelPixelFlotanteComponent } from '../../../analisis/presentation/panel-pixel-flotante/panel-pixel-flotante.component';
import { ZonaCargaComponent } from '../../../cargas/presentation/zona-carga/zona-carga.component';
import { CargasSesionStore } from '../../../cargas/application/cargas-sesion.store';
import { BarraCoordenadasComponent, LecturaCursor } from '../componentes/barra-coordenadas.component';
import { ControlCapasComponent } from '../componentes/control-capas.component';
import { HerramientaMedicion, ModoMedicion } from '../../infrastructure/herramienta-medicion';
import { IconoComponent } from '../../../../compartido/ui/icono.component';

/** Milisegundos entre lecturas de coordenadas del cursor (~25 por segundo). */
const INTERVALO_LECTURA_CURSOR = 40;

/**
 * Espera antes de consultar en modo seguimiento.
 *
 * <p>No es un ajuste fino, es una restricción dura: el backend aplica una cuota
 * de 120 peticiones por minuto y por IP (`APP_RATE_LIMIT_CAPACIDAD`), o sea 2/s.
 * Consultar en cada `pointermove` —decenas por segundo— agotaría esa cuota en
 * segundos y el visor empezaría a recibir 429. Con `debounceTime` solo se
 * consulta cuando el cursor SE DETIENE, lo que acota el ritmo a ~1 petición por
 * segundo en uso real y deja margen bajo el límite.
 */
const ESPERA_SEGUIMIENTO = 300;

/** Una lectura de píxel anclada a un punto del mapa. */
interface Lectura {
  /** Identidad estable para el `track` de la plantilla y el mapa de overlays. */
  readonly id: number;
  readonly coordenada: Coordinate;
  readonly punto: PuntoGeografico;
  readonly muestra: MuestraPixel | null;
  readonly estado: EstadoLectura;
  readonly tituloCapa: string;
}

/**
 * Visor de ortofotos con consulta interactiva de valores ráster.
 *
 * <p><strong>Qué hace y qué ya no.</strong> Antes construía el `ol/Map`, sus
 * capas y sus manejadores. Todo eso vive ahora en {@link MapaService}: aquí solo
 * queda coordinar estado de interfaz y traducir eventos del mapa en llamadas a
 * la API. La medición sigue en {@link HerramientaMedicion} y la subida en
 * {@link ZonaCargaComponent}.
 *
 * <p><strong>Sobre la carga de la fase 5.</strong> Una ortofoto recién subida se
 * activa con {@link #activarCapa}, el mismo método que una capa del catálogo, y
 * a partir de ahí no queda ni una rama condicional que las distinga. Es posible
 * porque el servidor devuelve la carga con la forma exacta de una entrada del
 * catálogo.
 *
 * <p>Zoneless: los manejadores de OpenLayers se ejecutan fuera de Angular.
 * Escribir el resultado en señales basta para que la vista se actualice.
 */
@Component({
  selector: 'app-visor-mapa',
  standalone: true,
  imports: [
    ControlCapasComponent,
    PanelPixelFlotanteComponent,
    BarraCoordenadasComponent,
    ZonaCargaComponent,
    IconoComponent,
  ],
  providers: [MapaService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './visor-mapa.component.html',
  styleUrl: './visor-mapa.component.scss',
})
export class VisorMapaComponent implements AfterViewInit, OnDestroy {

  private readonly capasApi = inject(CapasApi);
  private readonly cargasApi = inject(CargasApi);
  private readonly pixelApi = inject(PixelApi);
  private readonly toasts = inject(ToastService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly mapa = inject(MapaService);

  protected readonly preferencias = inject(PreferenciasVisorStore);
  /** Lista de «mis cargas»; vive en el cliente porque no hay sesión de usuario. */
  protected readonly cargas = inject(CargasSesionStore);

  /** Parámetro de ruta `/visor/:slug`, enlazado por withComponentInputBinding(). */
  readonly slug = input<string | undefined>(undefined);

  private readonly contenedorMapa = viewChild.required<ElementRef<HTMLDivElement>>('contenedorMapa');

  // `{ read: ElementRef }` NO es opcional aquí, y omitirlo no da error de
  // compilación: cuando la referencia de plantilla está sobre un COMPONENTE
  // —#panelActivo lo está—, viewChild devuelve por defecto la instancia del
  // componente, no su ElementRef. El parámetro de tipo se acepta sin más y
  // `.nativeElement` queda `undefined` en ejecución, con lo que el overlay no
  // llega a crearse nunca y el panel no aparece. #contenedorMapa no lo necesita
  // porque está sobre un <div>, donde el valor por defecto ya es el ElementRef.
  private readonly elPanelActivo = viewChild('panelActivo', { read: ElementRef<HTMLElement> });
  private readonly elPanelesFijados = viewChildren('panelFijado', { read: ElementRef<HTMLElement> });

  // ── Estado ────────────────────────────────────────────────────────────────
  protected readonly capas = signal<readonly CapaResumen[]>([]);
  protected readonly cargandoCapas = signal(true);
  protected readonly capaActiva = signal<CapaResumen | null>(null);

  protected readonly lecturaActiva = signal<Lectura | null>(null);
  protected readonly lecturasFijadas = signal<readonly Lectura[]>([]);
  protected readonly seguimiento = signal(false);

  protected readonly lecturaCursor = signal<LecturaCursor | null>(null);
  protected readonly modoMedicion = signal<ModoMedicion>(null);
  protected readonly panelLateralAbierto = signal(true);
  protected readonly eliminandoCarga = signal<string | null>(null);

  private medicion: HerramientaMedicion | null = null;
  private ultimaLecturaCursor = 0;
  private siguienteId = 1;

  private overlayActivo: Overlay | null = null;
  private readonly overlaysFijados = new Map<number, Overlay>();

  /** Cada consulta cancela la anterior que siguiera en vuelo. */
  private readonly consultas$ = new Subject<{ punto: PuntoGeografico; slug: string; id: number }>();

  constructor() {
    this.cargarCatalogo();
    this.escucharConsultas();

    this.sincronizarCapaDeLaRuta();
    this.sincronizarOverlayActivo();
    this.sincronizarOverlaysFijados();
  }

  ngAfterViewInit(): void {
    this.mapa.crear(this.contenedorMapa().nativeElement, this.preferencias.mapaBase());

    const instancia = this.mapa.instancia;
    if (instancia) {
      this.medicion = new HerramientaMedicion(instancia);
    }

    this.escucharMapa();

    // Si la capa ya se había seleccionado antes de que el mapa existiera.
    const activa = this.capaActiva();
    if (activa) {
      this.mapa.montarRaster(activa);
      this.mapa.encuadrar(activa);
    }
  }

  ngOnDestroy(): void {
    this.medicion?.destruir();
    this.mapa.destruir();
  }

  // ── Eventos del mapa ──────────────────────────────────────────────────────

  private escucharMapa(): void {
    this.mapa.clics$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((punto) => this.alHacerClic(punto));

    this.mapa.movimientos$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((punto) => this.alMoverPuntero(punto));

    // Seguimiento en vivo: rama aparte de los clics, con su propia espera.
    this.mapa.movimientos$
      .pipe(
        filter(() => this.seguimiento() && this.modoMedicion() === null),
        debounceTime(ESPERA_SEGUIMIENTO),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((punto) => this.consultarPunto(punto, this.lecturaActiva()?.id));
  }

  private alHacerClic(punto: PuntoGeografico): void {
    // Durante una medición, el clic pertenece a la herramienta de dibujo.
    if (this.modoMedicion() !== null) {
      return;
    }
    this.consultarPunto(punto);
  }

  private alMoverPuntero(punto: PuntoGeografico): void {
    // Limita la frecuencia: pointermove dispara decenas de veces por segundo y
    // cada actualización de señal provoca una comprobación de cambios.
    const ahora = Date.now();
    if (ahora - this.ultimaLecturaCursor < INTERVALO_LECTURA_CURSOR) {
      return;
    }
    this.ultimaLecturaCursor = ahora;

    this.lecturaCursor.set({
      lon: punto.lon,
      lat: punto.lat,
      utm: convertirAUtm(punto.lon, punto.lat),
    });
  }

  // ── Consulta de píxel ─────────────────────────────────────────────────────

  /**
   * Abre (o actualiza) el panel flotante en un punto.
   *
   * <p>Sin capa activa NO se llama al servidor y aun así se abre el panel
   * diciendo «Sin dato»: es lo que pide el requisito, y es más honesto que el
   * aviso flotante que había antes, porque muestra además las coordenadas del
   * punto que se ha pulsado. La muestra se compone localmente con el mismo
   * algoritmo UTM que usa el backend, así que las cifras coinciden.
   */
  private consultarPunto(punto: PuntoGeografico, reutilizarId?: number): void {
    const capa = this.capaActiva();
    const id = reutilizarId ?? this.siguienteId++;
    const coordenada = this.mapa.aCoordenadaVista(punto);

    if (!capa) {
      this.lecturaActiva.set({
        id,
        coordenada,
        punto,
        muestra: this.muestraSinDato(punto),
        estado: 'listo',
        tituloCapa: '',
      });
      return;
    }

    this.lecturaActiva.set({
      id,
      coordenada,
      punto,
      muestra: this.lecturaActiva()?.id === id ? this.lecturaActiva()!.muestra : null,
      estado: 'cargando',
      tituloCapa: capa.titulo,
    });

    this.consultas$.next({ punto, slug: capa.slug, id });
  }

  /**
   * `switchMap` descarta la respuesta de una consulta anterior cuando llega
   * otra. Sin esto, dos clics rápidos pueden dejar en pantalla el resultado del
   * primero si su respuesta llega la última.
   */
  private escucharConsultas(): void {
    this.consultas$
      .pipe(
        switchMap(({ slug, punto, id }) =>
          this.pixelApi.consultar(slug, punto.lon, punto.lat).pipe(
            // El interceptor ya avisa por toast; aquí solo se refleja en el panel.
            catchError(() => of(null)),
            tap((muestra) => this.aplicarResultado(id, muestra)),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  private aplicarResultado(id: number, muestra: MuestraPixel | null): void {
    const actual = this.lecturaActiva();
    // La lectura pudo cerrarse o fijarse mientras la respuesta viajaba.
    if (!actual || actual.id !== id) {
      return;
    }
    this.lecturaActiva.set({
      ...actual,
      muestra: muestra ?? actual.muestra,
      estado: muestra ? 'listo' : 'error',
    });
  }

  /** Muestra compuesta en el cliente para un punto sin capa que consultar. */
  private muestraSinDato(punto: PuntoGeografico): MuestraPixel {
    const utm = convertirAUtm(punto.lon, punto.lat);
    return {
      slug: '',
      coordenada: {
        wgs84: { lon: punto.lon, lat: punto.lat },
        utm: { zona: utm.designacion, este: utm.este, norte: utm.norte, epsg: utm.epsg },
      },
      sinDato: true,
      bandas: [],
      color: null,
      consultadoEn: new Date().toISOString(),
    };
  }

  // ── Panel flotante ────────────────────────────────────────────────────────

  protected cerrarLecturaActiva(): void {
    this.lecturaActiva.set(null);
  }

  protected alternarSeguimiento(activo: boolean): void {
    this.seguimiento.set(activo);
    if (activo) {
      this.toasts.info('Seguimiento en vivo activado: los valores se actualizan al detener el cursor.');
    }
  }

  /**
   * Fijar traslada la lectura activa a la lista de fijadas, con lo que deja de
   * sustituirse en la siguiente consulta. Es lo que permite comparar dos puntos.
   */
  protected fijarLecturaActiva(fijar: boolean): void {
    const lectura = this.lecturaActiva();
    if (!fijar || !lectura || lectura.estado !== 'listo') {
      return;
    }
    this.lecturasFijadas.update((fijadas) => [...fijadas, lectura]);
    this.lecturaActiva.set(null);
  }

  protected cerrarFijada(id: number): void {
    this.lecturasFijadas.update((fijadas) => fijadas.filter((l) => l.id !== id));
  }

  // ── Sincronización con los overlays de OpenLayers ─────────────────────────

  /**
   * Ancla el panel activo. El elemento lo renderiza Angular —con sus bindings y
   * sin una línea de HTML construido a mano— y aquí solo se le entrega a
   * OpenLayers para que lo posicione. Esa separación es lo que permite mantener
   * `script-src 'self'` sin excepciones.
   */
  private sincronizarOverlayActivo(): void {
    effect(() => {
      const lectura = this.lecturaActiva();
      const elemento = this.elPanelActivo()?.nativeElement;

      if (!lectura || !elemento) {
        if (this.overlayActivo) {
          this.mapa.quitarOverlay(this.overlayActivo);
          this.overlayActivo = null;
        }
        return;
      }

      this.overlayActivo ??= this.mapa.crearOverlay(
        elemento,
        this.posicionamientoPara(lectura.coordenada),
      );
      if (!this.overlayActivo) {
        return;
      }
      this.overlayActivo.setPositioning(this.posicionamientoPara(lectura.coordenada));
      this.overlayActivo.setPosition(lectura.coordenada);
    });
  }

  private sincronizarOverlaysFijados(): void {
    effect(() => {
      const lecturas = this.lecturasFijadas();
      const elementos = this.elPanelesFijados();

      // Retira los overlays cuya lectura ya no está.
      const vivos = new Set(lecturas.map((l) => l.id));
      for (const [id, overlay] of this.overlaysFijados) {
        if (!vivos.has(id)) {
          this.mapa.quitarOverlay(overlay);
          this.overlaysFijados.delete(id);
        }
      }

      // Crea los que faltan. El orden de `viewChildren` es el del @for, así que
      // el índice empareja elemento y lectura.
      lecturas.forEach((lectura, indice) => {
        const elemento = elementos[indice]?.nativeElement;
        if (!elemento || this.overlaysFijados.has(lectura.id)) {
          return;
        }
        const overlay = this.mapa.crearOverlay(elemento, this.posicionamientoPara(lectura.coordenada));
        if (!overlay) {
          return;
        }
        overlay.setPosition(lectura.coordenada);
        this.overlaysFijados.set(lectura.id, overlay);
      });
    });
  }

  /**
   * Auto-flip: el panel se abre hacia el lado con sitio.
   *
   * <p>`positioning` indica qué esquina del panel se apoya en la coordenada, así
   * que la lógica va invertida respecto a la intuición: para que el panel crezca
   * hacia la IZQUIERDA hay que anclar su esquina DERECHA. Sin esto, un clic
   * cerca del borde derecho abre un panel medio fuera de la ventana.
   */
  private posicionamientoPara(coordenada: Coordinate): Positioning {
    const pixel = this.mapa.aPixel(coordenada);
    const tamano = this.mapa.tamano();

    if (!pixel || !tamano) {
      return 'bottom-left';
    }

    const horizontal = pixel[0] > tamano[0] / 2 ? 'right' : 'left';
    // Arriba del punto por defecto; si el punto está en la mitad superior no
    // cabría, así que el panel baja.
    const vertical = pixel[1] < tamano[1] / 2 ? 'top' : 'bottom';

    return `${vertical}-${horizontal}` as Positioning;
  }

  // ── Catálogo ──────────────────────────────────────────────────────────────

  private cargarCatalogo(): void {
    this.capasApi
      .listar()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (capas) => {
          this.capas.set(capas);
          this.cargandoCapas.set(false);
        },
        error: () => {
          this.capas.set([]);
          this.cargandoCapas.set(false);
        },
      });
  }

  /**
   * Sincroniza la URL con la capa seleccionada: /visor/:slug es enlazable y
   * sobrevive a un recargado de página. Busca en el catálogo y también entre las
   * cargas de la sesión, de modo que recargar con una carga activa la recupera.
   */
  private sincronizarCapaDeLaRuta(): void {
    effect(() => {
      const slugRuta = this.slug();
      const disponibles = this.capas();
      const propias = this.cargas.propias();

      if (!slugRuta) {
        return;
      }
      const encontrada =
        disponibles.find((c) => c.slug === slugRuta)
        ?? propias.find((c) => c.capa.slug === slugRuta)?.capa;

      if (encontrada && encontrada.slug !== this.capaActiva()?.slug) {
        this.activarCapa(encontrada, false);
      }
    });
  }

  // ── Selección de capa ─────────────────────────────────────────────────────

  protected alSeleccionarCapa(capa: CapaResumen | null): void {
    if (capa === null) {
      this.desactivarCapa();
      return;
    }
    this.activarCapa(capa, true);
  }

  private activarCapa(capa: CapaResumen, navegar: boolean): void {
    this.capaActiva.set(capa);
    this.lecturaActiva.set(null);
    this.mapa.montarRaster(capa);
    this.mapa.encuadrar(capa);

    if (navegar) {
      void this.router.navigate(['/visor', capa.slug]);
    }
  }

  private desactivarCapa(): void {
    this.capaActiva.set(null);
    this.lecturaActiva.set(null);
    this.mapa.desmontarRaster();
    void this.router.navigate(['/visor']);
  }

  // ── Carga de ortofotos (fase 5) ───────────────────────────────────────────

  /**
   * Una subida aceptada se guarda en la sesión y se activa igual que cualquier
   * otra capa: el `activarCapa` de aquí abajo es el mismo que usa el catálogo, y
   * con él llegan gratis el encuadre a la extensión y la consulta de píxel.
   */
  protected alCompletarCarga(resultado: CargaAceptada): void {
    this.cargas.agregar(resultado);
    this.activarCapa(resultado.capa, true);
  }

  protected alEliminarCarga(carga: CargaEnSesion): void {
    this.eliminandoCarga.set(carga.capa.slug);

    this.cargasApi
      .eliminar(carga.capa.slug, carga.tokenBorrado)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.olvidarCarga(carga, 'La ortofoto se eliminó correctamente.'),
        error: (err: unknown) => {
          this.eliminandoCarga.set(null);

          // Un 404 significa que el servidor ya no la tiene: se borró desde
          // otro navegador, o un operador la retiró a mano de la base de datos.
          // Insistir en mostrarla sería el peor de los resultados, así que se
          // retira de la lista local igualmente.
          if ((err as { status?: number })?.status === 404) {
            this.olvidarCarga(carga, 'Esa ortofoto ya no existe en el servidor.');
            return;
          }
          this.toasts.error('No se pudo eliminar la ortofoto. Inténtelo de nuevo.');
        },
      });
  }

  private olvidarCarga(carga: CargaEnSesion, mensaje: string): void {
    this.cargas.quitar(carga.capa.slug);
    this.eliminandoCarga.set(null);

    if (this.capaActiva()?.slug === carga.capa.slug) {
      this.desactivarCapa();
    }
    this.toasts.info(mensaje);
  }

  // ── Ajustes de visualización ──────────────────────────────────────────────

  /**
   * Cambiar de fondo NO toca la vista, ni la capa ráster, ni los paneles
   * abiertos: el servicio solo sustituye el contenido del grupo de capas base.
   */
  protected alCambiarMapaBase(id: IdMapaBase): void {
    this.preferencias.fijarMapaBase(id);
    this.mapa.aplicarMapaBase(id);
  }

  // ── Medición ──────────────────────────────────────────────────────────────

  protected alternarMedicion(modo: Exclude<ModoMedicion, null>): void {
    const nuevo = this.modoMedicion() === modo ? null : modo;
    this.modoMedicion.set(nuevo);
    this.medicion?.activar(nuevo);
  }

  protected limpiarMedicion(): void {
    this.modoMedicion.set(null);
    this.medicion?.limpiar();
  }

  protected alternarPanelLateral(): void {
    this.panelLateralAbierto.update((abierto) => !abierto);
    // El contenedor cambió de tamaño: OL debe recalcular su lienzo o el mapa
    // queda deformado hasta el siguiente gesto.
    setTimeout(() => this.mapa.actualizarTamano(), 220);
  }
}
