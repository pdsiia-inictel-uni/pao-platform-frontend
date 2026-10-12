import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  Renderer2,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { MuestraPixel, ValorBanda } from '../../domain/muestra-pixel.model';
import { Representacion } from '../../../catalogo/domain/capa-raster.model';
import { colorDeIndice } from '../../../geovisor/infrastructure/estilos-wms';
import { formatearGrados, formatearMetros } from '../../../../compartido/geo/utm.util';
import { ToastService } from '../../../../compartido/ui/toast.service';
import { CargandoComponent } from '../../../../compartido/ui/cargando.component';
import { IconoComponent } from '../../../../compartido/ui/icono.component';

/** Estado de la lectura que se está mostrando. */
export type EstadoLectura = 'cargando' | 'listo' | 'error';

/**
 * Panel flotante de la Consulta de Píxel, anclado a la coordenada del clic.
 *
 * <p>Sustituye al panel lateral fijo. La diferencia no es estética: leer el valor
 * de un píxel exige ver a la vez el número y el punto del que salió, y con el
 * resultado a 380 px de distancia esa correspondencia había que reconstruirla de
 * memoria en cada clic.
 *
 * <p><strong>Es presentacional puro.</strong> No conoce OpenLayers ni hace
 * peticiones: recibe la muestra ya resuelta y emite eventos. Quien lo ancla al
 * mapa es {@link MapaService}, que toma su elemento anfitrión y lo mete en un
 * `ol/Overlay`. Por eso puede probarse pasándole objetos literales, igual que el
 * panel al que reemplaza.
 *
 * <p><strong>CSP.</strong> Ni un manejador en línea. El cierre con Escape usa
 * `@HostListener`, el arrastre usa `Renderer2.listen` —que registra los oyentes
 * en tiempo de ejecución, no en el marcado— y el color de la muestra se aplica
 * con binding de estilo. Nada aquí exigiría `unsafe-inline` en `script-src`.
 */
@Component({
  selector: 'app-panel-pixel-flotante',
  standalone: true,
  imports: [IconoComponent, CargandoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './panel-pixel-flotante.component.html',
  styleUrl: './panel-pixel-flotante.component.scss',
})
export class PanelPixelFlotanteComponent {

  private readonly toasts = inject(ToastService);
  private readonly renderer = inject(Renderer2);
  private readonly anfitrion = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly muestra = input<MuestraPixel | null>(null);
  readonly estado = input<EstadoLectura>('listo');
  readonly tituloCapa = input<string>('');
  /**
   * Cómo se pinta la capa consultada. Con `RAMPA_INDICE`, lo que el servidor
   * devuelve no son componentes de color sino el valor del índice, y mostrarlo
   * como una banda más («GRAY_INDEX 0.73») obligaría a traducirlo de memoria.
   */
  readonly representacion = input<Representacion | undefined>(undefined);
  /** Una lectura fijada no se sustituye al consultar otro punto. */
  readonly fijado = input<boolean>(false);
  /** El conmutador de seguimiento solo se ofrece en el panel activo. */
  readonly permiteSeguimiento = input<boolean>(true);
  readonly seguimiento = input<boolean>(false);

  readonly cerrado = output<void>();
  readonly fijadoCambiado = output<boolean>();
  readonly seguimientoCambiado = output<boolean>();

  private readonly asa = viewChild<ElementRef<HTMLElement>>('asa');

  /** Desplazamiento manual acumulado por arrastre, en píxeles. */
  private readonly desplazamiento = signal<{ x: number; y: number }>({ x: 0, y: 0 });

  protected readonly transformacion = computed(() => {
    const { x, y } = this.desplazamiento();
    return x === 0 && y === 0 ? null : `translate(${x}px, ${y}px)`;
  });

  /** Bandas ordenadas R, G, B, A; cualquier otra banda va después. */
  protected readonly bandasOrdenadas = computed<ValorBanda[]>(() => {
    const bandas = this.muestra()?.bandas ?? [];
    const orden = ['RED_BAND', 'GREEN_BAND', 'BLUE_BAND', 'ALPHA_BAND'];

    return [...bandas].sort((a, b) => {
      const ia = orden.indexOf(a.nombre.toUpperCase());
      const ib = orden.indexOf(b.nombre.toUpperCase());
      return (ia === -1 ? orden.length : ia) - (ib === -1 ? orden.length : ib);
    });
  });

  /**
   * Alfa a cero es el caso que hay que anunciar con palabras. El backend ya lo
   * marca con `sinDato`, pero un píxel puede venir con bandas y ALPHA_BAND = 0
   * igualmente; entonces el color sería negro y se leería como una medición.
   */
  protected readonly alfaCero = computed(() => {
    const alfa = this.bandasOrdenadas().find((b) => b.nombre.toUpperCase() === 'ALPHA_BAND');
    return alfa !== undefined && alfa.valor === 0;
  });

  protected readonly sinDato = computed(() => this.muestra()?.sinDato === true || this.alfaCero());

  // ── Índice de vegetación ──────────────────────────────────────────────────

  /** Valor del índice si la capa consultada es uno; `null` en cualquier otro caso. */
  protected readonly valorIndice = computed<number | null>(() => {
    if (this.representacion() !== 'RAMPA_INDICE') {
      return null;
    }
    const banda = this.muestra()?.bandas
      .find((b) => b.nombre.toUpperCase() === 'GRAY_INDEX');
    return banda?.valor ?? null;
  });

  /** El mismo color con el que ese valor está pintado en el mapa. */
  protected readonly colorIndice = computed(() => colorDeIndice(this.valorIndice() ?? NaN));

  /**
   * Un valor fuera de −1…1 no es un índice: es el relleno con el que el archivo
   * marca «sin dato» (−9999 es el habitual). Decirlo evita leerlo como medición.
   */
  protected readonly indiceFueraDeRango = computed(() => {
    const valor = this.valorIndice();
    return valor !== null && (valor < -1 || valor > 1);
  });

  /**
   * Lectura orientativa del valor.
   *
   * <p>Son los tramos de uso común para NDVI. Se etiqueta como referencial a
   * propósito: el umbral exacto entre «rala» y «moderada» depende de la especie,
   * la fecha y el sensor, y presentarlo como un veredicto sería darle al número
   * una precisión que no tiene.
   */
  protected readonly interpretacionIndice = computed(() => {
    const valor = this.valorIndice();
    if (valor === null || this.indiceFueraDeRango()) {
      return '';
    }
    if (valor < 0) return 'Agua o superficie sin vegetación';
    if (valor < 0.2) return 'Suelo desnudo o vegetación muy rala';
    if (valor < 0.4) return 'Vegetación rala';
    if (valor < 0.6) return 'Vegetación moderada';
    return 'Vegetación densa';
  });

  /** Con decimales cuando los tiene: un índice vive entre −1 y 1. */
  protected valorFormateado(valor: number): string {
    return new Intl.NumberFormat('es-PE', { maximumFractionDigits: 4 }).format(valor);
  }

  protected etiquetaBanda(nombre: string): string {
    switch (nombre.toUpperCase()) {
      case 'RED_BAND':   return 'Rojo';
      case 'GREEN_BAND': return 'Verde';
      case 'BLUE_BAND':  return 'Azul';
      case 'ALPHA_BAND': return 'Alfa';
      default:           return nombre;
    }
  }

  /**
   * Anchura de la barra proporcional al valor, en porcentaje.
   *
   * <p>Acotada a 100: una escena de 16 bits trae valores de hasta 65 535, y sin
   * el tope la barra se saldría del panel.
   */
  protected porcentaje(valor: number): number {
    return Math.max(0, Math.min(100, Math.round((valor / 255) * 100)));
  }

  protected colorBarra(nombre: string): string {
    switch (nombre.toUpperCase()) {
      case 'RED_BAND':   return '#DC2626';
      case 'GREEN_BAND': return '#16A34A';
      case 'BLUE_BAND':  return '#2563EB';
      default:           return '#94A3B8';
    }
  }

  protected readonly grados = formatearGrados;
  protected readonly metros = formatearMetros;

  // ── Interacción ───────────────────────────────────────────────────────────

  protected cerrar(): void {
    this.cerrado.emit();
  }

  /**
   * Escape cierra el panel. Se escucha en el propio anfitrión y no en el
   * documento: con varias lecturas fijadas a la vez, un oyente global cerraría
   * todas de golpe, cuando lo que espera quien pulsa Escape es cerrar aquella en
   * la que está.
   */
  @HostListener('keydown.escape', ['$event'])
  protected alPulsarEscape(evento: Event): void {
    // Angular tipa el `$event` de un pseudo-evento de teclado como Event, no
    // como KeyboardEvent: aquí solo hace falta detener la propagación.
    evento.stopPropagation();
    this.cerrar();
  }

  protected alternarFijado(): void {
    this.fijadoCambiado.emit(!this.fijado());
  }

  protected alternarSeguimiento(): void {
    this.seguimientoCambiado.emit(!this.seguimiento());
  }

  // ── Arrastre ──────────────────────────────────────────────────────────────

  /**
   * Reposicionamiento manual con el puntero.
   *
   * <p>Mueve el panel, NO el ancla: la lectura sigue perteneciendo a la
   * coordenada donde se hizo clic, y por eso el desplazamiento es una simple
   * transformación visual. Al soltar, el panel se queda donde se dejó y continúa
   * siguiendo al punto durante el zoom y el desplazamiento del mapa.
   *
   * <p>`setPointerCapture` es lo que hace que el arrastre sobreviva a sacar el
   * cursor del panel: sin él, un movimiento rápido lo «suelta» a mitad de gesto.
   */
  protected iniciarArrastre(evento: PointerEvent): void {
    // Solo botón principal, y nunca desde un control interactivo.
    if (evento.button !== 0) {
      return;
    }
    evento.preventDefault();
    evento.stopPropagation();

    const inicio = this.desplazamiento();
    const origenX = evento.clientX;
    const origenY = evento.clientY;

    const asa = this.asa()?.nativeElement;
    asa?.setPointerCapture(evento.pointerId);

    const mover = this.renderer.listen('document', 'pointermove', (e: PointerEvent) => {
      this.desplazamiento.set({
        x: inicio.x + (e.clientX - origenX),
        y: inicio.y + (e.clientY - origenY),
      });
    });

    const soltar = this.renderer.listen('document', 'pointerup', () => {
      mover();
      soltar();
      asa?.releasePointerCapture(evento.pointerId);
      this.acotarAlViewport();
    });
  }

  /**
   * Impide que el panel quede fuera de la ventana tras un arrastre largo.
   *
   * <p>Se corrige al soltar y no durante el movimiento: acotar en cada
   * `pointermove` produce un panel que se «pega» al borde y da la sensación de
   * que el arrastre se ha roto.
   */
  private acotarAlViewport(): void {
    const caja = this.anfitrion.nativeElement.getBoundingClientRect();
    const margen = 8;
    let { x, y } = this.desplazamiento();

    if (caja.left < margen) {
      x += margen - caja.left;
    } else if (caja.right > window.innerWidth - margen) {
      x -= caja.right - (window.innerWidth - margen);
    }

    if (caja.top < margen) {
      y += margen - caja.top;
    } else if (caja.bottom > window.innerHeight - margen) {
      y -= caja.bottom - (window.innerHeight - margen);
    }

    this.desplazamiento.set({ x, y });
  }

  // ── Copiar ────────────────────────────────────────────────────────────────

  /** Copia la muestra como texto para pegarla en un cuaderno de campo. */
  protected async copiar(): Promise<void> {
    const m = this.muestra();
    if (!m) {
      return;
    }

    const lineas = [
      `Capa: ${this.tituloCapa() || m.slug}`,
      `WGS84: ${formatearGrados(m.coordenada.wgs84.lon)}, ${formatearGrados(m.coordenada.wgs84.lat)}`,
      `UTM ${m.coordenada.utm.zona} (EPSG:${m.coordenada.utm.epsg}): ` +
        `${formatearMetros(m.coordenada.utm.este)} E, ${formatearMetros(m.coordenada.utm.norte)} N`,
      this.sinDato()
        ? 'Sin dato (fuera del área útil de la ortofoto)'
        : this.bandasOrdenadas().map((b) => `${b.nombre}=${b.valor}`).join(' '),
      m.color && !this.sinDato() ? `Color: ${m.color.hex} ${m.color.rgb}` : '',
      `Consultado: ${m.consultadoEn}`,
    ].filter((linea) => linea.length > 0);

    try {
      await navigator.clipboard.writeText(lineas.join('\n'));
      this.toasts.success('Muestra copiada al portapapeles');
    } catch {
      // Sin permiso de portapapeles (o contexto no seguro): se avisa en vez de
      // fallar en silencio.
      this.toasts.warning('El navegador no permitió copiar al portapapeles');
    }
  }
}
