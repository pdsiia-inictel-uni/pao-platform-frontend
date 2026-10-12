import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { IconoComponent } from '../../../compartido/ui/icono.component';
import { EstadoDelChat, NarrativaProyecto, ResumenProyecto } from '../domain/proyecto.model';

/** Ícono y color de cada estado del chat. */
const ESTADOS: Record<EstadoDelChat, { readonly icono: string; readonly clase: string }> = {
  DISPONIBLE: { icono: 'forum', clase: 'estado-chat--disponible' },
  PROCESANDO: { icono: 'hourglass_empty', clase: 'estado-chat--procesando' },
  SIN_REPORTE: { icono: 'lock', clase: 'estado-chat--bloqueado' },
  ERROR: { icono: 'error_outline', clase: 'estado-chat--error' },
  NO_DISPONIBLE: { icono: 'warning_amber', clase: 'estado-chat--error' },
};

/**
 * Ficha del proyecto abierto: dónde está, qué contiene y si hay chat.
 *
 * <p><strong>Es lo que sustituye al chat cuando no lo hay.</strong> Un proyecto
 * que solo tiene imágenes no tiene nada sobre lo que conversar —el chat responde
 * con cifras extraídas del reporte—, pero sí tiene algo que contar: sus imágenes
 * dicen dónde se voló y cuánto terreno cubren. Eso se muestra directamente, sin
 * un cuadro de preguntas que no podría responder ninguna.
 *
 * <p>El estado del chat se enuncia siempre, incluso cuando está disponible: es
 * la diferencia entre «aquí no hay chat» y «el chat todavía no se ha activado, y
 * esto es lo que falta».
 *
 * <p>La descripción en prosa la redacta el modelo local y llega después, porque
 * tarda segundos. Hasta entonces —o si el modelo no está, o si su texto no supera
 * la verificación— se muestra la del sistema, que siempre es correcta. La marca
 * de autoría no es decoración: dice quién escribió lo que se está leyendo.
 */
@Component({
  selector: 'app-resumen-proyecto',
  standalone: true,
  imports: [IconoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (resumen(); as r) {
      <section class="panel-seccion resumen" aria-labelledby="resumen-titulo">
        <header class="panel-seccion__cabecera">
          <h2 id="resumen-titulo" class="panel-seccion__titulo">Resumen</h2>
          @if (r.extension) {
            <button type="button" class="btn btn--suave btn--compacto panel-seccion__accion"
                    title="Encuadrar el mapa sobre este proyecto" (click)="encuadrar.emit()">
              <app-icono nombre="crop_free" />
              Ver la zona
            </button>
          }
        </header>

        <!-- ── Dónde ── -->
        @if (r.ubicacion?.descripcion) {
          <p class="ubicacion">
            <app-icono nombre="place" />
            <span>
              {{ primeraMayuscula(r.ubicacion!.descripcion) }}
              @if (r.ubicacion!.origen === 'REPORTE') {
                <em class="ubicacion__origen">según los puntos del reporte</em>
              }
            </span>
          </p>
          <p class="fuente" [title]="r.ubicacion!.fuente">{{ r.ubicacion!.fuente }}</p>
        } @else if (r.capas > 0) {
          <p class="panel-texto">
            Sus capas caen fuera de los límites del Perú. Si no es lo que esperaba,
            revise el sistema de coordenadas con el que las exportó.
          </p>
        }

        <!-- ── Qué ── -->
        @if (r.capas > 0) {
          <ul class="tipos">
            @for (t of r.capasPorTipo; track t.tipo) {
              <li class="tipos__uno">{{ t.cantidad }} × {{ t.etiqueta }}</li>
            }
          </ul>

          <dl class="cifras cifras--dos">
            @if (r.superficieHa !== null) {
              <div>
                <dt>Superficie</dt>
                <dd>{{ numero(r.superficieHa) }} <small>ha</small></dd>
              </div>
            }
            @if (r.resolucionCm !== null) {
              <div>
                <dt>Resolución</dt>
                <dd>{{ numero(r.resolucionCm) }} <small>cm/px</small></dd>
              </div>
            }
          </dl>
        }

        <!--
          Clase propia y no la clase «estado» global: aquella es la píldora de
          estado de un vuelo —una línea, sin ajuste de texto— y aquí el mensaje
          es una frase que tiene que poder partirse en varias líneas.
        -->
        <p class="estado-chat" [class]="'estado-chat ' + claseDelChat()" role="status">
          <app-icono [nombre]="iconoDelChat()" />
          <span>{{ r.chat.mensaje }}</span>
        </p>

        <!-- ── En prosa ── -->
        <div class="narrativa">
          <p class="narrativa__texto">{{ narrativa()?.texto ?? r.texto }}</p>
          <p class="narrativa__autoria">
            @if (cargandoNarrativa()) {
              <app-icono nombre="hourglass_empty" />
              Redactando la descripción con el modelo local…
            } @else if (narrativa()?.autor === 'MODELO') {
              <app-icono nombre="auto_awesome" />
              Redactado por el modelo local · cifras y lugares verificados
            } @else {
              <app-icono nombre="info" />
              Redacción del sistema
              @if (narrativa()?.motivo; as motivo) {
                <span class="narrativa__motivo" [title]="motivo">({{ motivo }})</span>
              }
            }
          </p>
        </div>
      </section>
    }
  `,
  styles: `
    .ubicacion {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      margin: 0 0 2px;
      font-size: 13px;
      line-height: 1.45;
      color: var(--ink);
    }

    .ubicacion app-icono {
      flex-shrink: 0;
      margin-top: 2px;
      font-size: 17px;
      color: var(--pri);
    }

    .ubicacion__origen {
      font-style: normal;
      font-size: 11.5px;
      color: var(--muted);
    }

    .fuente {
      overflow: hidden;
      margin: 0 0 10px 25px;
      font-size: 10.5px;
      line-height: 1.4;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: var(--subtle);
    }

    .tipos {
      list-style: none;
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin: 0;
      padding: 0;
    }

    .tipos__uno {
      padding: 2px 8px;
      font-size: 11.5px;
      font-weight: 600;
      color: var(--ink-secondary);
      background: var(--bg-alt);
      border: 1px solid var(--border);
      border-radius: var(--radius-full);
    }

    .cifras dd small {
      font-size: 11px;
      font-weight: 600;
      color: var(--muted);
    }

    /* ── Estado del chat ── */
    .estado-chat {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      margin: 12px 0 0;
      padding: 9px 11px;
      font-size: 12.5px;
      font-weight: 500;
      line-height: 1.45;
      border-radius: var(--radius-sm);
    }

    .estado-chat app-icono { flex-shrink: 0; margin-top: 1px; font-size: 17px; }

    .estado-chat--disponible {
      color: #14532D;
      background: var(--success-bg);
    }

    .estado-chat--procesando,
    .estado-chat--bloqueado {
      color: var(--ink-secondary);
      background: var(--bg-alt);
    }

    .estado-chat--error {
      color: #7F1D1D;
      background: var(--danger-bg);
    }

    /* ── Narrativa ── */
    .narrativa {
      margin-top: 12px;
      padding-top: 12px;
      border-top: 1px dashed var(--border);
    }

    .narrativa__texto {
      margin: 0;
      font-size: 12.5px;
      line-height: 1.55;
      color: var(--ink-secondary);
    }

    .narrativa__autoria {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 5px;
      margin: 6px 0 0;
      font-size: 10.5px;
      color: var(--subtle);
    }

    .narrativa__autoria app-icono { font-size: 13px; }

    .narrativa__motivo {
      overflow: hidden;
      max-width: 100%;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `,
})
export class ResumenProyectoComponent {
  readonly resumen = input<ResumenProyecto | null>(null);
  readonly narrativa = input<NarrativaProyecto | null>(null);
  readonly cargandoNarrativa = input(false);

  /** Encuadrar el mapa sobre la zona del proyecto. */
  readonly encuadrar = output<void>();

  protected readonly claseDelChat = computed(
    () => ESTADOS[this.resumen()?.chat.estado ?? 'SIN_REPORTE'].clase,
  );

  protected readonly iconoDelChat = computed(
    () => ESTADOS[this.resumen()?.chat.estado ?? 'SIN_REPORTE'].icono,
  );

  /** Mismo formato que el resto del sistema: coma decimal. */
  protected numero(valor: number): string {
    return new Intl.NumberFormat('es-PE', { maximumFractionDigits: 2 }).format(valor);
  }

  protected primeraMayuscula(texto: string): string {
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  }
}
