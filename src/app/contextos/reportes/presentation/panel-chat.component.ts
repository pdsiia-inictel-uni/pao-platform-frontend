import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { environment } from '../../../../environments/environment';
import { IconoComponent } from '../../../compartido/ui/icono.component';
import { ChatApi } from '../infrastructure/chat.api';
import { EventoResultado, FuenteChat, PuntoDeRespuesta, Turno, puntoDe } from '../domain/chat.model';
import { Vuelo, chatListo, formatearFecha } from '../domain/vuelo.model';

/**
 * Chat sobre un vuelo, como tarjeta flotante sobre el mapa.
 *
 * <p><strong>Por qué flotante y no una tercera columna.</strong> Como tarjeta
 * anclada abajo a la derecha, el chat ocupa sitio solo mientras se usa y el
 * mapa —que es el contexto de lo que se pregunta— se mantiene entero detrás.
 *
 * <p><strong>El selector de vuelo vive DENTRO del chat.</strong> Se abre el chat
 * y, si no hay vuelo activo, lo primero que ofrece es elegirlo.
 *
 * <p><strong>El alcance está siempre visible</strong> (§11.4): la misma pregunta
 * tiene respuestas distintas según el vuelo, y una respuesta correcta sobre el
 * vuelo equivocado es indistinguible de una respuesta correcta.
 */
@Component({
  selector: 'app-panel-chat',
  standalone: true,
  imports: [FormsModule, IconoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="chat" aria-labelledby="chat-titulo">

      <header class="chat__cabecera">
        @if (vuelo(); as v) {
          <span class="chat__punto" aria-hidden="true"></span>
          <div class="chat__alcance">
            <h2 id="chat-titulo">Consultando</h2>
            <p class="chat__vuelo">
              {{ v.flightCode }}
              @if (v.captureDate) {
                <span class="chat__fecha">· {{ fecha(v.captureDate) }}</span>
              }
            </p>
          </div>
          @if (consultables().length > 1) {
            <button type="button" class="chat__icono" title="Cambiar de vuelo"
                    (click)="elegirVuelo.emit(null)">
              <app-icono nombre="arrow_back" etiqueta="Cambiar de vuelo" />
            </button>
          }
        } @else {
          <app-icono class="chat__icono-titulo" nombre="forum" />
          <div class="chat__alcance">
            <h2 id="chat-titulo">Preguntar</h2>
            <p class="chat__vuelo">Elija un vuelo</p>
          </div>
        }

        <button type="button" class="chat__icono" title="Minimizar"
                (click)="minimizar.emit()">
          <app-icono nombre="remove" etiqueta="Minimizar" />
        </button>
        <button type="button" class="chat__icono" title="Cerrar"
                (click)="cerrar.emit()">
          <app-icono nombre="close" etiqueta="Cerrar" />
        </button>
      </header>

      <!-- ── Sin vuelo elegido: se elige aquí mismo ── -->
      @if (!vuelo()) {
        <div class="chat__cuerpo">
          @if (consultables().length === 0) {
            <div class="aviso">
              <app-icono nombre="upload_file" />
              <p>
                Ningún vuelo tiene todavía un reporte confirmado e indexado.
                Suba el PDF de resultados, revíselo en la vista previa y confírmelo
                para poder preguntar sobre él.
              </p>
            </div>
          } @else {
            <p class="chat__instruccion">¿Sobre qué vuelo quiere preguntar?</p>
            <ul class="eleccion">
              @for (v of consultables(); track v.flightId) {
                <li>
                  <button type="button" (click)="elegirVuelo.emit(v)">
                    <app-icono nombre="flight" />
                    <span>
                      <strong>{{ v.flightCode }}</strong>
                      @if (v.captureDate) { <em>{{ fecha(v.captureDate) }}</em> }
                    </span>
                    <app-icono nombre="chevron_right" />
                  </button>
                </li>
              }
            </ul>
          }
        </div>
      } @else {

        <!-- ── Hilo ── -->
        <div class="chat__cuerpo" #hilo role="log" aria-live="polite">
          @if (turnos().length === 0) {
            <div class="bienvenida">
              <p class="bienvenida__titulo">Pregunte sobre el reporte PDF de este vuelo.</p>
              <p class="bienvenida__nota">
                Se buscan los pasajes del PDF más parecidos a su pregunta y la respuesta
                los cita. Si una cifra no está en ellos, la respuesta se descarta.
              </p>
              <div class="sugerencias">
                @for (s of sugerencias; track s) {
                  <button type="button" (click)="preguntarRapido(s)">{{ s }}</button>
                }
              </div>
            </div>
          }

          @for (turno of turnos(); track turno.id) {
            <article class="turno" [class.turno--usuario]="turno.rol === 'usuario'">
              <div class="burbuja" [class.burbuja--error]="!!turno.error">
                @if (turno.error) {
                  <p class="burbuja__error">
                    <app-icono nombre="error_outline" /> {{ turno.error }}
                  </p>
                } @else if (turno.enCurso && !turno.texto) {
                  <span class="escribiendo" aria-label="Preparando la respuesta">
                    <i></i><i></i><i></i>
                  </span>
                } @else {
                  <p class="burbuja__texto">{{ turno.texto }}</p>
                }

                @if (turno.resultado; as r) {
                  <!--
                    El pie no es decoración: dice de dónde salió la cifra y si la
                    redacción del modelo superó la verificación. Sin él, una
                    respuesta de reserva y una del modelo se leen igual.
                  -->
                  <footer class="pie">
                    @if (r.unreadable) {
                      <span class="marca marca--ilegible">
                        <app-icono nombre="warning_amber" /> dato ilegible en el reporte
                      </span>
                    } @else if (r.sourceType === 'NO_DATA' || r.sourceType === 'SIN_CONTEXTO') {
                      <span class="marca">no está en el reporte</span>
                    } @else {
                      <span class="marca">{{ etiquetaFuente(r.sourceType) }}</span>
                    }

                    @if (!r.verified) {
                      <span class="marca marca--respaldo" [title]="r.fallbackReason ?? ''">
                        <app-icono nombre="check_circle" /> pasajes literales del PDF
                      </span>
                    }

                    @if (puntoDeRespuesta(r); as p) {
                      <button type="button" class="marca marca--volar" (click)="volarA.emit(p)">
                        <app-icono nombre="my_location" /> ver imagen {{ p.imageIndex }}
                      </button>
                    }
                  </footer>

                  @if (r.sources?.length) {
                    <!-- De dónde sale la respuesta: los fragmentos del PDF que se le
                         dieron al modelo, con su página para comprobarlo en el original. -->
                    <details class="fuentes">
                      <summary>Fuentes en el PDF ({{ r.sources!.length }})</summary>
                      <ol>
                        @for (f of r.sources!; track f.ref) {
                          <li>
                            <span class="fuentes__ref">{{ f.ref }}</span>
                            <span class="fuentes__texto">
                              <strong>{{ f.titulo }}</strong>
                              <span class="fuentes__extracto">{{ f.extracto }}</span>
                            </span>
                            @if (f.pagina) {
                              <a class="fuentes__pagina" [href]="urlPagina(f)" target="_blank"
                                 rel="noopener" [title]="'Abrir la página ' + f.pagina + ' del PDF'">
                                pág. {{ f.pagina }} <app-icono nombre="open_in_new" />
                              </a>
                            }
                          </li>
                        }
                      </ol>
                    </details>
                  }
                }
              </div>
            </article>
          }
        </div>

        <!-- ── Entrada ── -->
        <form class="chat__entrada" (submit)="enviar($event)">
          <input
            type="text"
            name="pregunta"
            [(ngModel)]="borrador"
            [disabled]="ocupado()"
            placeholder="Escriba su pregunta…"
            autocomplete="off"
            aria-label="Pregunta"
          />
          <button type="submit" [disabled]="ocupado() || !borrador.trim()"
                  [title]="ocupado() ? 'Esperando respuesta' : 'Enviar'">
            <app-icono [nombre]="ocupado() ? 'hourglass_empty' : 'send'"
                       [etiqueta]="ocupado() ? 'Esperando respuesta' : 'Enviar'" />
          </button>
        </form>
      }
    </section>
  `,
  styles: `
    .chat {
      display: flex; flex-direction: column;
      width: min(23rem, calc(100vw - 2rem));
      height: min(32rem, calc(100vh - 14rem));
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
      box-shadow: 0 12px 40px rgba(15, 23, 42, .22);
      overflow: hidden;
    }

    /* ── Cabecera ── */
    .chat__cabecera { display: flex; align-items: center; gap: .5rem;
                      padding: .55rem .5rem .55rem .75rem;
                      border-bottom: 1px solid var(--border);
                      background: var(--bg-alt); }
    .chat__punto { flex: 0 0 auto; width: .5rem; height: .5rem; border-radius: 50%;
                   background: var(--success); box-shadow: 0 0 0 3px rgba(22,163,74,.18); }
    .chat__icono-titulo { font-size: 18px; color: var(--pri); }
    .chat__alcance { flex: 1 1 auto; min-width: 0; }
    .chat__cabecera h2 { margin: 0; font-size: .62rem; font-weight: 700; color: var(--muted);
                         text-transform: uppercase; letter-spacing: .08em; }
    .chat__vuelo { margin: 0; font-size: .85rem; font-weight: 600; color: var(--ink);
                   overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .chat__fecha { font-weight: 400; color: var(--muted); }

    .chat__icono { flex: 0 0 auto; background: transparent; border: 0; cursor: pointer;
                   color: var(--muted); padding: .3rem; line-height: 0; font-size: 18px;
                   border-radius: 6px; }
    .chat__icono:hover { color: var(--ink); background: var(--border); }

    /* ── Cuerpo ── */
    .chat__cuerpo { flex: 1 1 auto; overflow-y: auto; padding: .75rem;
                    display: flex; flex-direction: column; gap: .55rem; }

    .chat__instruccion { margin: .25rem 0 .1rem; font-size: .82rem; color: var(--ink-secondary); }

    .eleccion { list-style: none; margin: 0; padding: 0;
                display: flex; flex-direction: column; gap: .3rem; }
    .eleccion button { width: 100%; display: flex; align-items: center; gap: .55rem;
                       padding: .55rem .6rem; font: inherit; font-size: 18px; text-align: left;
                       cursor: pointer; color: var(--muted);
                       border: 1px solid var(--border); border-radius: 8px;
                       background: var(--card); }
    .eleccion button:hover { background: var(--pri-bg); border-color: rgba(0,87,168,.35); }
    .eleccion span { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; }
    .eleccion strong { font-size: .85rem; color: var(--ink); }
    .eleccion em { font-style: normal; font-size: .72rem; color: var(--muted); }

    .aviso { display: flex; gap: .6rem; align-items: flex-start; margin: auto 0;
             padding: .8rem; border-radius: 8px; background: #FFFBEB;
             border: 1px solid #FDE68A; font-size: .82rem; }
    .aviso app-icono { flex: 0 0 auto; font-size: 20px; color: var(--warning); }
    .aviso p { margin: 0; }

    /* ── Bienvenida ── */
    .bienvenida { margin: auto 0; text-align: center; }
    .bienvenida__titulo { margin: 0; font-size: .88rem; font-weight: 600; color: var(--ink); }
    .bienvenida__nota { margin: .3rem 0 0; font-size: .75rem; color: var(--muted); }
    .sugerencias { display: flex; flex-wrap: wrap; gap: .35rem; justify-content: center;
                   margin-top: .9rem; }
    .sugerencias button { padding: .35rem .6rem; font: inherit; font-size: .75rem;
                          cursor: pointer; color: var(--pri); border-radius: 999px;
                          border: 1px solid rgba(0,87,168,.3);
                          background: var(--pri-bg); }
    .sugerencias button:hover { background: rgba(0,87,168,.14); }

    /* ── Turnos ── */
    .turno { display: flex; }
    .turno--usuario { justify-content: flex-end; }

    .burbuja { max-width: 92%; padding: .5rem .7rem; border-radius: .8rem;
               background: var(--bg-alt); font-size: .83rem; line-height: 1.45;
               border-bottom-left-radius: .25rem; }
    .turno--usuario .burbuja { background: var(--pri); color: #fff;
                               border-bottom-left-radius: .8rem;
                               border-bottom-right-radius: .25rem; }
    .turno--usuario .burbuja__texto { color: #fff; }
    .burbuja--error { background: var(--danger-bg); }

    .burbuja__texto { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
    .burbuja__error { margin: 0; display: flex; gap: .35rem; align-items: flex-start;
                      color: #b91c1c; }
    .burbuja__error app-icono { flex: 0 0 auto; font-size: 16px; }

    /* Tres puntos animados: sin esto, los segundos que tarda el modelo se leen
       como que la aplicación se colgó. */
    .escribiendo { display: inline-flex; gap: .22rem; padding: .15rem 0; }
    .escribiendo i { width: .35rem; height: .35rem; border-radius: 50%;
                     background: currentColor; opacity: .35;
                     animation: latido 1.2s infinite ease-in-out; }
    .escribiendo i:nth-child(2) { animation-delay: .15s; }
    .escribiendo i:nth-child(3) { animation-delay: .3s; }
    @keyframes latido { 0%, 60%, 100% { opacity: .25; transform: translateY(0); }
                        30% { opacity: .9; transform: translateY(-.15rem); } }
    @media (prefers-reduced-motion: reduce) { .escribiendo i { animation: none; } }

    /* ── Pie de la respuesta ── */
    .pie { display: flex; flex-wrap: wrap; gap: .3rem; margin-top: .5rem; }
    .marca { display: inline-flex; align-items: center; gap: .22rem;
             font-size: .65rem; padding: .12rem .45rem; border-radius: 999px;
             background: var(--border); color: var(--ink-secondary); }
    .marca app-icono { font-size: .8rem; }
    .marca--ilegible { background: rgba(217,119,6,.18); color: #b45309; font-weight: 600; }
    .marca--respaldo { background: rgba(22,163,74,.15); color: #15803d; }
    .marca--volar { cursor: pointer; border: 0; font: inherit; font-size: .65rem;
                    color: var(--pri); background: rgba(0,87,168,.12); }
    .marca--volar:hover { background: rgba(0,87,168,.22); }

    /* ── Fuentes citadas ── */
    .fuentes { margin-top: .4rem; font-size: .72rem; }
    .fuentes summary { cursor: pointer; color: var(--pri); }
    .fuentes ol { margin: .35rem 0 0; padding: 0; list-style: none;
                  display: flex; flex-direction: column; gap: .35rem; }
    .fuentes li { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: .4rem;
                  align-items: start; }
    .fuentes__ref { font-weight: 700; color: var(--pri); }
    .fuentes__texto { display: flex; flex-direction: column; min-width: 0; }
    .fuentes__extracto { color: var(--muted); display: -webkit-box; -webkit-line-clamp: 3;
                         -webkit-box-orient: vertical; overflow: hidden; white-space: pre-line; }
    .fuentes__pagina { display: inline-flex; align-items: center; gap: .15rem; white-space: nowrap;
                       color: var(--pri); text-decoration: none; }
    .fuentes__pagina app-icono { font-size: .75rem; }

    /* ── Entrada ── */
    .chat__entrada { display: flex; gap: .4rem; padding: .55rem;
                     border-top: 1px solid var(--border); }
    .chat__entrada input { flex: 1 1 auto; min-width: 0; padding: .5rem .7rem; font: inherit;
                           font-size: .83rem; border-radius: 999px; color: var(--ink);
                           border: 1px solid var(--border); background: var(--card); }
    .chat__entrada input:focus { outline: none; border-color: var(--pri);
                                 box-shadow: 0 0 0 3px var(--pri-bg); }
    .chat__entrada button { flex: 0 0 auto; width: 2.2rem; height: 2.2rem; cursor: pointer;
                            display: inline-flex; align-items: center; justify-content: center;
                            font-size: 17px; border: 0; border-radius: 50%;
                            background: var(--pri); color: #fff; }
    .chat__entrada button:hover:not(:disabled) { background: var(--pri-dark); }
    .chat__entrada button:disabled { opacity: .4; cursor: not-allowed; }
  `,
})
export class PanelChatComponent {
  private readonly api = inject(ChatApi);
  private readonly destroyRef = inject(DestroyRef);

  readonly proyectoId = input.required<number>();
  /** Todos los vuelos del proyecto, para poder elegir sin salir del chat. */
  readonly vuelos = input.required<readonly Vuelo[]>();
  /** `null` mientras no se ha elegido ninguno. */
  readonly vuelo = input<Vuelo | null>(null);

  readonly cerrar = output<void>();
  readonly minimizar = output<void>();
  readonly elegirVuelo = output<Vuelo | null>();
  /** §11.5: la respuesta menciona una imagen y el mapa vuela hasta ella. */
  readonly volarA = output<PuntoDeRespuesta>();

  protected readonly turnos = signal<readonly Turno[]>([]);
  protected readonly ocupado = signal(false);
  protected borrador = '';

  protected readonly fecha = formatearFecha;
  protected readonly puntoDeRespuesta = puntoDe;

  /** Solo un PDF confirmado, extraído e indexado admite preguntas. */
  protected readonly consultables = computed(() => this.vuelos().filter((v) => chatListo(v)));

  protected readonly sugerencias = [
    '¿cuántas imágenes fallaron?',
    '¿cuántos árboles de aguaje se estimaron?',
    '¿qué imágenes tienen más árboles?',
    '¿cuál fue la cobertura media?',
  ];

  /** Página del PDF confirmado, renderizada por el servidor. */
  protected urlPagina(fuente: FuenteChat): string {
    const vuelo = this.vuelo();
    return vuelo && fuente.pagina
      ? `${environment.apiUrl}/proyectos/${this.proyectoId()}/vuelos/${vuelo.flightId}/reporte/paginas/${fuente.pagina}`
      : '';
  }

  private readonly hilo = viewChild<ElementRef<HTMLDivElement>>('hilo');

  private sesionId: number | null = null;
  private siguienteId = 1;
  private aborto: AbortController | null = null;

  constructor() {
    // Cambiar de vuelo REINICIA la conversación. Arrastrarla haría que una
    // pregunta de seguimiento se interpretara contra el historial del vuelo
    // anterior; el servidor tampoco lo permitiría, pero es mejor que se vea.
    effect(() => {
      this.vuelo();
      untracked(() => this.reiniciar());
    });

    this.destroyRef.onDestroy(() => this.cancelar());
  }

  private reiniciar(): void {
    this.cancelar();
    this.sesionId = null;
    this.turnos.set([]);
  }

  private cancelar(): void {
    this.aborto?.abort();
    this.aborto = null;
    this.ocupado.set(false);
  }

  protected preguntarRapido(pregunta: string): void {
    void this.preguntar(pregunta);
  }

  protected enviar(evento: Event): void {
    evento.preventDefault();
    const pregunta = this.borrador.trim();
    if (pregunta && !this.ocupado()) {
      void this.preguntar(pregunta);
    }
  }

  private async preguntar(pregunta: string): Promise<void> {
    const vuelo = this.vuelo();
    if (!vuelo) {
      return;
    }
    this.borrador = '';
    this.ocupado.set(true);

    const idUsuario = this.siguienteId++;
    const idAsistente = this.siguienteId++;

    this.turnos.update((t) => [
      ...t,
      { id: idUsuario, rol: 'usuario', texto: pregunta },
      { id: idAsistente, rol: 'asistente', texto: '', enCurso: true },
    ]);
    this.alFinal();

    this.aborto = new AbortController();

    try {
      for await (const evento of this.api.conversar(
        this.proyectoId(), vuelo.flightId, pregunta, this.sesionId, this.aborto.signal,
      )) {
        this.aplicar(idAsistente, evento.nombre, evento.datos);
      }
    } catch (error) {
      // AbortError es esperado: el usuario cambió de vuelo o cerró el panel.
      if ((error as Error)?.name !== 'AbortError') {
        this.actualizar(idAsistente, (t) => ({
          ...t,
          enCurso: false,
          error: (error as Error)?.message ?? 'No se pudo completar la respuesta.',
        }));
      }
    } finally {
      this.actualizar(idAsistente, (t) => ({ ...t, enCurso: false }));
      this.ocupado.set(false);
      this.aborto = null;
    }
  }

  private aplicar(id: number, nombre: string, datos: any): void {
    switch (nombre) {
      case 'session':
        this.sesionId = datos.sessionId;
        break;

      case 'token':
        // `replace` significa que la respuesta del modelo se descartó y llega la
        // verificada: lo mostrado hasta ahora se sustituye, no se acumula.
        this.actualizar(id, (t) => ({
          ...t,
          texto: datos.replace ? datos.text : t.texto + datos.text,
        }));
        this.alFinal();
        break;

      case 'result': {
        const resultado = datos as EventoResultado;
        // El texto autoritativo es el de `result`, no la suma de los tokens.
        this.actualizar(id, (t) => ({ ...t, texto: resultado.answer, resultado }));
        this.alFinal();
        break;
      }

      case 'error':
        this.actualizar(id, (t) => ({
          ...t,
          enCurso: false,
          error: datos?.message ?? 'No se pudo completar la respuesta.',
        }));
        break;
    }
  }

  private actualizar(id: number, cambio: (t: Turno) => Turno): void {
    this.turnos.update((turnos) => turnos.map((t) => (t.id === id ? cambio(t) : t)));
  }

  private alFinal(): void {
    // Fuera del ciclo de render: el nodo aún no ha crecido cuando la señal
    // cambia, así que medir aquí daría la altura anterior.
    queueMicrotask(() => {
      const el = this.hilo()?.nativeElement;
      if (el) {
        el.scrollTop = el.scrollHeight;
      }
    });
  }

  protected etiquetaFuente(tipo: EventoResultado['sourceType']): string {
    switch (tipo) {
      case 'SEMANTICO': return 'según el PDF';
      case 'SQL_FACT': return 'dato del reporte';
      case 'SQL_AGGREGATE': return 'calculado sobre las imágenes';
      case 'SQL_COMPARE': return 'comparación entre vuelos';
      default: return 'sin datos';
    }
  }
}
