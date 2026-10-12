import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { IconoComponent } from '../../../compartido/ui/icono.component';
import { CargandoComponent } from '../../../compartido/ui/cargando.component';
import { DialogoConfirmacionComponent } from '../../../compartido/ui/dialogo-confirmacion.component';
import { formatearFecha } from '../../reportes/domain/vuelo.model';
import { ProyectoActivoStore } from '../application/proyecto-activo.store';
import { CrearProyecto, Proyecto } from '../domain/proyecto.model';

type Filtro = 'todos' | 'chat' | 'capas' | 'vacios';
type Orden = 'recientes' | 'nombre' | 'contenido';

const FILTROS: readonly { readonly id: Filtro; readonly etiqueta: string }[] = [
  { id: 'todos', etiqueta: 'Todos' },
  { id: 'chat', etiqueta: 'Con chat' },
  { id: 'capas', etiqueta: 'Con capas' },
  { id: 'vacios', etiqueta: 'Vacíos' },
];

const CUMPLE: Record<Filtro, (p: Proyecto) => boolean> = {
  todos: () => true,
  chat: (p) => p.conReporte > 0,
  capas: (p) => p.ortofotos > 0,
  vacios: (p) => p.vuelos === 0 && p.ortofotos === 0,
};

/** Sin tildes ni mayúsculas: «Parinarí» se encuentra escribiendo «parinari». */
function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** Iniciales para el avatar: «Aguajales de Parinari» → «AP». */
export function iniciales(nombre: string): string {
  const palabras = nombre.split(/\s+/).filter((p) => p.length > 2 || /\d/.test(p));
  const fuente = palabras.length ? palabras : nombre.split(/\s+/);
  return fuente.slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('') || '·';
}

/** Color estable por proyecto: el mismo proyecto se reconoce siempre por su color. */
export function tono(id: number): string {
  return `avatar--${Math.abs(id) % 6}`;
}

/**
 * Explorador de proyectos: buscar, filtrar, ordenar, crear, abrir y eliminar.
 *
 * <p><strong>Lista organizada.</strong> Cada proyecto es una tarjeta que dice
 * de un vistazo qué contiene —vuelos, capas— y si ya se puede conversar sobre
 * su reporte. Con muchos proyectos, la búsqueda (sin tildes), los filtros por
 * estado y el orden permiten llegar al que se busca sin recorrer la lista.
 *
 * <p><strong>Un proyecto a la vez, y se ve.</strong> Con uno abierto, la lista
 * se sustituye por su cabecera; volver es un gesto explícito. Así nunca hay duda
 * de a qué campaña pertenece lo que se está mirando en el mapa.
 */
@Component({
  selector: 'app-panel-proyectos',
  standalone: true,
  imports: [FormsModule, IconoComponent, CargandoComponent, DialogoConfirmacionComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (activo(); as p) {
      <!-- ══ Proyecto abierto ══ -->
      <section class="activo" aria-labelledby="proyecto-activo-nombre">
        <nav class="activo__barra" aria-label="Navegación de proyectos">
          <button type="button" class="volver" (click)="cerrar.emit()">
            <app-icono nombre="arrow_back" />
            Proyectos
          </button>
          <button type="button" class="btn-icono btn-icono--peligro"
                  [title]="'Eliminar el proyecto ' + p.nombre" (click)="porBorrar.set(p)">
            <app-icono nombre="delete" [etiqueta]="'Eliminar el proyecto ' + p.nombre" />
          </button>
        </nav>

        <div class="activo__identidad">
          <span [class]="'avatar avatar--grande ' + color(p.id)"
                aria-hidden="true">{{ inicialesDe(p.nombre) }}</span>
          <div class="activo__titulos">
            <h2 id="proyecto-activo-nombre" class="activo__nombre">{{ p.nombre }}</h2>
            @if (p.creadoEn) {
              <p class="activo__fecha">
                <app-icono nombre="schedule" /> Creado el {{ fecha(p.creadoEn) }}
              </p>
            }
          </div>
        </div>
        @if (p.descripcion) {
          <p class="activo__descripcion">{{ p.descripcion }}</p>
        }
      </section>

    } @else {
      <!-- ══ Explorador ══ -->
      <section class="explorador" aria-labelledby="proyectos-titulo">
        <header class="explorador__cabecera">
          <div>
            <h2 id="proyectos-titulo" class="explorador__titulo">Proyectos</h2>
            <p class="explorador__subtitulo">
              @if (cargando()) { Cargando… }
              @else { {{ proyectos().length }} {{ proyectos().length === 1 ? 'proyecto' : 'proyectos' }} }
            </p>
          </div>
          @if (!creando()) {
            <button type="button" class="btn btn--primario btn--compacto" (click)="abrirCreacion()">
              <app-icono nombre="add" /> Nuevo
            </button>
          }
        </header>

        @if (creando()) {
          <form class="formulario" (submit)="crear($event)" aria-label="Nuevo proyecto">
            <p class="formulario__titulo">
              <app-icono nombre="create_new_folder" /> Nuevo proyecto
            </p>
            <label class="campo">
              <span class="campo__etiqueta">
                Nombre <span class="campo__cuenta">{{ nombre.length }}/120</span>
              </span>
              <input #campoNombre type="text" name="nombre" [(ngModel)]="nombre" maxlength="120"
                     placeholder="Aguajales de Parinari 2025" autocomplete="off" required />
            </label>
            <label class="campo">
              <span class="campo__etiqueta">Descripción <em>(opcional)</em></span>
              <textarea name="descripcion" [(ngModel)]="descripcion" rows="2" maxlength="2000"
                        placeholder="Campaña de diciembre sobre la zona 1…"></textarea>
            </label>
            <div class="formulario__acciones">
              <button type="button" class="btn btn--suave btn--compacto" (click)="cancelarCreacion()">
                Cancelar
              </button>
              <button type="submit" class="btn btn--primario btn--compacto"
                      [disabled]="!nombre.trim() || guardando()">
                {{ guardando() ? 'Creando…' : 'Crear proyecto' }}
              </button>
            </div>
          </form>
        }

        @if (cargando()) {
          <app-cargando mensaje="Cargando proyectos…" />
        } @else if (proyectos().length === 0) {
          @if (!creando()) {
            <div class="vacio">
              <span class="vacio__icono"><app-icono nombre="create_new_folder" /></span>
              <p class="vacio__titulo">Aún no hay proyectos</p>
              <p class="vacio__texto">
                Un proyecto agrupa las capas (KMZ o GeoTIFF) y los reportes PDF de una zona.
              </p>
              <button type="button" class="btn btn--primario btn--compacto" (click)="abrirCreacion()">
                <app-icono nombre="add" /> Crear el primer proyecto
              </button>
            </div>
          }
        } @else {
          <!-- ── Buscar, filtrar, ordenar ── -->
          <div class="herramientas">
            <label class="buscador">
              <app-icono class="buscador__icono" nombre="search" />
              <span class="visualmente-oculto">Buscar proyectos</span>
              <input type="search" placeholder="Buscar proyecto…"
                     [ngModel]="busqueda()" (ngModelChange)="busqueda.set($event)"
                     autocomplete="off" />
            </label>
            <label class="orden" title="Ordenar">
              <app-icono nombre="swap_vert" />
              <span class="visualmente-oculto">Ordenar por</span>
              <select [ngModel]="orden()" (ngModelChange)="orden.set($event)">
                <option value="recientes">Recientes</option>
                <option value="nombre">Nombre</option>
                <option value="contenido">Contenido</option>
              </select>
            </label>
          </div>

          <div class="filtros" role="radiogroup" aria-label="Filtrar proyectos">
            @for (f of filtros; track f.id) {
              <button type="button" role="radio" class="filtro"
                      [class.filtro--activo]="filtro() === f.id"
                      [attr.aria-checked]="filtro() === f.id"
                      (click)="filtro.set(f.id)">
                {{ f.etiqueta }}
                <span class="filtro__cuenta">{{ cuentas()[f.id] }}</span>
              </button>
            }
          </div>

          @if (visibles().length === 0) {
            <div class="vacio vacio--compacto">
              <p class="vacio__texto">Ningún proyecto coincide con la búsqueda.</p>
              <button type="button" class="btn btn--suave btn--compacto" (click)="limpiarFiltros()">
                Quitar filtros
              </button>
            </div>
          } @else {
            <ul class="tarjetas" aria-label="Lista de proyectos">
              @for (p of visibles(); track p.id) {
                <li class="tarjeta">
                  <button type="button" class="tarjeta__abrir" (click)="abrir.emit(p)"
                          [attr.aria-label]="'Abrir el proyecto ' + p.nombre">
                    <span [class]="'avatar ' + color(p.id)" aria-hidden="true">{{ inicialesDe(p.nombre) }}</span>
                    <span class="tarjeta__cuerpo">
                      <span class="tarjeta__nombre">{{ p.nombre }}</span>
                      @if (p.descripcion) {
                        <span class="tarjeta__descripcion">{{ p.descripcion }}</span>
                      }
                      <span class="tarjeta__meta">
                        <span [class]="'pildora pildora--' + estado(p).clase">{{ estado(p).etiqueta }}</span>
                        <span class="dato" title="Vuelos">
                          <app-icono nombre="flight" /> {{ p.vuelos }}
                        </span>
                        <span class="dato" title="Capas publicadas">
                          <app-icono nombre="layers" /> {{ p.ortofotos }}
                        </span>
                        @if (p.creadoEn) {
                          <span class="dato dato--fecha">{{ fecha(p.creadoEn) }}</span>
                        }
                      </span>
                    </span>
                  </button>
                  <button type="button" class="btn-icono btn-icono--peligro tarjeta__borrar"
                          [title]="'Eliminar el proyecto ' + p.nombre" (click)="porBorrar.set(p)">
                    <app-icono nombre="delete" [etiqueta]="'Eliminar el proyecto ' + p.nombre" />
                  </button>
                </li>
              }
            </ul>
          }
        }
      </section>
    }

    <!--
      La confirmación enumera lo que desaparece y lo que no. Un «¿está seguro?»
      a secas no informa de nada: quien lo lee ya sabía que iba a borrar algo.
    -->
    <app-dialogo-confirmacion
      [abierto]="!!porBorrar()"
      titulo="Eliminar proyecto"
      [mensaje]="mensajeDeBorrado()"
      textoConfirmar="Eliminar"
      [peligroso]="true"
      [ocupado]="borrando()"
      (confirmar)="confirmarBorrado()"
      (cancelar)="porBorrar.set(null)"
    >
      @if (porBorrar(); as p) {
        <ul class="consecuencias">
          <li>
            <app-icono nombre="close" />
            <span>Sus <strong>{{ p.vuelos }} vuelo(s)</strong> y
                  <strong>{{ p.conReporte }} reporte(s)</strong> con sus datos extraídos</span>
          </li>
          <li>
            <app-icono nombre="close" />
            <span>Los <strong>archivos PDF</strong> de sus reportes, incluidos los sustituidos</span>
          </li>
          <li>
            <app-icono nombre="close" />
            <span>El <strong>índice del chat</strong> (fragmentos y vectores) y sus conversaciones</span>
          </li>
          <li>
            <app-icono nombre="close" />
            <span>Sus <strong>{{ p.ortofotos }} capa(s)</strong>, que se retiran de GeoServer con sus archivos</span>
          </li>
        </ul>
      }
    </app-dialogo-confirmacion>
  `,
  styles: `
    :host { display: block; }

    /* ── Proyecto abierto ── */
    .activo { padding: 14px 18px 12px; }
    .activo__barra { display: flex; align-items: center; justify-content: space-between;
                     margin: -4px -6px 10px -8px; }
    .volver { display: inline-flex; align-items: center; gap: 6px; padding: 6px 8px;
              font: inherit; font-size: 12.5px; font-weight: 600; color: var(--pri);
              background: transparent; border: 0; border-radius: 6px; cursor: pointer; }
    .volver:hover { background: var(--pri-bg); }
    .volver app-icono { font-size: 16px; }
    .activo__identidad { display: flex; align-items: center; gap: 12px; }
    .activo__titulos { min-width: 0; }
    .activo__nombre { margin: 0; font-size: 17px; line-height: 1.3; overflow-wrap: anywhere; }
    .activo__fecha { display: flex; align-items: center; gap: 4px; margin: 2px 0 0;
                     font-size: 11.5px; color: var(--muted); }
    .activo__fecha app-icono { font-size: 13px; }
    .activo__descripcion { margin: 10px 0 0; font-size: 12.5px; line-height: 1.5;
                           color: var(--ink-secondary); display: -webkit-box;
                           -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }

    /* ── Explorador ── */
    .explorador { padding: 16px 18px; }
    .explorador__cabecera { display: flex; align-items: center; justify-content: space-between;
                            gap: 12px; margin-bottom: 12px; }
    .explorador__titulo { margin: 0; font-size: 16px; }
    .explorador__subtitulo { margin: 0; font-size: 12px; color: var(--muted); }

    .herramientas { display: flex; gap: 8px; margin-bottom: 10px; }
    .buscador { position: relative; flex: 1 1 auto; min-width: 0; }
    .buscador__icono { position: absolute; left: 9px; top: 50%; transform: translateY(-50%);
                       font-size: 17px; color: var(--subtle); pointer-events: none; }
    .buscador input { width: 100%; height: 36px; padding: 0 10px 0 32px; font: inherit;
                      font-size: 13px; color: var(--ink); background: var(--bg-alt);
                      border: 1px solid transparent; border-radius: var(--radius-sm); }
    .buscador input:focus { outline: none; background: var(--card); border-color: var(--pri);
                            box-shadow: 0 0 0 3px var(--pri-bg); }
    .orden { position: relative; display: inline-flex; align-items: center; flex: 0 0 auto;
             height: 36px; padding: 0 0 0 8px; background: var(--bg-alt);
             border-radius: var(--radius-sm); color: var(--muted); font-size: 16px; }
    .orden select { height: 100%; padding: 0 8px 0 4px; font: inherit; font-size: 12.5px;
                    color: var(--ink-secondary); background: transparent; border: 0; cursor: pointer; }
    .orden:focus-within { outline: 2px solid var(--pri); outline-offset: 1px; }
    .orden select:focus { outline: none; }

    /* Una sola fila desplazable: con cuatro filtros y sus cuentas, envolver
       dejaba uno huérfano en una segunda línea. */
    .filtros { display: flex; gap: 6px; margin: 0 -18px 12px; padding: 0 18px 2px;
               overflow-x: auto; scrollbar-width: none; }
    .filtros::-webkit-scrollbar { display: none; }
    .filtro { display: inline-flex; flex: 0 0 auto; align-items: center; gap: 5px; height: 30px; padding: 0 9px;
              font: inherit; font-size: 12px; font-weight: 600; color: var(--ink-secondary);
              background: var(--card); border: 1px solid var(--border);
              border-radius: var(--radius-full); cursor: pointer;
              transition: background var(--transition), border-color var(--transition), color var(--transition); }
    .filtro:hover { border-color: var(--pri); color: var(--pri); }
    .filtro--activo, .filtro--activo:hover { color: #fff; background: var(--pri); border-color: var(--pri); }
    .filtro__cuenta { min-width: 18px; padding: 0 5px; font-size: 11px; line-height: 16px;
                      text-align: center; border-radius: var(--radius-full);
                      background: var(--bg-alt); color: var(--muted); }
    .filtro--activo .filtro__cuenta { background: rgba(255, 255, 255, .22); color: #fff; }

    /* ── Tarjetas ── */
    .tarjetas { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
    .tarjeta { position: relative; }
    .tarjeta__abrir { display: grid; grid-template-columns: auto minmax(0, 1fr);
                      align-items: start; gap: 12px; width: 100%; padding: 12px 44px 12px 12px;
                      font: inherit; text-align: left; color: var(--ink); cursor: pointer;
                      background: var(--card); border: 1px solid var(--border);
                      border-radius: var(--radius-md);
                      transition: border-color var(--transition), box-shadow var(--transition),
                                  transform var(--transition); }
    .tarjeta__abrir:hover { border-color: rgba(0, 87, 168, .45); box-shadow: var(--shadow-md); }
    .tarjeta__abrir:active { transform: translateY(1px); }
    .tarjeta__cuerpo { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
    .tarjeta__nombre { font-size: 13.5px; font-weight: 600; line-height: 1.3;
                       overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .tarjeta__descripcion { font-size: 12px; line-height: 1.4; color: var(--muted);
                            overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .tarjeta__meta { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; margin-top: 3px; }
    .tarjeta__borrar { position: absolute; top: 8px; right: 8px; opacity: 0;
                       transition: opacity var(--transition); }
    .tarjeta:hover .tarjeta__borrar, .tarjeta:focus-within .tarjeta__borrar { opacity: 1; }
    @media (hover: none) { .tarjeta__borrar { opacity: 1; } }


    /* ── Estados vacíos ── */
    .vacio { display: flex; flex-direction: column; align-items: center; gap: 8px;
             padding: 28px 16px; text-align: center; background: var(--bg-alt);
             border: 1px dashed var(--border); border-radius: var(--radius-md); }
    .vacio--compacto { padding: 18px 12px; }
    .vacio__icono { display: inline-flex; padding: 12px; font-size: 26px; color: var(--pri);
                    background: var(--pri-bg); border-radius: 50%; }
    .vacio__titulo { margin: 0; font-size: 14px; font-weight: 600; color: var(--ink); }
    .vacio__texto { margin: 0 0 4px; font-size: 12.5px; color: var(--muted); max-width: 28ch; }

    /* ── Formulario de alta ── */
    .formulario { display: flex; flex-direction: column; gap: 10px; margin-bottom: 14px;
                  padding: 14px; background: var(--card); border: 1px solid var(--pri);
                  border-radius: var(--radius-md); box-shadow: 0 0 0 3px var(--pri-bg); }
    .formulario__titulo { display: flex; align-items: center; gap: 6px; margin: 0;
                          font-size: 13px; font-weight: 600; color: var(--ink); }
    .formulario__titulo app-icono { font-size: 17px; color: var(--pri); }
    .campo { display: flex; flex-direction: column; gap: 4px; }
    .campo__etiqueta { display: flex; justify-content: space-between; font-size: 12px;
                       font-weight: 600; color: var(--ink-secondary); }
    .campo__etiqueta em { font-style: normal; font-weight: 400; color: var(--muted); }
    .campo__cuenta { font-weight: 400; color: var(--subtle); font-variant-numeric: tabular-nums; }
    .campo input, .campo textarea { padding: 8px 10px; font: inherit; font-size: 13px; color: var(--ink);
                                    background: var(--card); border: 1px solid var(--border);
                                    border-radius: 6px; resize: vertical; }
    .campo input:focus, .campo textarea:focus { outline: none; border-color: var(--pri);
                                                box-shadow: 0 0 0 3px var(--pri-bg); }
    .formulario__acciones { display: flex; justify-content: flex-end; gap: 8px; }

    /* ── Diálogo de borrado ── */
    .consecuencias { list-style: none; display: flex; flex-direction: column; gap: 6px;
                     margin: 12px 0 0; padding: 0; }
    .consecuencias li { display: flex; align-items: flex-start; gap: 8px; font-size: 13px; line-height: 1.45; }
    .consecuencias li app-icono { flex-shrink: 0; margin-top: 2px; font-size: 16px; color: var(--danger); }

    @media (prefers-reduced-motion: reduce) {
      .tarjeta__abrir, .filtro, .tarjeta__borrar { transition: none; }
      .tarjeta__abrir:active { transform: none; }
    }
  `,
})
export class PanelProyectosComponent {
  private readonly store = inject(ProyectoActivoStore);

  readonly proyectos = input.required<readonly Proyecto[]>();
  readonly cargando = input(false);
  readonly guardando = input(false);
  readonly borrando = input(false);

  readonly abrir = output<Proyecto>();
  readonly cerrar = output<void>();
  readonly crearProyecto = output<CrearProyecto>();
  readonly eliminarProyecto = output<Proyecto>();

  protected readonly activo = this.store.proyecto;
  protected readonly filtros = FILTROS;
  protected readonly inicialesDe = iniciales;
  protected readonly color = tono;

  protected readonly busqueda = signal('');
  protected readonly filtro = signal<Filtro>('todos');
  protected readonly orden = signal<Orden>('recientes');

  /** Proyecto pendiente de confirmación de borrado. `null` = diálogo cerrado. */
  protected readonly porBorrar = signal<Proyecto | null>(null);

  protected readonly creando = signal(false);
  protected nombre = '';
  protected descripcion = '';

  private readonly campoNombre = viewChild<ElementRef<HTMLInputElement>>('campoNombre');

  protected readonly cuentas = computed(() => {
    const lista = this.proyectos();
    return Object.fromEntries(
      FILTROS.map((f) => [f.id, lista.filter(CUMPLE[f.id]).length]),
    ) as Record<Filtro, number>;
  });

  protected readonly visibles = computed(() => {
    const texto = normalizar(this.busqueda().trim());
    const cumple = CUMPLE[this.filtro()];
    const lista = this.proyectos().filter((p) => cumple(p) && (!texto
      || normalizar(`${p.nombre} ${p.descripcion ?? ''}`).includes(texto)));
    const orden = this.orden();
    return [...lista].sort((a, b) =>
      orden === 'nombre' ? a.nombre.localeCompare(b.nombre, 'es')
        : orden === 'contenido' ? (b.vuelos + b.ortofotos) - (a.vuelos + a.ortofotos)
          : (b.creadoEn ?? '').localeCompare(a.creadoEn ?? ''));
  });

  constructor() {
    // Al abrir el formulario, el foco va al nombre: es lo único obligatorio.
    effect(() => {
      if (this.creando()) {
        queueMicrotask(() => this.campoNombre()?.nativeElement.focus());
      }
    });
  }

  protected estado(p: Proyecto): { clase: string; etiqueta: string } {
    if (p.conReporte > 0) {
      return { clase: 'chat', etiqueta: 'Chat listo' };
    }
    if (p.vuelos === 0 && p.ortofotos === 0) {
      return { clase: 'vacio', etiqueta: 'Vacío' };
    }
    return { clase: 'capas', etiqueta: p.vuelos > 0 ? 'Sin reporte' : 'Solo capas' };
  }

  protected fecha(iso: string): string {
    return formatearFecha(iso.slice(0, 10));
  }

  protected limpiarFiltros(): void {
    this.busqueda.set('');
    this.filtro.set('todos');
  }

  protected abrirCreacion(): void {
    this.creando.set(true);
  }

  protected confirmarBorrado(): void {
    const proyecto = this.porBorrar();
    if (proyecto) {
      this.eliminarProyecto.emit(proyecto);
    }
  }

  /** El mensaje nombra el proyecto: confirmar a ciegas es cómo se borra el que no era. */
  protected mensajeDeBorrado(): string {
    const p = this.porBorrar();
    return p
      ? `Se eliminará «${p.nombre}» y todo su contenido. Esta acción no se puede deshacer.`
      : '';
  }

  protected crear(evento: Event): void {
    evento.preventDefault();
    const nombre = this.nombre.trim();
    if (!nombre) {
      return;
    }
    this.crearProyecto.emit({ nombre, descripcion: this.descripcion.trim() || undefined });
    this.cancelarCreacion();
  }

  protected cancelarCreacion(): void {
    this.nombre = '';
    this.descripcion = '';
    this.creando.set(false);
  }
}
