import { Injectable, OnDestroy } from '@angular/core';
import { Subject } from 'rxjs';

import Map from 'ol/Map';
import Overlay from 'ol/Overlay';
import View from 'ol/View';
import LayerGroup from 'ol/layer/Group';
import TileLayer from 'ol/layer/Tile';
import TileWMS from 'ol/source/TileWMS';
import { ScaleLine, defaults as controlesPorDefecto } from 'ol/control';
import { fromLonLat, toLonLat } from 'ol/proj';
import type { Coordinate } from 'ol/coordinate';
import type MapBrowserEvent from 'ol/MapBrowserEvent';
import type { Positioning } from 'ol/Overlay';

import { environment } from '../../../../environments/environment';
import { CapaResumen } from '../../catalogo/domain/capa-raster.model';
import { SRC_VISTA, crearCapaRaster, crearCapasBase, extensionAVista } from './mapa.factory';
import { IdMapaBase, definicionDe } from './mapas-base.config';

/**
 * Evento de interacción del mapa. OpenLayers 10 tipa `Map.on` con la unión de
 * los eventos DOM que pueden originarlo, así que los manejadores deben aceptar
 * esa unión completa.
 */
type EventoMapa = MapBrowserEvent<PointerEvent | KeyboardEvent | WheelEvent>;

/** Punto del mapa en grados, ya convertido desde el SRC de la vista. */
export interface PuntoGeografico {
  readonly lon: number;
  readonly lat: number;
}

/**
 * Propietario del `ol/Map`.
 *
 * <p><strong>Por qué un servicio y no el componente.</strong> Antes el visor
 * creaba el mapa, las capas base, la capa ráster y los manejadores en su propio
 * cuerpo. Eso mezclaba dos responsabilidades que cambian por motivos distintos
 * —cómo se dibuja un mapa y qué se muestra en pantalla— y hacía imposible probar
 * la primera sin montar la segunda. Aquí queda TODO lo que sabe de OpenLayers;
 * el componente solo presenta y reacciona a las señales.
 *
 * <p><strong>Ámbito.</strong> Se provee en el componente del visor, no en la
 * raíz: hay un mapa por instancia del visor y su ciclo de vida es el de esa
 * instancia. Un servicio de raíz sobreviviría a la navegación y dejaría un
 * `ol/Map` apuntando a un elemento del DOM ya destruido.
 *
 * <p><strong>Orden de las capas.</strong> Los fondos viven en un `LayerGroup` y
 * la ortofoto se añade después, siempre encima. Gracias a eso, cambiar de mapa
 * base es reemplazar el contenido del grupo: no se toca la vista —centro y
 * zoom—, ni la capa ráster, ni los overlays abiertos, que es literalmente el
 * requisito de «cambiar de fondo sin perder el estado».
 */
@Injectable()
export class MapaService implements OnDestroy {

  private mapa: Map | null = null;
  private readonly grupoBase = new LayerGroup({ layers: [] });
  private capaRaster: TileLayer<TileWMS> | null = null;

  private readonly _clics = new Subject<PuntoGeografico>();
  private readonly _movimientos = new Subject<PuntoGeografico>();

  /** Clic simple sobre el mapa, en grados. */
  readonly clics$ = this._clics.asObservable();
  /** Cursor sobre el mapa (sin arrastre), en grados. */
  readonly movimientos$ = this._movimientos.asObservable();

  // ── Ciclo de vida ─────────────────────────────────────────────────────────

  crear(contenedor: HTMLElement, mapaBase: IdMapaBase): void {
    this.aplicarMapaBase(mapaBase);

    this.mapa = new Map({
      target: contenedor,
      layers: [this.grupoBase],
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
    this.destruir();
  }

  destruir(): void {
    this.mapa?.setTarget(undefined);
    this.mapa = null;
    this._clics.complete();
    this._movimientos.complete();
  }

  /** Instancia cruda. Solo para colaboradores que ya encapsulan su propio OL. */
  get instancia(): Map | null {
    return this.mapa;
  }

  // ── Mapa base ─────────────────────────────────────────────────────────────

  /**
   * Sustituye el fondo conservando todo lo demás.
   *
   * <p>Se reemplaza la colección del grupo, no las capas del mapa: la ortofoto y
   * los overlays son hijos del mapa, no del grupo, y por eso ni se enteran.
   */
  aplicarMapaBase(id: IdMapaBase): void {
    const capas = this.grupoBase.getLayers();
    capas.clear();
    capas.extend(crearCapasBase(definicionDe(id)));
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
