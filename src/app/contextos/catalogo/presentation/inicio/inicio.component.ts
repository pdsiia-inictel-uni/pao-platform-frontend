import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { CapasApi } from '../../infrastructure/capas.api';
import { CapaResumen } from '../../domain/capa-raster.model';
import { CargandoComponent } from '../../../../compartido/ui/cargando.component';
import { IconoComponent } from '../../../../compartido/ui/icono.component';

interface Destacado {
  readonly icono: string;
  readonly titulo: string;
  readonly texto: string;
}

/**
 * Portada del geoportal.
 *
 * <p>Mantiene el patrón data-driven de la landing de la guía —los bloques se
 * declaran como datos y la plantilla los recorre— porque evita repetir marcado
 * y hace que añadir una sección sea editar un array. El contenido, en cambio, es
 * propio: este sistema no publica ni comparte capas, las analiza.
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

  protected readonly capas = signal<readonly CapaResumen[]>([]);
  protected readonly cargando = signal(true);

  protected readonly destacados: readonly Destacado[] = [
    {
      icono: 'colorize',
      titulo: 'Consulta de píxel',
      texto:
        'Un clic sobre la ortofoto devuelve los valores de las bandas roja, verde, azul y alfa ' +
        'del píxel exacto, con el color resultante y la coordenada en WGS84 y UTM.',
    },
    {
      icono: 'layers',
      titulo: 'Ortofotos georreferenciadas',
      texto:
        'Las imágenes se sirven mediante WMS respetando su canal de transparencia, de modo que ' +
        'el área efectivamente cubierta por el vuelo se distingue del terreno sin datos.',
    },
    {
      icono: 'straighten',
      titulo: 'Medición sobre el terreno',
      texto:
        'Herramientas de distancia y superficie con cálculo geodésico, expresadas en las ' +
        'unidades de trabajo: metros, kilómetros y hectáreas.',
    },
    {
      icono: 'public',
      titulo: 'Acceso libre',
      texto:
        'Sin registro ni credenciales. Toda la información publicada está disponible para ' +
        'consulta directa desde el navegador.',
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
  }
}
