import Map from 'ol/Map';
import Overlay from 'ol/Overlay';
import Feature from 'ol/Feature';
import { LineString, Polygon } from 'ol/geom';
import Draw from 'ol/interaction/Draw';
import VectorLayer from 'ol/layer/Vector';
import VectorSource from 'ol/source/Vector';
import { getArea, getLength } from 'ol/sphere';
import { Circle as CircleStyle, Fill, Stroke, Style } from 'ol/style';
import type { EventsKey } from 'ol/events';
import { unByKey } from 'ol/Observable';

import { formatearDistancia, formatearSuperficie } from '../../../compartido/geo/utm.util';

export type ModoMedicion = 'distancia' | 'area' | null;

/**
 * Medición de distancias y superficies sobre el mapa.
 *
 * <p>Encapsulada fuera del componente porque es lógica de OpenLayers pura, con
 * su propio ciclo de vida (interacción activa, capa vectorial, superposiciones).
 * En el visor de la guía, esta misma funcionalidad vivía dentro de un componente
 * de 1296 líneas junto con la sesión, la carga de archivos y el mapa; separarla
 * es la corrección directa de ese problema (SRP).
 *
 * <p>Diferencia respecto a la guía: allí la distancia y el área se calculaban a
 * mano (fórmula esférica con R = 6378137). OpenLayers trae `getLength` y
 * `getArea` de `ol/sphere`, que hacen ese mismo cálculo geodésico teniendo en
 * cuenta la proyección de la vista. Se usa la de la librería: menos código
 * propio que mantener y que probar.
 */
export class HerramientaMedicion {

  private readonly fuente = new VectorSource();
  private readonly capa: VectorLayer<VectorSource>;
  private readonly superposiciones: Overlay[] = [];

  private interaccion: Draw | null = null;
  private claveCambio: EventsKey | null = null;
  private modo: ModoMedicion = null;

  constructor(private readonly mapa: Map) {
    this.capa = new VectorLayer({
      source: this.fuente,
      // Por encima de las capas ráster, pase lo que pase.
      zIndex: 100,
      style: new Style({
        fill: new Fill({ color: 'rgba(0, 87, 168, 0.15)' }),
        stroke: new Stroke({ color: '#0057A8', width: 2.5 }),
        image: new CircleStyle({
          radius: 5,
          fill: new Fill({ color: '#0057A8' }),
          stroke: new Stroke({ color: '#ffffff', width: 2 }),
        }),
      }),
    });
    this.mapa.addLayer(this.capa);
  }

  get modoActivo(): ModoMedicion {
    return this.modo;
  }

  /** Activa un modo de medición; pasar `null` lo desactiva. */
  activar(modo: ModoMedicion): void {
    this.detenerInteraccion();
    this.modo = modo;

    if (modo === null) {
      this.mapa.getViewport().style.cursor = '';
      return;
    }

    this.mapa.getViewport().style.cursor = 'crosshair';

    this.interaccion = new Draw({
      source: this.fuente,
      type: modo === 'area' ? 'Polygon' : 'LineString',
      style: new Style({
        fill: new Fill({ color: 'rgba(0, 87, 168, 0.12)' }),
        stroke: new Stroke({ color: '#0057A8', width: 2, lineDash: [8, 6] }),
        image: new CircleStyle({
          radius: 5,
          fill: new Fill({ color: '#ffffff' }),
          stroke: new Stroke({ color: '#0057A8', width: 2 }),
        }),
      }),
    });

    this.interaccion.on('drawstart', (evento) => this.alIniciarTrazo(evento.feature));
    this.interaccion.on('drawend', () => this.alTerminarTrazo());

    this.mapa.addInteraction(this.interaccion);
  }

  /** Elimina trazos y etiquetas, y desactiva la herramienta. */
  limpiar(): void {
    this.detenerInteraccion();
    this.modo = null;
    this.mapa.getViewport().style.cursor = '';
    this.fuente.clear();
    for (const superposicion of this.superposiciones) {
      this.mapa.removeOverlay(superposicion);
    }
    this.superposiciones.length = 0;
  }

  /** Libera todo lo añadido al mapa. Debe llamarse al destruir el componente. */
  destruir(): void {
    this.limpiar();
    this.mapa.removeLayer(this.capa);
  }

  // ── Interno ───────────────────────────────────────────────────────────────

  private alIniciarTrazo(feature: Feature): void {
    const etiqueta = this.crearEtiqueta();

    // La medida se actualiza mientras se dibuja: sin esta realimentación hay que
    // cerrar el trazo para saber si se llegó a la distancia buscada.
    this.claveCambio = feature.getGeometry()!.on('change', (evento) => {
      const geometria = evento.target as LineString | Polygon;
      const esArea = geometria instanceof Polygon;

      etiqueta.elemento.textContent = esArea
        ? formatearSuperficie(getArea(geometria))
        : formatearDistancia(getLength(geometria));

      etiqueta.superposicion.setPosition(
        esArea
          ? geometria.getInteriorPoint().getCoordinates().slice(0, 2)
          : geometria.getLastCoordinate(),
      );
    }) as EventsKey;
  }

  private alTerminarTrazo(): void {
    if (this.claveCambio) {
      unByKey(this.claveCambio);
      this.claveCambio = null;
    }
    // Se conserva el modo activo: medir varias veces seguidas es lo habitual.
  }

  /**
   * Crea la etiqueta flotante.
   *
   * <p>Se construye con `createElement` + `textContent`, nunca con `innerHTML`.
   * Aquí el contenido lo genera la propia aplicación, pero mantener el hábito
   * evita que un día alguien inserte texto de origen externo por esta vía.
   */
  private crearEtiqueta(): { elemento: HTMLElement; superposicion: Overlay } {
    const elemento = document.createElement('div');
    elemento.className = 'medicion-etiqueta';

    const superposicion = new Overlay({
      element: elemento,
      offset: [0, -14],
      positioning: 'bottom-center',
      // La etiqueta no debe robar los eventos del mapa: se sigue pudiendo
      // arrastrar y hacer clic por debajo de ella.
      stopEvent: false,
    });

    this.mapa.addOverlay(superposicion);
    this.superposiciones.push(superposicion);

    return { elemento, superposicion };
  }

  private detenerInteraccion(): void {
    if (this.interaccion) {
      this.mapa.removeInteraction(this.interaccion);
      this.interaccion = null;
    }
    if (this.claveCambio) {
      unByKey(this.claveCambio);
      this.claveCambio = null;
    }
  }
}
