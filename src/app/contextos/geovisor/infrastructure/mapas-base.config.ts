/**
 * Catálogo de mapas base del visor.
 *
 * <p>Es un archivo de CONFIGURACIÓN, no de lógica: añadir o quitar un mapa base
 * se hace aquí y en ningún otro sitio. Ni el selector ni el servicio del mapa
 * conocen ninguna de estas capas por su nombre; ambos iteran sobre esta lista.
 *
 * <p><strong>Los cuatro fondos y por qué son estos.</strong> Cada uno responde a
 * una pregunta distinta sobre la misma ortofoto, y ninguno es redundante con
 * otro:
 * <ul>
 *   <li><b>Satelital</b> — imagen limpia, sin una sola etiqueta encima. Es el
 *       fondo con el que se compara una ortofoto contra la referencia, y
 *       cualquier rótulo sobre ella entorpece esa comparación.</li>
 *   <li><b>Híbrido</b> — la MISMA imagen con vías y topónimos superpuestos. Es
 *       la que responde «dónde está esto», que sobre selva continua no se puede
 *       contestar mirando la imagen desnuda.</li>
 *   <li><b>Callejero</b> — cartografía vectorial: accesos, ríos y localidades.</li>
 *   <li><b>Claro</b> — fondo casi neutro, para que el color del ráster no
 *       compita con el del fondo.</li>
 * </ul>
 *
 * <p><strong>Criterio de selección (ADR-02).</strong> Solo fuentes gratuitas y
 * SIN clave de API, porque una clave convierte una dependencia técnica en una
 * dependencia administrativa: caduca, se filtra en el bundle —que es público— y
 * obliga a rotarla.
 *
 * <p><strong>Atribución.</strong> El campo `atribucion` no es decorativo: OSM
 * (ODbL) y CARTO exigen crédito visible, y Esri lo pide en sus términos de uso.
 * OpenLayers lo pinta en el control de atribución, que está siempre presente en
 * el mapa.
 *
 * <p><strong>Miniaturas.</strong> Gradientes CSS y no imágenes: cualquier
 * `url(https://…)` en una hoja de estilo haría fallar `scripts/check-csp.mjs`, y
 * una miniatura descargada del proveedor sería exactamente eso. Así la vista
 * previa funciona también en una red aislada, igual que el resto de la interfaz.
 *
 * <p><strong>Los dominios de aquí y la CSP van acoplados.</strong>
 * `deploy/nginx.conf` enumera en `img-src` uno a uno los servidores de teselas
 * que aparecen en este archivo. Añadir un proveedor obliga a tocar también esa
 * línea, y es deliberado: un fondo nuevo cuya CSP no se actualiza se queda en
 * blanco de forma ruidosa en lugar de abrir el origen con un comodín.
 */

/** Identificador estable; es lo que se persiste en la sesión. */
export type IdMapaBase = 'satelital' | 'hibrido' | 'callejero' | 'claro';

/** Un juego de teselas XYZ con su atribución y su nivel máximo de detalle. */
export interface OrigenTeselas {
  readonly urls: readonly string[];
  readonly atribucion: string;
  readonly maxZoom: number;
}

export interface DefinicionMapaBase {
  readonly id: IdMapaBase;
  readonly nombre: string;
  /** Para qué sirve; se muestra en el selector y como `title`. */
  readonly descripcion: string;
  /** Nombre de un SVG de `assets/icons/`, servido localmente. */
  readonly icono: string;
  /** Gradiente CSS que hace de miniatura. Sin recursos remotos. */
  readonly muestra: string;
  /** Teselas del fondo. */
  readonly fondo: OrigenTeselas;
  /**
   * Capas que se dibujan ENCIMA del fondo, en este orden.
   *
   * <p>Es lo único que separa al satelital del híbrido: la imagen es la misma y
   * el híbrido le añade vías y topónimos. Modelarlo como una lista —y no como un
   * booleano `conEtiquetas`— permite componer un fondo con las capas que haga
   * falta sin volver a tocar la fábrica de capas.
   */
  readonly sobrepuestas: readonly OrigenTeselas[];
}

// ── Orígenes reutilizados ───────────────────────────────────────────────────
//
// Se declaran una vez porque el satelital y el híbrido comparten exactamente la
// misma imagen: duplicar la URL invitaría a que un día divergieran y las dos
// opciones dejaran de ser comparables entre sí.

/** Imagen aérea de Esri, el fondo de «Satelital» y de «Híbrido». */
const IMAGEN_ESRI: OrigenTeselas = {
  urls: [
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  ],
  atribucion: '© Esri, Maxar, Earthstar Geographics',
  maxZoom: 19,
};

/** Red viaria, transparente salvo en las vías. */
const VIAS_ESRI: OrigenTeselas = {
  urls: [
    'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
  ],
  atribucion: '© Esri',
  maxZoom: 19,
};

/** Topónimos y límites administrativos. */
const ETIQUETAS_ESRI: OrigenTeselas = {
  urls: [
    'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
  ],
  atribucion: '© Esri',
  maxZoom: 19,
};

export const MAPAS_BASE: readonly DefinicionMapaBase[] = [
  {
    id: 'satelital',
    nombre: 'Satelital',
    descripcion: 'Imagen aérea limpia, sin rótulos. El fondo para comparar contra una ortofoto.',
    icono: 'public',
    muestra: 'linear-gradient(135deg, #1B3D2F 0%, #2E5E3A 45%, #5C7A4A 100%)',
    fondo: IMAGEN_ESRI,
    sobrepuestas: [],
  },
  {
    id: 'hibrido',
    nombre: 'Híbrido',
    descripcion: 'La misma imagen aérea con vías y topónimos encima. Para situarse sobre la selva.',
    icono: 'layers',
    muestra:
      'linear-gradient(135deg, #1B3D2F 0%, #2E5E3A 45%, #5C7A4A 100%), '
      + 'repeating-linear-gradient(115deg, rgba(255,255,255,0.5) 0 2px, transparent 2px 9px)',
    fondo: IMAGEN_ESRI,
    // Las vías van debajo de los topónimos: al revés, un nombre de localidad
    // quedaría tapado por la carretera que pasa justo por él.
    sobrepuestas: [VIAS_ESRI, ETIQUETAS_ESRI],
  },
  {
    id: 'callejero',
    nombre: 'Callejero',
    descripcion: 'OpenStreetMap: vías, ríos y localidades. Útil para ubicar accesos.',
    icono: 'map',
    muestra: 'linear-gradient(135deg, #F2EFE9 0%, #E8E0D8 50%, #CFD9C0 100%)',
    fondo: {
      urls: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      atribucion: '© OpenStreetMap contributors',
      maxZoom: 19,
    },
    sobrepuestas: [],
  },
  {
    id: 'claro',
    nombre: 'Claro',
    descripcion: 'CARTO Positron: fondo casi neutro. Máximo contraste para colores del ráster.',
    icono: 'light_mode',
    muestra: 'linear-gradient(135deg, #FFFFFF 0%, #F0F0EF 55%, #D9D9D6 100%)',
    fondo: {
      urls: [
        'https://a.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png',
        'https://b.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png',
        'https://c.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png',
        'https://d.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png',
      ],
      atribucion: '© OpenStreetMap contributors © CARTO',
      maxZoom: 19,
    },
    sobrepuestas: [],
  },
];

/** Mapa base inicial si la sesión no guarda ninguno. */
export const MAPA_BASE_POR_DEFECTO: IdMapaBase = 'satelital';

/**
 * Búsqueda por identificador con respaldo. Devuelve siempre una definición: un
 * identificador desconocido —una sesión antigua, un `sessionStorage` manipulado—
 * no debe dejar el visor sin fondo, solo caer al valor por defecto.
 */
export function definicionDe(id: IdMapaBase | string | null): DefinicionMapaBase {
  return (
    MAPAS_BASE.find((m) => m.id === id)
    ?? MAPAS_BASE.find((m) => m.id === MAPA_BASE_POR_DEFECTO)!
  );
}

/**
 * Crédito completo de un mapa base: el del fondo más el de cada sobrepuesta.
 *
 * <p>Se deduplica porque el híbrido apila tres servicios del mismo proveedor y
 * escribir «© Esri» tres veces en el panel sería ruido, no atribución. Vive aquí
 * y no en el selector para que la regla de qué se acredita salga del mismo sitio
 * que las capas acreditadas.
 */
export function atribucionDe(definicion: DefinicionMapaBase): string {
  const creditos = [definicion.fondo, ...definicion.sobrepuestas]
    .map((origen) => origen.atribucion)
    .filter((credito) => credito.length > 0);

  return [...new Set(creditos)].join(' · ');
}
