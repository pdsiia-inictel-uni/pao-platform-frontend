import { Injectable, OnDestroy } from '@angular/core';
import { Subject } from 'rxjs';

import Map from 'ol/Map';
import Overlay from 'ol/Overlay';
import View from 'ol/View';
import TileLayer from 'ol/layer/Tile';
import TileWMS from 'ol/source/TileWMS';
import { ScaleLine, defaults as controlesPorDefecto } from 'ol/control';
import { fromLonLat, toLonLat } from 'ol/proj';
import type { Coordinate } from 'ol/coordinate';
import type MapBrowserEvent from 'ol/MapBrowserEvent';
import type { Positioning } from 'ol/Overlay';

import type Feature from 'ol/Feature';

import { environment } from '../../../../environments/environment';
import { CapaResumen, Extension } from '../../catalogo/domain/capa-raster.model';
import { CapaResultados, crearCapaResultados } from '../../reportes/infrastructure/capa-resultados.factory';
import { SRC_VISTA, crearCapaBase, crearCapaRaster, extensionAVista } from './mapa.factory';

/**
 * Evento de interacción del mapa. OpenLayers 10 tipa `Map.on` con la unión de
 * los eventos DOM que pueden originarlo, así que los manejadores deben aceptar
 * esa unión completa.
 */
type EventoMapa = MapBrowserEvent<PointerEvent | KeyboardEvent | WheelEvent>;

/** Recuento de la capa de resultados, una vez descargada. */
export interface ConteoResultados {
  readonly total: number;
  /** Las que importan: el vuelo las cubrió y el procesamiento no las midió. */
  readonly fallidas: number;
}

/** Punto del mapa en grados, ya convertido desde el SRC de la vista. */
export interface PuntoGeografico {
  readonly lon: number;
  readonly lat: number;
}

/**
 * Propietario del `ol/Map`.
 *
 * <p><strong>Por qué un servicio y no el componente.</strong> Cómo se dibuja un
 * mapa y qué se muestra en pantalla cambian por motivos distintos. Aquí queda
 * TODO lo que sabe de OpenLayers; el componente solo presenta y reacciona a las
 * señales.
 *
 * <p><strong>Ámbito.</strong> Se provee en el componente del visor, no en la
 * raíz: hay un mapa por instancia del visor y su ciclo de vida es el de esa
 * instancia. Un servicio de raíz sobreviviría a la navegación y dejaría un
 * `ol/Map` apuntando a un elemento del DOM ya destruido.
 *
 * <p><strong>Orden de las capas.</strong> El fondo satelital es la primera capa
 * del mapa; la ortofoto, los resultados del vuelo y las mediciones se añaden
 * después y quedan siempre encima.
 */
@Injectable()
export class MapaService implements OnDestroy {

  private mapa: Map | null = null;
  private capaRaster: TileLayer<TileWMS> | null = null;

  private capaResultados: CapaResultados | null = null;

  private readonly _clics = new Subject<PuntoGeografico>();
  private readonly _movimientos = new Subject<PuntoGeografico>();
  private readonly _resultadosCargados = new Subject<ConteoResultados | null>();

  /** Clic simple sobre el mapa, en grados. */
  readonly clics$ = this._clics.asObservable();
  /** Cursor sobre el mapa (sin arrastre), en grados. */
  readonly movimientos$ = this._movimientos.asObservable();
  /**
   * Recuento de los puntos cargados, o `null` si la descarga falló.
   *
   * <p>La fuente vectorial descarga el GeoJSON por su cuenta y de forma
   * asíncrona, así que quien monta la capa no puede saber por retorno si
   * funcionó. Esto es lo que se lo cuenta.
   *
   * <p>El recuento se hace aquí, sobre las features ya parseadas, y no con una
   * segunda petición al servidor: el dato ya está en memoria, y preguntarlo
   * aparte abriría la puerta a que la cifra del panel y lo que se ve pintado no
   * coincidan.
   */
  readonly resultadosCargados$ = this._resultadosCargados.asObservable();

  // ── Ciclo de vida ─────────────────────────────────────────────────────────

  crear(contenedor: HTMLElement): void {
    this.mapa = new Map({
      target: contenedor,
      layers: [crearCapaBase()],
      view: new View({
        center: fromLonLat(environment.vistaInicial.centroLonLat, SRC_VISTA),
        zoom: environment.vistaInicial.zoom,
        // El ráster se amplía más allá de su resolución nativa para inspeccionar
        // píxeles individuales; sin subir maxZoom, el visor se detendría antes.
        maxZoom: 24,
        constrainResolution: false,
      }),
      controls: controlesPorDefecto({ attributionOptions: { collapsible: true } })
        .extend([new ScaleLine({ units: 'metric' })]),
    });

    this.mapa.on('singleclick', (evento) => this.emitir(this._clics, evento as EventoMapa));
    this.mapa.on('pointermove', (evento) => {
      const e = evento as EventoMapa;
      if (!e.dragging) {
        this.emitir(this._movimientos, e);
      }
    });

    // Si se seleccionó una capa antes de que existiera el mapa.
    if (this.capaRaster) {
      this.mapa.addLayer(this.capaRaster);
    }
  }

  ngOnDestroy(): void {
    this.mapa?.setTarget(undefined);
    this.mapa = null;
    this.capaResultados = null;
    this._clics.complete();
    this._movimientos.complete();
    this._resultadosCargados.complete();
  }

  /** Instancia cruda. Solo para colaboradores que ya encapsulan su propio OL. */
  get instancia(): Map | null {
    return this.mapa;
  }

  // ── Capa ráster ───────────────────────────────────────────────────────────

  montarRaster(capa: CapaResumen): void {
    this.desmontarRaster();

    this.capaRaster = crearCapaRaster(capa);
    this.mapa?.addLayer(this.capaRaster);
  }

  desmontarRaster(): void {
    if (this.capaRaster) {
      this.mapa?.removeLayer(this.capaRaster);
      this.capaRaster = null;
    }
  }

  /** Encuadra la ortofoto: sin esto habría que buscarla a mano sobre el Perú. */
  encuadrar(capa: CapaResumen): void {
    this.mapa?.getView().fit(extensionAVista(capa.extension), {
      padding: [70, 70, 70, 70],
      duration: 450,
      maxZoom: 19,
    });
  }

  /**
   * Encuadra una zona cualquiera: la de todas las capas del proyecto.
   *
   * <p>`maxZoom` más bajo que el de una sola capa: aquí se está mirando el
   * conjunto, y acercarse hasta el detalle de una imagen escondería el resto.
   */
  encuadrarZona(extension: Extension): void {
    this.mapa?.getView().fit(extensionAVista(extension), {
      padding: [70, 70, 70, 70],
      duration: 450,
      maxZoom: 16,
    });
  }

  // ── Capa de resultados por imagen ─────────────────────────────────────────

  /**
   * Monta los resultados del vuelo y encuadra el mapa sobre ellos.
   *
   * <p>Convive con la ortofoto en lugar de sustituirla: el sentido de esta capa
   * es ver los huecos de procesamiento SOBRE el terreno que se voló, y para eso
   * hacen falta las dos cosas a la vez.
   */
  montarResultados(url: string): void {
    this.desmontarResultados();

    this.capaResultados = crearCapaResultados(url);
    this.mapa?.addLayer(this.capaResultados);

    // El encuadre NO puede hacerse aquí: la fuente descarga el GeoJSON de forma
    // asíncrona y su extensión está vacía hasta que termina. Se espera al evento
    // en lugar de sondear con un temporizador.
    const fuente = this.capaResultados.getSource();
    fuente?.once('featuresloadend', () => {
      const extension = fuente.getExtent();
      if (extension && Number.isFinite(extension[0])) {
        this.mapa?.getView().fit(extension, {
          padding: [80, 80, 80, 80],
          duration: 450,
          maxZoom: 17,
        });
      }
      const features = fuente.getFeatures();
      this._resultadosCargados.next({
        total: features.length,
        fallidas: features.filter((f) => f.get('estado') === 'FALLO').length,
      });
    });

    fuente?.once('featuresloaderror', () => this._resultadosCargados.next(null));
  }

  desmontarResultados(): void {
    if (this.capaResultados) {
      this.mapa?.removeLayer(this.capaResultados);
      this.capaResultados = null;
    }
  }

  get hayResultados(): boolean {
    return this.capaResultados !== null;
  }

  /**
   * Punto de resultados bajo un píxel de pantalla, si lo hay.
   *
   * <p>`hitTolerance` en píxeles: acertar un círculo de 5 px de radio sobre un
   * mapa que se mueve es incómodo sin margen. `layerFilter` acota la búsqueda a
   * esta capa para que un clic no devuelva geometría de la medición.
   */
  resultadoEn(pixel: [number, number]): Feature | null {
    if (!this.mapa || !this.capaResultados) {
      return null;
    }
    const capa = this.capaResultados;
    const encontrado = this.mapa.forEachFeatureAtPixel(
      pixel,
      (feature) => feature as Feature,
      { layerFilter: (l) => l === capa, hitTolerance: 6 },
    );
    return encontrado ?? null;
  }

  /**
   * Punto de resultados por su índice de imagen.
   *
   * <p>Lo necesita la bidireccionalidad chat → mapa (§11.5): la respuesta dice
   * «la imagen 162» y hay que localizar ESA marca, no la que caiga bajo un
   * píxel. Se busca por el índice del PDF, que es la identidad estable —el
   * orden de las features no lo es.
   */
  resultadoPorIndice(indice: number): Feature | null {
    const fuente = this.capaResultados?.getSource();
    if (!fuente) {
      return null;
    }
    return fuente.getFeatures().find((f) => f.get('image_index') === indice) ?? null;
  }

  /** Píxel de pantalla de un punto geográfico, para consultar `resultadoEn`. */
  pixelDe(punto: PuntoGeografico): [number, number] | null {
    return this.aPixel(this.aCoordenadaVista(punto));
  }

  /** Centra y acerca sobre una coordenada. Es el «volar ahí» del requisito. */
  volarA(punto: PuntoGeografico, zoomMinimo = 17): void {
    const vista = this.mapa?.getView();
    if (!vista) {
      return;
    }
    vista.animate({
      center: this.aCoordenadaVista(punto),
      zoom: Math.max(vista.getZoom() ?? zoomMinimo, zoomMinimo),
      duration: 550,
    });
  }

  // ── Overlays ──────────────────────────────────────────────────────────────

  /**
   * Ancla un elemento del DOM a una coordenada.
   *
   * <p>`stopEvent: true` es imprescindible: sin él, un clic dentro del panel
   * flotante llegaría también al mapa y dispararía otra consulta de píxel justo
   * detrás del propio panel.
   */
  crearOverlay(elemento: HTMLElement, posicionamiento: Positioning): Overlay | null {
    // Devuelve null y no un overlay suelto si el mapa aún no existe: un overlay
    // sin mapa nunca llega a mostrarse, y quien lo guardara creyéndolo válido no
    // volvería a intentar crearlo. Mejor que el llamante vea que no hubo suerte.
    if (!this.mapa) {
      return null;
    }
    const overlay = new Overlay({
      element: elemento,
      positioning: posicionamiento,
      stopEvent: true,
      insertFirst: false,
    });
    this.mapa.addOverlay(overlay);
    return overlay;
  }

  quitarOverlay(overlay: Overlay): void {
    this.mapa?.removeOverlay(overlay);
  }

  /** Coordenada del SRC de la vista a partir de grados. */
  aCoordenadaVista(punto: PuntoGeografico): Coordinate {
    return fromLonLat([punto.lon, punto.lat], SRC_VISTA);
  }

  /** Píxel de pantalla de una coordenada; null si el mapa aún no existe. */
  aPixel(coordenada: Coordinate): [number, number] | null {
    const pixel = this.mapa?.getPixelFromCoordinate(coordenada);
    return pixel ? [pixel[0], pixel[1]] : null;
  }

  /** Tamaño del lienzo en píxeles, para decidir hacia dónde abrir un panel. */
  tamano(): [number, number] | null {
    const t = this.mapa?.getSize();
    return t ? [t[0], t[1]] : null;
  }

  /** Recalcula el lienzo tras un cambio de tamaño del contenedor. */
  actualizarTamano(): void {
    this.mapa?.updateSize();
  }

  private emitir(destino: Subject<PuntoGeografico>, evento: EventoMapa): void {
    const [lon, lat] = toLonLat(evento.coordinate, SRC_VISTA);
    destino.next({ lon, lat });
  }
}
