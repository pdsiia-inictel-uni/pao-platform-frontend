import { RestriccionesDeCarga } from './carga.model';

/**
 * Validación de un archivo ANTES de enviarlo.
 *
 * <p><strong>Esto no es un control de seguridad.</strong> Todo lo que hay aquí
 * lo controla quien envía la petición: la extensión del nombre, el tipo MIME que
 * declara el navegador y hasta el propio código, si no se usa un navegador. El
 * servidor vuelve a comprobarlo todo y además mira lo único que no se puede
 * falsificar —los primeros bytes del contenido—. Su valor es otro: evitar que
 * alguien espere dos minutos a que suban 200 MB para que le digan que el archivo
 * no servía.
 *
 * <p>Funciones puras, sin dependencias de Angular, igual que `utm.util.ts`: se
 * prueban sin levantar un TestBed y se pueden reutilizar desde cualquier
 * componente.
 */

export type MotivoRechazo =
  | 'extension'
  | 'tipo-mime'
  | 'vacio'
  | 'demasiado-grande'
  | 'ilegible';

export interface ResultadoValidacion {
  readonly valido: boolean;
  readonly motivo?: MotivoRechazo;
  /** Mensaje en español, listo para mostrar. */
  readonly mensaje?: string;
}

const VALIDO: ResultadoValidacion = { valido: true };

/**
 * Lo que cada formato admitido declara de sí mismo.
 *
 * <p>Se comprueba la firma que corresponde a la EXTENSIÓN del archivo, no
 * cualquiera de las dos. Si bastara con que el contenido fuese uno u otro
 * formato, un ZIP renombrado a `.tif` pasaría la comprobación por ser un ZIP
 * válido, y precisamente ese es el caso que esta función existe para detectar.
 *
 * <p>Es la única tabla del frontend que duplica algo del backend
 * (`FormatoDeCarga` y `FirmaArchivo`). La duplicación es deliberada —una de las
 * dos comprobaciones ocurre sin red y la otra es la que cuenta— y solo es
 * aceptable mientras ambas coincidan, que es lo que verifican las pruebas de
 * los dos lados.
 */
interface FormatoAdmitido {
  readonly etiqueta: string;
  readonly extensiones: readonly string[];
  readonly firmas: readonly (readonly number[])[];
  readonly tiposMime: readonly string[];
}

const FORMATOS: readonly FormatoAdmitido[] = [
  {
    etiqueta: 'GeoTIFF',
    extensiones: ['.tif', '.tiff'],
    firmas: [
      [0x49, 0x49, 0x2a, 0x00], // little-endian, TIFF clásico
      [0x4d, 0x4d, 0x00, 0x2a], // big-endian, TIFF clásico
      [0x49, 0x49, 0x2b, 0x00], // little-endian, BigTIFF
      [0x4d, 0x4d, 0x00, 0x2b], // big-endian, BigTIFF
    ],
    tiposMime: ['image/tiff', 'image/tif'],
  },
  {
    etiqueta: 'KMZ',
    extensiones: ['.kmz'],
    // Un KMZ es un ZIP: cabecera de entrada local. Que lo sea no garantiza que
    // dentro haya un GroundOverlay; eso solo lo puede saber el servidor.
    firmas: [[0x50, 0x4b, 0x03, 0x04]],
    tiposMime: [
      'application/vnd.google-earth.kmz',
      'application/zip',
      'application/x-zip-compressed',
    ],
  },
];

/** Formato que sugiere la extensión del nombre, o `null` si no se reconoce. */
function formatoDe(nombre: string): FormatoAdmitido | null {
  const enMinusculas = nombre.toLowerCase();
  return (
    FORMATOS.find((formato) =>
      formato.extensiones.some((ext) => enMinusculas.endsWith(ext)),
    ) ?? null
  );
}

/**
 * Comprobaciones inmediatas: nombre, tipo declarado y tamaño.
 *
 * <p>Se hacen sin leer el archivo, así que responden al instante y sirven para
 * la retroalimentación mientras se arrastra el fichero sobre la zona de carga.
 */
export function validarArchivo(
  archivo: File,
  restricciones: RestriccionesDeCarga,
): ResultadoValidacion {

  const nombre = archivo.name.toLowerCase();
  const extensionValida = restricciones.extensionesPermitidas.some((ext) =>
    nombre.endsWith(ext.toLowerCase()),
  );

  if (!extensionValida) {
    return {
      valido: false,
      motivo: 'extension',
      mensaje:
        `«${archivo.name}» no es un archivo ${restricciones.extensionesPermitidas.join(' o ')}. ` +
        `Suba la ortofoto en formato ${etiquetasDe(restricciones)}.`,
    };
  }

  // El tipo MIME solo se comprueba si el navegador lo proporciona: para .tif y
  // para .kmz depende del sistema operativo y a menudo llega vacío. Rechazar por
  // un valor ausente descartaría archivos perfectamente válidos.
  //
  // Se contrasta contra los tipos DEL FORMATO que sugiere la extensión, no
  // contra la lista completa del servidor: si no, un .tif declarado como ZIP
  // pasaría por ser un tipo válido... para un KMZ.
  const formato = formatoDe(archivo.name);
  const tiposEsperados = formato ? formato.tiposMime : restricciones.tiposMimePermitidos;

  if (archivo.type && !tiposEsperados.includes(archivo.type)) {
    return {
      valido: false,
      motivo: 'tipo-mime',
      mensaje:
        `El archivo se declara como «${archivo.type}» y se esperaba ` +
        `${formato ? 'un ' + formato.etiqueta : 'otro tipo de archivo'}. ` +
        'Compruebe que no haya cambiado la extensión de otro tipo de archivo.',
    };
  }

  if (archivo.size === 0) {
    return {
      valido: false,
      motivo: 'vacio',
      mensaje: 'El archivo está vacío. Seleccione una ortofoto válida.',
    };
  }

  if (archivo.size > restricciones.tamanoMaximoBytes) {
    return {
      valido: false,
      motivo: 'demasiado-grande',
      mensaje:
        `El archivo pesa ${formatearTamano(archivo.size)} y el máximo permitido es ` +
        `${restricciones.tamanoMaximoMb} MB. Reduzca la resolución o recorte el área antes de subirlo.`,
    };
  }

  return VALIDO;
}

/** «GeoTIFF o KMZ», acotado a los formatos que el servidor dice admitir. */
function etiquetasDe(restricciones: RestriccionesDeCarga): string {
  const admitidos = FORMATOS.filter((formato) =>
    formato.extensiones.some((ext) =>
      restricciones.extensionesPermitidas.some((permitida) => permitida.toLowerCase() === ext),
    ),
  );
  const etiquetas = (admitidos.length > 0 ? admitidos : FORMATOS).map((f) => f.etiqueta);
  return etiquetas.join(' o ');
}

/**
 * Comprueba la firma leyendo los primeros bytes del archivo.
 *
 * <p>Es la parte de «verificar que no esté corrupto» que sí se puede hacer en el
 * navegador: detecta un archivo truncado a cero, un PDF renombrado a .tif o un
 * ZIP con la extensión cambiada, sin transferir nada. Solo lee 4 bytes, así que
 * es instantánea incluso con archivos de cientos de megabytes.
 *
 * <p>Lo que NO puede detectar es un TIFF con la cabecera correcta y el resto
 * dañado, ni un KMZ que sea un ZIP válido pero no lleve dentro un GroundOverlay:
 * eso exige interpretar la estructura completa y lo hace el servidor.
 */
export async function validarFirma(archivo: File): Promise<ResultadoValidacion> {
  const formato = formatoDe(archivo.name);

  // Extensión que el servidor admite pero este código no conoce: no se inventa
  // un veredicto. La firma la comprobará el servidor de todos modos.
  if (!formato) {
    return VALIDO;
  }

  try {
    const cabecera = new Uint8Array(await archivo.slice(0, 4).arrayBuffer());

    if (cabecera.length < 4) {
      return {
        valido: false,
        motivo: 'vacio',
        mensaje: 'El archivo está vacío o truncado: no contiene una imagen legible.',
      };
    }

    const coincide = formato.firmas.some((firma) =>
      firma.every((byte, i) => cabecera[i] === byte),
    );

    if (!coincide) {
      return {
        valido: false,
        motivo: 'ilegible',
        mensaje:
          `El contenido del archivo no es un ${formato.etiqueta}, aunque su nombre lo parezca. ` +
          'Puede estar dañado o ser un archivo de otro tipo renombrado.',
      };
    }

    return VALIDO;
  } catch {
    // Ocurre si el archivo desapareció del disco entre que se seleccionó y se
    // fue a leer, o si el navegador deniega el acceso.
    return {
      valido: false,
      motivo: 'ilegible',
      mensaje: 'No se pudo leer el archivo. Compruebe que sigue disponible e inténtelo de nuevo.',
    };
  }
}

/** Tamaño legible. Base 1024, que es la que usa el límite del servidor. */
export function formatearTamano(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${kb.toFixed(0)} KB`;
  }
  const mb = kb / 1024;
  return mb < 1024 ? `${mb.toFixed(1)} MB` : `${(mb / 1024).toFixed(2)} GB`;
}

