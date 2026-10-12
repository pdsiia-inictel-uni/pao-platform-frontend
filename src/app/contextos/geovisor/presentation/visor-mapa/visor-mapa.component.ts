import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Subject, catchError, debounceTime, filter, of, switchMap, take, tap } from 'rxjs';

import Overlay from 'ol/Overlay';
import { toLonLat } from 'ol/proj';
import type { Coordinate } from 'ol/coordinate';
import type { Positioning } from 'ol/Overlay';

import { CapasApi } from '../../../catalogo/infrastructure/capas.api';
import { PixelApi } from '../../../analisis/infrastructure/pixel.api';
import { CapaResumen } from '../../../catalogo/domain/capa-raster.model';
import { MuestraPixel } from '../../../analisis/domain/muestra-pixel.model';
import { MapaService, PuntoGeografico } from '../../infrastructure/mapa.service';
import { SRC_VISTA } from '../../infrastructure/mapa.factory';
import { convertirAUtm } from '../../../../compartido/geo/utm.util';
import { ToastService } from '../../../../compartido/ui/toast.service';

import { EstadoLectura, PanelPixelFlotanteComponent } from '../../../analisis/presentation/panel-pixel-flotante/panel-pixel-flotante.component';
import { BarraCoordenadasComponent, LecturaCursor } from '../componentes/barra-coordenadas.component';
import { HerramientaMedicion, ModoMedicion } from '../../infrastructure/herramienta-medicion';
import { IconoComponent } from '../../../../compartido/ui/icono.component';

import { ReportesApi } from '../../../reportes/infrastructure/reportes.api';
import {
  DetalleReporte,
  PropiedadesImagen,
  Validacion,
  Vuelo,
  chatListo,
} from '../../../reportes/domain/vuelo.model';
import { SelectorVuelosComponent } from '../../../reportes/presentation/selector-vuelos.component';
import { PanelChatComponent } from '../../../reportes/presentation/panel-chat.component';
import { PuntoDeRespuesta } from '../../../reportes/domain/chat.model';
import { PanelImagenComponent } from '../../../reportes/presentation/panel-imagen.component';
import { PanelCoherenciaComponent } from '../../../reportes/presentation/panel-coherencia.component';

import { ProyectosApi } from '../../../proyectos/infrastructure/proyectos.api';
import { ProyectoActivoStore } from '../../../proyectos/application/proyecto-activo.store';
import {
  CrearProyecto,
  NarrativaProyecto,
  Ortofoto,
  PreviaReporte,
  Proyecto,
  ResumenProyecto,
} from '../../../proyectos/domain/proyecto.model';
import { PanelProyectosComponent } from '../../../proyectos/presentation/panel-proyectos.component';
import { ResumenProyectoComponent } from '../../../proyectos/presentation/resumen-proyecto.component';
import { SelectorOrtofotosComponent } from '../../../proyectos/presentation/selector-ortofotos.component';
import { ArchivosDeCarga, CargaProyectoComponent } from '../../../proyectos/presentation/carga-proyecto.component';
import { PreviaReporteComponent } from '../../../proyectos/presentation/previa-reporte.component';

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

/**
 * Códigos que el interceptor deja sin aviso para que los redacte quien hizo la
 * petición: son justo los que explican qué corregir.
 */
const RECHAZOS_CON_MENSAJE = new Set([404, 413, 415, 422]);

/** Pestañas del panel de gestión de un proyecto abierto. */
export type Pestana = 'resumen' | 'capas' | 'vuelos' | 'subir';

const PESTANAS: readonly { readonly id: Pestana; readonly etiqueta: string; readonly icono: string }[] = [
  { id: 'resumen', etiqueta: 'Resumen', icono: 'dashboard' },
  { id: 'capas', etiqueta: 'Capas', icono: 'layers' },
  { id: 'vuelos', etiqueta: 'Vuelos', icono: 'flight' },
  { id: 'subir', etiqueta: 'Subir', icono: 'upload_file' },
];

/**
 * Por debajo de este ancho el panel deja de ser una columna fija y pasa a ser
 * un cajón sobre el mapa: en una tablet o un móvil, una columna de 380 px
 * dejaría el mapa —que es el contenido— reducido a una franja.
 */
const ANCHO_PANEL_FIJO = 1024;

/** Una imagen del vuelo seleccionada en el mapa. */
interface ImagenSeleccionada {
  readonly propiedades: PropiedadesImagen;
  readonly lon: number;
  readonly lat: number;
  readonly coordenada: Coordinate;
}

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
 * Visor de ortofotos con consulta interactiva de valores ráster y resultados de
 * vuelo.
 *
 * <p><strong>Qué hace.</strong> El `ol/Map`, sus capas y sus manejadores viven en
 * {@link MapaService}: aquí solo queda coordinar estado de interfaz y traducir
 * eventos del mapa en llamadas a la API. La medición vive en
 * {@link HerramientaMedicion}.
 *
 * <p><strong>Un proyecto a la vez.</strong> Lo elige el usuario y lo guarda
 * {@link ProyectoActivoStore}, que garantiza que sea UNO solo. Dos campañas
 * pintadas a la vez producen una nube de puntos en la que no se distingue de
 * cuál es cada marca, y el chat respondería «46 imágenes fallaron» sin que quede
 * claro de qué proyecto.
 *
 * <p>Zoneless: los manejadores de OpenLayers se ejecutan fuera de Angular.
 * Escribir el resultado en señales basta para que la vista se actualice.
 */
@Component({
  selector: 'app-visor-mapa',
  standalone: true,
  imports: [
    PanelPixelFlotanteComponent,
    BarraCoordenadasComponent,
    IconoComponent,
    SelectorVuelosComponent,
    PanelImagenComponent,
    PanelChatComponent,
    PanelCoherenciaComponent,
    PanelProyectosComponent,
    ResumenProyectoComponent,
    SelectorOrtofotosComponent,
    CargaProyectoComponent,
    PreviaReporteComponent,
  ],
  providers: [MapaService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './visor-mapa.component.html',
  styleUrl: './visor-mapa.component.scss',
})
export class VisorMapaComponent implements AfterViewInit, OnDestroy {

  private readonly capasApi = inject(CapasApi);
  private readonly pixelApi = inject(PixelApi);
  private readonly reportesApi = inject(ReportesApi);
  private readonly proyectosApi = inject(ProyectosApi);
  private readonly toasts = inject(ToastService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly mapa = inject(MapaService);

  protected readonly proyectoActivo = inject(ProyectoActivoStore);

  /** Parámetro de ruta `/visor/:slug`, enlazado por withComponentInputBinding(). */
  readonly slug = input<string | undefined>(undefined);

  /**
   * `/visor?proyecto=7`: abre ese proyecto al entrar. Es lo que usa la portada
   * para «continuar trabajando» sin obligar a buscarlo otra vez en la lista.
   */
  readonly proyectoDeLaUrl = input<string | undefined>(undefined, { alias: 'proyecto' });
  /** El parámetro se aplica UNA vez: cerrar el proyecto no debe reabrirlo. */
  private proyectoDeLaUrlAplicado = false;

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
  private readonly elPanelImagen = viewChild('panelImagen', { read: ElementRef<HTMLElement> });

  // ── Estado ────────────────────────────────────────────────────────────────
  /** Catálogo curado: es lo que resuelve una URL `/visor/:slug`. */
  private readonly capas = signal<readonly CapaResumen[]>([]);
  protected readonly capaActiva = signal<CapaResumen | null>(null);

  protected readonly lecturaActiva = signal<Lectura | null>(null);
  protected readonly lecturasFijadas = signal<readonly Lectura[]>([]);
  protected readonly seguimiento = signal(false);

  protected readonly lecturaCursor = signal<LecturaCursor | null>(null);
  protected readonly modoMedicion = signal<ModoMedicion>(null);
  protected readonly panelLateralAbierto = signal(true);

  /**
   * El panel de un proyecto se organiza en pestañas en lugar de una columna
   * larga: cada tarea —ver, elegir capa, revisar vuelos, subir— tiene su sitio,
   * y lo que no se está usando no ocupa pantalla.
   */
  protected readonly pestanas = PESTANAS;
  protected readonly pestana = signal<Pestana>('resumen');

  protected readonly cuentaDePestana = computed<Record<Pestana, number | null>>(() => ({
    resumen: null,
    capas: this.ortofotos().length,
    vuelos: this.vuelos().length,
    subir: null,
  }));

  // ── Resultados de vuelo ───────────────────────────────────────────────────
  protected readonly vuelos = signal<readonly Vuelo[]>([]);
  protected readonly cargandoVuelos = signal(true);
  protected readonly vueloActivo = signal<Vuelo | null>(null);
  protected readonly imagenSeleccionada = signal<ImagenSeleccionada | null>(null);
  protected readonly totalPuntos = signal<number | null>(null);
  protected readonly imagenesFallidas = signal(0);
  protected readonly chatAbierto = signal(false);

  /**
   * Vuelo del que habla el chat.
   *
   * <p>Separado del de la CAPA a propósito. Se puede preguntar sobre un vuelo
   * sin tener sus puntos pintados —y al revés—, y forzar que coincidan
   * significaría que abrir el chat cambia lo que se ve en el mapa sin que nadie
   * lo haya pedido.
   */
  protected readonly vueloDelChat = signal<Vuelo | null>(null);

  /** Ficha del proyecto: dónde está, qué tiene y si hay chat. */
  protected readonly resumen = signal<ResumenProyecto | null>(null);
  protected readonly narrativa = signal<NarrativaProyecto | null>(null);
  protected readonly cargandoNarrativa = signal(false);

  /**
   * ¿Hay algo sobre lo que preguntar?
   *
   * <p>Lo dice el SERVIDOR en el resumen, y solo si aún no ha llegado se deduce
   * de la lista de vuelos. El chat se activa con un reporte procesado, y esa es
   * una regla del sistema —el backend la impone con un 409—, no una decisión que
   * el navegador pueda tomar por su cuenta.
   */
  protected readonly hayReportes = computed(
    () => this.resumen()?.chat.disponible ?? this.vuelos().some((v) => chatListo(v)),
  );

  /**
   * PDF subido y leído, pendiente de que el usuario lo revise y lo confirme.
   * Mientras exista, se muestra la vista previa en un diálogo modal.
   */
  protected readonly previa = signal<PreviaReporte | null>(null);
  protected readonly confirmandoPrevia = signal(false);
  /** Vuelo desde el que se pidió reemplazar el reporte (para avisar si el PDF es de otro). */
  protected readonly vueloEsperadoPrevia = signal<string | null>(null);

  /** URL de la página N de la vista previa abierta. */
  protected readonly urlPaginaPrevia = (pagina: number): string => {
    const previa = this.previa();
    const proyecto = this.proyectoActivo.proyecto();
    return previa && proyecto ? this.proyectosApi.urlPaginaPrevia(proyecto.id, previa.token, pagina) : '';
  };

  /** Qué falta para tener chat. Es lo que se muestra al intentar abrirlo sin él. */
  protected readonly motivoSinChat = computed(
    () => this.resumen()?.chat.mensaje
      ?? 'El chat se activa cuando el proyecto tiene el reporte PDF de un vuelo procesado.',
  );
  protected readonly subiendoReporte = signal<number | null>(null);
  protected readonly validacion = signal<Validacion | null>(null);
  protected readonly proyectos = signal<readonly Proyecto[]>([]);

  /** Ortofotos del proyecto abierto, traídas del SERVIDOR. */
  protected readonly ortofotos = signal<readonly Ortofoto[]>([]);
  protected readonly cargandoOrtofotos = signal(false);
  protected readonly cargandoProyectos = signal(true);
  protected readonly subiendoAlProyecto = signal(false);
  protected readonly creandoProyecto = signal(false);
  protected readonly borrandoProyecto = signal(false);
  protected readonly vinculandoOrtofoto = signal<string | null>(null);

  private medicion: HerramientaMedicion | null = null;
  private ultimaLecturaCursor = 0;
  private siguienteId = 1;

  private overlayActivo: Overlay | null = null;
  private overlayImagen: Overlay | null = null;
  private readonly overlaysFijados = new Map<number, Overlay>();

  /** Cada consulta cancela la anterior que siguiera en vuelo. */
  private readonly consultas$ = new Subject<{ punto: PuntoGeografico; slug: string; id: number }>();

  constructor() {
    this.cargarCatalogo();
    this.cargarProyectos();
    this.escucharConsultas();

    this.sincronizarCapaDeLaRuta();
    this.sincronizarOverlayActivo();
    this.sincronizarOverlaysFijados();
    this.sincronizarOverlayImagen();
  }

  ngAfterViewInit(): void {
    this.mapa.crear(this.contenedorMapa().nativeElement);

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
    // El mapa lo libera MapaService, que se destruye con este componente.
    this.medicion?.destruir();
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
    // Un punto de resultados tiene PRIORIDAD sobre la consulta de píxel: si el
    // usuario acertó sobre una marca, quería esa marca. Sin esta precedencia,
    // cada intento de abrir una imagen dispararía además una consulta al ráster
    // y abriría dos paneles superpuestos sobre la misma coordenada.
    if (this.intentarSeleccionarImagen(punto)) {
      return;
    }
    this.consultarPunto(punto);
  }

  /** @returns `true` si el clic cayó sobre un punto de resultados. */
  private intentarSeleccionarImagen(punto: PuntoGeografico): boolean {
    if (!this.mapa.hayResultados) {
      return false;
    }
    const pixel = this.mapa.pixelDe(punto);
    const feature = pixel ? this.mapa.resultadoEn(pixel) : null;
    if (!feature) {
      return false;
    }

    const propiedades = feature.getProperties() as PropiedadesImagen;
    // La geometría vive en el SRC de la vista; el panel muestra grados.
    const geom = feature.getGeometry();
    const coordenada = geom && 'getCoordinates' in geom
      ? (geom as { getCoordinates(): Coordinate }).getCoordinates()
      : this.mapa.aCoordenadaVista(punto);
    const [lon, lat] = toLonLat(coordenada, SRC_VISTA);

    this.imagenSeleccionada.set({ propiedades, lon, lat, coordenada });
    // Cierra el panel de píxel: dos paneles anclados a la misma coordenada se
    // tapan entre sí y ninguno se lee.
    this.lecturaActiva.set(null);
    return true;
  }

  protected cerrarImagen(): void {
    this.imagenSeleccionada.set(null);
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
   * diciendo «Sin dato»: muestra además las coordenadas del punto pulsado. La
   * muestra se compone localmente con el mismo algoritmo UTM que usa el
   * backend, así que las cifras coinciden.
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

  /** Ancla el panel de la imagen, igual que los paneles de píxel. */
  private sincronizarOverlayImagen(): void {
    effect(() => {
      const seleccion = this.imagenSeleccionada();
      const elemento = this.elPanelImagen()?.nativeElement;

      if (!seleccion || !elemento) {
        if (this.overlayImagen) {
          this.mapa.quitarOverlay(this.overlayImagen);
          this.overlayImagen = null;
        }
        return;
      }

      this.overlayImagen ??= this.mapa.crearOverlay(
        elemento,
        this.posicionamientoPara(seleccion.coordenada),
      );
      if (!this.overlayImagen) {
        return;
      }
      this.overlayImagen.setPositioning(this.posicionamientoPara(seleccion.coordenada));
      this.overlayImagen.setPosition(seleccion.coordenada);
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

  // ── Catálogo y capa activa ────────────────────────────────────────────────

  private cargarCatalogo(): void {
    this.capasApi
      .listar()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (capas) => this.capas.set(capas),
        error: () => this.capas.set([]),
      });
  }

  /**
   * Sincroniza la URL con la capa del catálogo: /visor/:slug es enlazable desde
   * la portada y la ficha de la capa, y sobrevive a un recargado de página.
   */
  private sincronizarCapaDeLaRuta(): void {
    effect(() => {
      const slugRuta = this.slug();
      if (!slugRuta) {
        return;
      }
      const encontrada = this.capas().find((c) => c.slug === slugRuta);
      if (encontrada && encontrada.slug !== this.capaActiva()?.slug) {
        this.activarCapa(encontrada);
      }
    });
  }

  /**
   * Monta una ortofoto del proyecto.
   *
   * <p>Se traduce a `CapaResumen` y se activa con el MISMO método que una capa
   * del catálogo: el servidor devuelve las dos con la misma forma justamente
   * para que aquí no haya una sola rama condicional que las distinga.
   */
  protected alSeleccionarOrtofoto(ortofoto: Ortofoto | null): void {
    if (ortofoto === null) {
      this.desactivarCapa();
      return;
    }
    this.activarCapa({
      slug: ortofoto.slug,
      titulo: ortofoto.titulo,
      wmsLayer: ortofoto.wmsLayer,
      sridNativo: ortofoto.sridNativo,
      extension: ortofoto.extension,
      gsdCm: ortofoto.gsdCm,
      fechaCaptura: ortofoto.fechaCaptura,
      // De esto depende que un índice de vegetación se pinte con su rampa y que
      // la consulta de píxel muestre su valor en vez de un color.
      representacion: ortofoto.representacion,
      tipoProducto: ortofoto.tipoProducto,
      etiquetaTipo: ortofoto.etiquetaTipo,
    });
  }

  private activarCapa(capa: CapaResumen): void {
    this.capaActiva.set(capa);
    this.lecturaActiva.set(null);
    this.mapa.montarRaster(capa);
    this.mapa.encuadrar(capa);
  }

  private desactivarCapa(): void {
    this.capaActiva.set(null);
    this.lecturaActiva.set(null);
    this.mapa.desmontarRaster();
    void this.router.navigate(['/visor']);
  }

  // ── Proyectos ─────────────────────────────────────────────────────────────

  /** Identificador del proyecto activo. `0` significa «ninguno». */
  protected proyectoId(): number {
    return this.proyectoActivo.id() ?? 0;
  }

  /**
   * Carga la lista y, si había uno recordado, lo reabre.
   *
   * <p>Se recuerda el ID y no el proyecto entero: sus conteos cambian con cada
   * subida, y restaurar una copia vieja mostraría «0 vuelos» sobre un proyecto
   * que ya tiene tres.
   */
  private cargarProyectos(reabrirId?: number): void {
    this.proyectosApi
      .listar()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (proyectos) => {
          this.proyectos.set(proyectos);
          this.cargandoProyectos.set(false);

          const pedido = this.proyectoDeLaUrlAplicado ? NaN : Number(this.proyectoDeLaUrl());
          if (!this.proyectoDeLaUrlAplicado && this.proyectoDeLaUrl() !== undefined) {
            this.proyectoDeLaUrlAplicado = true;
            // Se quita de la URL: recargar la página no debe «volver» a abrirlo.
            void this.router.navigate([], { queryParams: { proyecto: null },
                                            queryParamsHandling: 'merge', replaceUrl: true });
          }
          const buscado = reabrirId
            ?? (Number.isInteger(pedido) && pedido > 0 ? pedido : null)
            ?? this.proyectoActivo.id()
            ?? this.proyectoActivo.idRecordado();
          const encontrado = proyectos.find((p) => p.id === buscado);

          if (encontrado) {
            this.proyectoActivo.refrescar(encontrado);
            if (this.proyectoActivo.id() !== encontrado.id) {
              this.abrirProyecto(encontrado);
            }
          } else if (buscado !== null && this.proyectoActivo.id() !== null) {
            // El proyecto activo ya no existe: alguien lo borró.
            this.cerrarProyecto();
          }
        },
        error: () => {
          this.proyectos.set([]);
          this.cargandoProyectos.set(false);
        },
      });
  }

  /**
   * Abre un proyecto. **Cierra el anterior sin preguntar**, que es la garantía
   * de que nunca haya dos campañas mezcladas en el mapa ni en el chat.
   */
  protected abrirProyecto(proyecto: Proyecto): void {
    this.limpiarVistaDelProyecto();
    this.proyectoActivo.activar(proyecto);
    // Un proyecto vacío solo admite una cosa: subirle archivos.
    this.pestana.set(proyecto.vuelos === 0 && proyecto.ortofotos === 0 ? 'subir' : 'resumen');
    this.cargarVuelos();
    this.cargarOrtofotos();
    this.cargarResumen();
  }

  protected cerrarProyecto(): void {
    this.limpiarVistaDelProyecto();
    this.proyectoActivo.desactivar();
    this.cargarProyectos();
  }

  /** Todo lo que pertenecía al proyecto anterior se retira del mapa y del chat. */
  private limpiarVistaDelProyecto(): void {
    this.resumen.set(null);
    this.narrativa.set(null);
    this.cargandoNarrativa.set(false);
    this.vueloActivo.set(null);
    this.vueloDelChat.set(null);
    this.chatAbierto.set(false);
    this.imagenSeleccionada.set(null);
    this.validacion.set(null);
    this.vuelos.set([]);
    this.ortofotos.set([]);
    this.capaActiva.set(null);
    this.mapa.desmontarRaster();
    this.totalPuntos.set(null);
    this.imagenesFallidas.set(0);
    this.mapa.desmontarResultados();
  }

  protected alCrearProyecto(datos: CrearProyecto): void {
    this.creandoProyecto.set(true);
    this.proyectosApi
      .crear(datos)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (proyecto) => {
          this.creandoProyecto.set(false);
          this.toasts.info(`Proyecto «${proyecto.nombre}» creado.`);
          this.abrirProyecto(proyecto);
          this.cargarProyectos(proyecto.id);
        },
        error: () => this.creandoProyecto.set(false),
      });
  }

  /**
   * Elimina un proyecto y todo lo que solo existía dentro de él.
   *
   * <p>Si era el abierto, se cierra la vista ANTES de recargar: dejarlo activo
   * mientras la lista se refresca mostraría durante un instante las capas y los
   * vuelos de un proyecto que ya no existe.
   */
  protected alEliminarProyecto(proyecto: Proyecto): void {
    this.borrandoProyecto.set(true);

    this.proyectosApi
      .eliminar(proyecto.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (respuesta) => {
          this.borrandoProyecto.set(false);
          if (this.proyectoActivo.id() === proyecto.id) {
            this.limpiarVistaDelProyecto();
            this.proyectoActivo.desactivar();
          }
          this.toasts.info(respuesta.mensaje);
          this.cargarProyectos();
        },
        error: () => this.borrandoProyecto.set(false),
      });
  }

  /**
   * Ortofotos del proyecto abierto.
   *
   * <p>Se recarga al abrir un proyecto, tras cada subida y tras vincular una
   * ortofoto a otro vuelo: es el servidor quien sabe qué archivos tiene.
   */
  private cargarOrtofotos(): void {
    if (this.proyectoId() === 0) {
      this.ortofotos.set([]);
      return;
    }
    this.cargandoOrtofotos.set(true);
    this.proyectosApi
      .ortofotos(this.proyectoId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (lista) => {
          this.ortofotos.set(lista);
          this.cargandoOrtofotos.set(false);
        },
        error: () => {
          this.ortofotos.set([]);
          this.cargandoOrtofotos.set(false);
        },
      });
  }

  /**
   * Ficha del proyecto, y después su redacción en prosa.
   *
   * <p>Dos peticiones y no una porque tienen tiempos incomparables: la ficha sale
   * de la base de datos al instante y es lo que se pinta; la prosa pasa por el
   * modelo de lenguaje local y tarda segundos. Encadenadas, el panel se quedaría
   * vacío todo ese rato.
   *
   * <p>Se recarga tras cada subida y cuando un reporte termina de procesarse:
   * ahí es cuando cambia el estado del chat.
   */
  private cargarResumen(): void {
    if (this.proyectoId() === 0) {
      return;
    }
    this.proyectosApi
      .resumen(this.proyectoId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resumen) => {
          this.resumen.set(resumen);
          this.cargarNarrativa(resumen);
        },
        // El interceptor ya avisa. Sin ficha, el panel sigue siendo utilizable.
        error: () => this.resumen.set(null),
      });
  }

  private cargarNarrativa(resumen: ResumenProyecto): void {
    // Si el texto no ha cambiado, la narrativa que ya está en pantalla sigue
    // valiendo: el servidor la cachea por ese mismo texto.
    if (this.narrativa() !== null && this.resumen()?.texto === resumen.texto) {
      return;
    }
    this.narrativa.set(null);
    this.cargandoNarrativa.set(true);

    this.proyectosApi
      .narrativa(this.proyectoId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (narrativa) => {
          this.narrativa.set(narrativa);
          this.cargandoNarrativa.set(false);
        },
        error: () => this.cargandoNarrativa.set(false),
      });
  }

  /** Encuadra el mapa sobre todas las capas del proyecto. */
  protected encuadrarProyecto(): void {
    const extension = this.resumen()?.extension;
    if (extension) {
      this.mapa.encuadrarZona(extension);
    }
  }

  /**
   * Sube el reporte, la ortofoto, o ambos.
   *
   * <p>No se pide el código de vuelo: viene dentro del PDF y el servidor lo lee
   * de ahí. Los avisos que devuelve —vuelo creado, reporte anterior archivado,
   * ortofoto sin asociar— se muestran tal cual: los redacta quien sabe qué pasó.
   */
  protected alSubirAlProyecto(archivos: ArchivosDeCarga): void {
    const proyecto = this.proyectoActivo.proyecto();
    if (!proyecto) {
      return;
    }
    if (archivos.reporte) {
      // El PDF NUNCA se registra directamente: primero se ve y se confirma.
      this.previsualizarReporte(archivos.reporte, null);
    }
    if (!archivos.ortofoto) {
      return;
    }
    this.subiendoAlProyecto.set(true);

    this.proyectosApi
      .cargar(proyecto.id, null, archivos.ortofoto, archivos.tipo)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resultado) => {
          this.subiendoAlProyecto.set(false);
          resultado.avisos.forEach((a) => this.toasts.info(a));
          this.cargarResumen();

          if (resultado.ortofoto) {
            this.cargarOrtofotos();
            this.pestana.set('capas');
          }
          this.cargarVuelos();
          this.cargarProyectos(proyecto.id);
        },
        error: (error: unknown) => {
          this.subiendoAlProyecto.set(false);
          this.avisarRechazo(error, 'No se pudo subir el archivo al proyecto.');
        },
      });
  }

  /**
   * Muestra el rechazo que el interceptor deja sin aviso (404, 413, 415, 422).
   *
   * <p>Son justo los que dicen qué corregir —el archivo pesa demasiado, no es una
   * ortofoto utilizable, el PDF no tiene la plantilla esperada—; sin esto, la
   * operación fallaba en silencio.
   */
  private avisarRechazo(error: unknown, porDefecto: string): void {
    const estado = (error as { status?: number })?.status;
    if (estado !== undefined && RECHAZOS_CON_MENSAJE.has(estado)) {
      this.toasts.error(this.toasts.mensajeDeError(error, porDefecto));
    }
  }

  // ── Vuelos ────────────────────────────────────────────────────────────────

  private cargarVuelos(): void {
    if (this.proyectoId() === 0) {
      this.vuelos.set([]);
      this.cargandoVuelos.set(false);
      return;
    }
    this.cargandoVuelos.set(true);
    this.reportesApi
      .listarVuelos(this.proyectoId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (vuelos) => {
          this.vuelos.set(vuelos);
          this.cargandoVuelos.set(false);
        },
        error: () => {
          // El interceptor ya avisa. Aquí solo se deja de esperar: el visor de
          // ortofotos sigue siendo plenamente utilizable sin el módulo de
          // reportes, y no debe quedarse con un «cargando…» perpetuo.
          this.vuelos.set([]);
          this.cargandoVuelos.set(false);
        },
      });
  }

  /**
   * Sube el PDF de un vuelo (§11.1).
   *
   * <p>Al terminar se recarga la lista, no se corrige a mano el estado local:
   * la extracción corre en segundo plano y el estado real lo sabe el servidor.
   * Reflejar aquí un READY optimista mostraría «con reporte» sobre un vuelo
   * cuya plantilla quizá el extractor acabe rechazando.
   */
  protected alSubirReporte(evento: { vuelo: Vuelo; archivo: File }): void {
    this.previsualizarReporte(evento.archivo, evento.vuelo);
  }

  // ── Vista previa del PDF ──────────────────────────────────────────────────

  /**
   * Sube el PDF a la zona de espera y abre su vista previa.
   *
   * <p>No se registra nada hasta que el usuario confirma: así puede comprobar,
   * viendo las páginas y lo que se leyó de ellas, que es el reporte que quería
   * subir y del vuelo que creía.
   */
  private previsualizarReporte(archivo: File, vueloEsperado: Vuelo | null): void {
    const proyecto = this.proyectoActivo.proyecto();
    if (!proyecto) {
      return;
    }
    this.subiendoReporte.set(vueloEsperado?.flightId ?? null);
    this.subiendoAlProyecto.set(true);
    this.proyectosApi
      .previsualizar(proyecto.id, archivo)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (previa) => {
          this.subiendoReporte.set(null);
          this.subiendoAlProyecto.set(false);
          this.vueloEsperadoPrevia.set(vueloEsperado?.flightCode ?? null);
          this.previa.set(previa);
        },
        error: (error: unknown) => {
          this.subiendoReporte.set(null);
          this.subiendoAlProyecto.set(false);
          this.avisarRechazo(error, 'No se pudo leer el reporte.');
        },
      });
  }

  protected confirmarPrevia(): void {
    const previa = this.previa();
    const proyecto = this.proyectoActivo.proyecto();
    if (!previa || !proyecto) {
      return;
    }
    this.confirmandoPrevia.set(true);
    this.proyectosApi
      .confirmarPrevia(proyecto.id, previa.token)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resultado) => {
          this.confirmandoPrevia.set(false);
          this.previa.set(null);
          resultado.avisos.forEach((a) => this.toasts.info(a));
          this.toasts.info('Reporte confirmado. Se está procesando e indexando para el chat.');
          this.pestana.set('vuelos');
          this.cargarVuelos();
          this.cargarResumen();
          this.cargarProyectos(proyecto.id);
          if (resultado.vueloId !== null) {
            this.esperarProcesado(resultado.vueloId);
          }
        },
        error: (error: unknown) => {
          this.confirmandoPrevia.set(false);
          // 404: la vista previa caducó. Se cierra para que el usuario vuelva a elegir el PDF.
          if ((error as { status?: number })?.status === 404) {
            this.previa.set(null);
          }
          this.avisarRechazo(error, 'No se pudo confirmar el reporte.');
        },
      });
  }

  protected descartarPrevia(): void {
    const previa = this.previa();
    const proyecto = this.proyectoActivo.proyecto();
    this.previa.set(null);
    if (previa && proyecto) {
      // Si ya caducó, el servidor responde 404 y no hay nada más que hacer.
      this.proyectosApi.descartarPrevia(proyecto.id, previa.token)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ error: () => undefined });
    }
  }

  /**
   * Sondea el estado hasta que la extracción termina.
   *
   * <p>La subida responde 202: cuando vuelve, el archivo está guardado pero el
   * parseo sigue. Sin este sondeo el usuario vería «en cola» y tendría que
   * recargar para enterarse de si funcionó.
   */
  private esperarProcesado(vueloId: number, intento = 0): void {
    // Extraer tarda segundos; indexar (embeddings en CPU), hasta un minuto.
    if (intento > 90) {
      this.toasts.info('El reporte sigue procesándose. Vuelva a consultarlo en unos momentos.');
      return;
    }
    setTimeout(() => {
      this.reportesApi
        .estadoReporte(this.proyectoId(), vueloId)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (detalle) => {
            const indexando = detalle.status === 'READY'
              && (detalle.indexStatus === 'PENDING' || detalle.indexStatus === 'INDEXING');
            if (detalle.status === 'PENDING' || detalle.status === 'PROCESSING' || indexando) {
              if (detalle.status === 'READY' && intento > 0 && !this.vuelos().some(
                (v) => v.flightId === vueloId && v.reportStatus === 'READY')) {
                // Extraído: los puntos ya se pueden ver mientras termina el índice.
                this.cargarVuelos();
              }
              this.esperarProcesado(vueloId, intento + 1);
              return;
            }
            this.cargarVuelos();
            this.cargarOrtofotos();
            // El estado del chat cambia justo aquí: hasta este momento no había
            // reporte procesado, y ahora puede haberlo.
            this.cargarResumen();
            this.avisarDeAdvertencias(detalle);
            const activo = this.vueloActivo();
            if (activo?.flightId === vueloId) {
              this.cargarValidacion(activo);
            }
          },
          error: () => this.cargarVuelos(),
        });
    }, 800);
  }

  /**
   * §11.2 — validación cruzada.
   *
   * <p>La más importante es la discrepancia de código de vuelo: significa que
   * se subió el reporte de OTRO vuelo, y es el error más caro de todos porque
   * los datos entran perfectamente y responden con total confianza sobre el
   * vuelo equivocado.
   */
  private avisarDeAdvertencias(detalle: DetalleReporte): void {
    if (detalle.status === 'FAILED') {
      this.toasts.error(
        detalle.errorCode === 'PLANTILLA_DESCONOCIDA'
          ? 'El PDF no tiene la plantilla esperada. No se extrajo ningún dato.'
          : 'El reporte no se pudo procesar.',
      );
      return;
    }

    const discrepancia = (detalle.warnings ?? [])
      .find((w) => w.detalle && 'flight_code_pdf' in w.detalle);
    if (discrepancia) {
      this.toasts.error(discrepancia.mensaje);
      return;
    }

    const ilegibles = (detalle.warnings ?? [])
      .filter((w) => w.codigo === 'CAMPO_ILEGIBLE').length;
    if (ilegibles > 0) {
      this.toasts.info(
        `Reporte procesado. ${ilegibles} campo(s) llegaron corruptos del PDF y quedaron sin valor.`,
      );
    } else {
      this.toasts.info('Reporte procesado correctamente.');
    }
    // Lo que el usuario estaba esperando: con el reporte indexado ya se puede
    // preguntar. Decirlo evita que tenga que descubrir solo que el botón cambió.
    if (detalle.chatDisponible ?? true) {
      this.toasts.success('El chat ya está disponible para consultar el PDF de este vuelo.');
    } else if (detalle.motivoChat) {
      this.toasts.warning(detalle.motivoChat);
    }
  }

  /**
   * §11.2 — ¿la ortofoto publicada es la que el reporte describe?
   *
   * <p>Se pide cada vez que se activa un vuelo y después de vincular una
   * ortofoto. No se cachea: la asociación puede cambiar desde otra pestaña, y
   * una comprobación de coherencia obsoleta es peor que ninguna — afirma que
   * algo cuadra basándose en un estado que ya no existe.
   */
  private cargarValidacion(vuelo: Vuelo): void {
    this.validacion.set(null);
    this.reportesApi
      .validacion(this.proyectoId(), vuelo.flightId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (v) => {
          this.validacion.set(v);
          const grave = v.hallazgos.find((h) => h.gravedad === 'GRAVE');
          if (grave) {
            this.toasts.error(grave.mensaje);
          }
        },
        error: () => this.validacion.set(null),
      });
  }

  protected alVincularOrtofoto(slug: string): void {
    const vuelo = this.vueloActivo();
    if (!vuelo) {
      return;
    }
    this.vinculandoOrtofoto.set(slug);
    this.reportesApi
      .asociarOrtofoto(this.proyectoId(), vuelo.flightId, slug)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.vinculandoOrtofoto.set(null);
          this.toasts.info('Ortofoto vinculada al vuelo.');
          this.cargarOrtofotos();
          this.cargarValidacion(vuelo);
        },
        error: (error: unknown) => {
          this.vinculandoOrtofoto.set(null);
          this.avisarRechazo(error, 'No se pudo vincular la ortofoto.');
        },
      });
  }

  protected alSeleccionarVuelo(vuelo: Vuelo | null): void {
    this.imagenSeleccionada.set(null);
    this.totalPuntos.set(null);
    this.imagenesFallidas.set(0);

    if (vuelo === null) {
      this.vueloActivo.set(null);
      this.validacion.set(null);
      this.mapa.desmontarResultados();
      return;
    }

    this.vueloActivo.set(vuelo);
    if (chatListo(vuelo)) {
      this.vueloDelChat.set(vuelo);
    }
    this.cargarValidacion(vuelo);
    this.escucharCargaDeResultados();
    this.mapa.montarResultados(
      this.reportesApi.urlResultados(this.proyectoId(), vuelo.flightId),
    );
  }

  /**
   * La fuente vectorial descarga el GeoJSON por su cuenta, así que el recuento
   * no se puede conocer al montar la capa: llega después, por este canal.
   *
   * <p>`take(1)` porque cada selección de vuelo se suscribe de nuevo; sin él,
   * cambiar de vuelo tres veces dejaría tres suscripciones vivas escribiendo
   * sobre las mismas señales.
   */
  private escucharCargaDeResultados(): void {
    this.mapa.resultadosCargados$
      .pipe(take(1), takeUntilDestroyed(this.destroyRef))
      .subscribe((conteo) => {
        if (conteo === null) {
          this.toasts.error('No se pudieron cargar los resultados de este vuelo.');
          this.vueloActivo.set(null);
          this.mapa.desmontarResultados();
          return;
        }
        this.totalPuntos.set(conteo.total);
        this.imagenesFallidas.set(conteo.fallidas);
      });
  }

  // ── Chat ──────────────────────────────────────────────────────────────────

  /**
   * Abre el chat sin exigir que antes se haya elegido un vuelo.
   *
   * <p>Si hay uno activo en el mapa, se hereda: es de lo que el usuario está
   * mirando. Si no, y hay exactamente un vuelo consultable, se elige solo —
   * obligar a escoger de una lista de uno es una pregunta sin contenido. Con
   * varios, el propio chat ofrece la lista.
   */
  /**
   * Sin reporte procesado no hay chat, y se dice por qué.
   *
   * <p>El botón no se deshabilita: un control apagado no explica nada y no se
   * puede enfocar con el teclado para leer su título. Al pulsarlo se muestra qué
   * falta —el mismo mensaje que da el servidor—, que es lo que el usuario
   * necesita para conseguirlo.
   */
  protected intentarAbrirChat(): void {
    if (!this.hayReportes()) {
      this.toasts.info(this.motivoSinChat());
      return;
    }
    this.abrirChatGeneral();
  }

  protected abrirChatGeneral(): void {
    if (!this.vueloDelChat()) {
      const consultables = this.vuelos().filter((v) => chatListo(v));
      const activo = this.vueloActivo();
      this.vueloDelChat.set(
        chatListo(activo) ? activo
          : consultables.length === 1 ? consultables[0]
          : null,
      );
    }
    this.chatAbierto.set(true);
  }

  /** Elección hecha DENTRO del chat. `null` vuelve a la lista. */
  protected alElegirVueloDelChat(vuelo: Vuelo | null): void {
    this.vueloDelChat.set(vuelo);
    // Pintar también sus puntos: preguntar por un vuelo y ver otro en el mapa
    // es justo la confusión que el alcance visible existe para evitar.
    if (vuelo && vuelo.flightId !== this.vueloActivo()?.flightId) {
      this.alSeleccionarVuelo(vuelo);
    }
  }

  protected cerrarChat(): void {
    this.chatAbierto.set(false);
  }

  /**
   * §11.5 — bidireccionalidad chat → mapa.
   *
   * <p>La coordenada se toma de los DATOS del resultado, nunca del texto que
   * escribió el modelo: leerla de la prosa sería confiar en que la transcribió
   * bien, que es justo lo que este sistema no asume en ninguna otra parte.
   */
  protected volarAPunto(punto: PuntoDeRespuesta): void {
    this.mapa.volarA({ lon: punto.lon, lat: punto.lat });

    if (!this.mapa.hayResultados) {
      return;
    }
    // Se abre también el panel de la imagen: volar sin resaltar nada dejaría al
    // usuario mirando un punto entre doscientos iguales.
    const feature = this.mapa.resultadoPorIndice(punto.imageIndex);
    if (feature) {
      this.imagenSeleccionada.set({
        propiedades: feature.getProperties() as PropiedadesImagen,
        lon: punto.lon,
        lat: punto.lat,
        coordenada: this.mapa.aCoordenadaVista({ lon: punto.lon, lat: punto.lat }),
      });
    }
  }

  // ── Medición y panel ──────────────────────────────────────────────────────

  protected alternarMedicion(modo: Exclude<ModoMedicion, null>): void {
    const nuevo = this.modoMedicion() === modo ? null : modo;
    this.modoMedicion.set(nuevo);
    this.medicion?.activar(nuevo);
  }

  protected limpiarMedicion(): void {
    this.modoMedicion.set(null);
    this.medicion?.limpiar();
  }

  /** Flechas izquierda/derecha entre pestañas, como manda el patrón ARIA de tabs. */
  protected alTeclearPestanas(evento: KeyboardEvent): void {
    const desplazamiento = evento.key === 'ArrowRight' ? 1 : evento.key === 'ArrowLeft' ? -1 : 0;
    if (!desplazamiento) {
      return;
    }
    evento.preventDefault();
    const indice = PESTANAS.findIndex((p) => p.id === this.pestana());
    const siguiente = PESTANAS[(indice + desplazamiento + PESTANAS.length) % PESTANAS.length];
    this.pestana.set(siguiente.id);
    queueMicrotask(() => document.getElementById(`pestana-${siguiente.id}`)?.focus());
  }

  /** En una tablet o un móvil el panel es un cajón: Esc o el velo lo cierran. */
  protected cerrarPanelSiFlotante(): void {
    if (window.innerWidth < ANCHO_PANEL_FIJO && this.panelLateralAbierto()) {
      this.panelLateralAbierto.set(false);
    }
  }

  protected alternarPanelLateral(): void {
    this.panelLateralAbierto.update((abierto) => !abierto);
    // El contenedor cambió de tamaño: OL debe recalcular su lienzo o el mapa
    // queda deformado hasta el siguiente gesto.
    setTimeout(() => this.mapa.actualizarTamano(), 270);
  }
}
