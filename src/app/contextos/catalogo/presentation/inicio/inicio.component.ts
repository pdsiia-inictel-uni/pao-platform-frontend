import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { CapasApi } from '../../infrastructure/capas.api';
import { CapaResumen } from '../../domain/capa-raster.model';
import { CargandoComponent } from '../../../../compartido/ui/cargando.component';
import { IconoComponent } from '../../../../compartido/ui/icono.component';
import { ProyectosApi } from '../../../proyectos/infrastructure/proyectos.api';
import { Proyecto } from '../../../proyectos/domain/proyecto.model';
import { iniciales, tono } from '../../../proyectos/presentation/panel-proyectos.component';
import { formatearFecha } from '../../../reportes/domain/vuelo.model';

interface Destacado {
  readonly icono: string;
  readonly titulo: string;
  readonly texto: string;
}

interface Paso {
  readonly icono: string;
  readonly titulo: string;
  readonly texto: string;
}

/** Cuántos proyectos se muestran en «Continuar trabajando». */
const RECIENTES = 3;

/**
 * Portada del geoportal.
 *
 * <p>Responde, en este orden, a las tres preguntas de quien llega: qué es esto
 * (el encabezado, con las cifras reales del sistema), por dónde sigo (sus
 * proyectos recientes, a un clic de abrirse en el visor) y cómo se usa (los
 * cuatro pasos del flujo). Las capacidades y el catálogo vienen después, para
 * quien quiere saber más.
 *
 * <p>Los bloques se declaran como datos y la plantilla los recorre: añadir un
 * paso o una capacidad es editar un array, no duplicar marcado.
 */
@Component({
  selector: 'app-inicio',
  standalone: true,
  imports: [RouterLink, IconoComponent, CargandoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './inicio.component.html',
  styleUrl: './inicio.component.scss',
})
export class InicioComponent {

  private readonly capasApi = inject(CapasApi);
  private readonly proyectosApi = inject(ProyectosApi);

  protected readonly capas = signal<readonly CapaResumen[]>([]);
  protected readonly cargando = signal(true);

  protected readonly proyectos = signal<readonly Proyecto[]>([]);
  protected readonly cargandoProyectos = signal(true);
  /** El backend no respondió: las cifras no se inventan, se dice que no hay. */
  protected readonly sinConexion = signal(false);

  protected readonly inicialesDe = iniciales;
  protected readonly color = tono;

  protected readonly cifras = computed(() => {
    const lista = this.proyectos();
    return [
      { icono: 'folder_open', valor: lista.length, etiqueta: lista.length === 1 ? 'Proyecto' : 'Proyectos' },
      { icono: 'flight', valor: suma(lista, (p) => p.vuelos), etiqueta: 'Vuelos' },
      { icono: 'layers', valor: suma(lista, (p) => p.ortofotos), etiqueta: 'Capas publicadas' },
      { icono: 'forum', valor: suma(lista, (p) => p.conReporte), etiqueta: 'Reportes con chat' },
    ];
  });

  protected readonly recientes = computed(() =>
    [...this.proyectos()]
      .sort((a, b) => (b.creadoEn ?? '').localeCompare(a.creadoEn ?? ''))
      .slice(0, RECIENTES),
  );

  protected readonly pasos: readonly Paso[] = [
    {
      icono: 'create_new_folder',
      titulo: 'Cree un proyecto',
      texto: 'Una carpeta de trabajo por zona o campaña. Cada proyecto es independiente.',
    },
    {
      icono: 'layers',
      titulo: 'Suba sus capas',
      texto: 'Ortomosaicos, índices, mapas de calor o escenas satelitales en GeoTIFF o KMZ.',
    },
    {
      icono: 'picture_as_pdf',
      titulo: 'Revise y confirme el PDF',
      texto: 'Vea las páginas y lo que se leyó del reporte de conteo antes de registrarlo.',
    },
    {
      icono: 'forum',
      titulo: 'Explore y pregunte',
      texto: 'Consulte píxeles, mida sobre el terreno y pregunte al reporte en el chat.',
    },
  ];

  protected readonly destacados: readonly Destacado[] = [
    {
      icono: 'layers',
      titulo: 'Cuatro tipos de capa',
      texto:
        'Ortomosaicos de dron, índices de vegetación, mapas de calor e imágenes satelitales, ' +
        'en GeoTIFF o KMZ. Cada uno se valida y se representa según lo que es.',
    },
    {
      icono: 'colorize',
      titulo: 'Consulta de píxel',
      texto:
        'Un clic devuelve los valores del píxel exacto —las bandas de color, o el valor del ' +
        'índice de vegetación— con su coordenada en WGS84 y UTM.',
    },
    {
      icono: 'straighten',
      titulo: 'Medición sobre el terreno',
      texto:
        'Herramientas de distancia y superficie con cálculo geodésico, expresadas en las ' +
        'unidades de trabajo: metros, kilómetros y hectáreas.',
    },
    {
      icono: 'forum',
      titulo: 'Chat sobre el reporte PDF',
      texto:
        'Preguntas en español sobre el PDF de un vuelo, respondidas con búsqueda semántica y ' +
        'citando las páginas de las que salen. Se activa al revisar y confirmar el reporte.',
    },
    {
      icono: 'auto_awesome',
      titulo: 'Resumen del proyecto',
      texto:
        'Aunque no haya reporte, cada proyecto dice dónde se hizo —departamento y provincia—, ' +
        'qué capas tiene y cuánta superficie cubren.',
    },
    {
      icono: 'public',
      titulo: 'Funciona en la red local',
      texto:
        'Modelos de lenguaje locales y servidor de mapas propio: los datos del proyecto no ' +
        'salen de la institución. Solo el mapa base se descarga de internet.',
    },
  ];

  constructor() {
    this.capasApi
      .listar()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (capas) => {
          this.capas.set(capas);
          this.cargando.set(false);
        },
        error: () => this.cargando.set(false),
      });

    this.proyectosApi
      .listar()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (proyectos) => {
          this.proyectos.set(proyectos);
          this.cargandoProyectos.set(false);
        },
        error: () => {
          this.sinConexion.set(true);
          this.cargandoProyectos.set(false);
        },
      });
  }

  protected fecha(iso: string | null): string {
    return iso ? formatearFecha(iso.slice(0, 10)) : '';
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
}

function suma(lista: readonly Proyecto[], de: (p: Proyecto) => number): number {
  return lista.reduce((total, p) => total + de(p), 0);
}
