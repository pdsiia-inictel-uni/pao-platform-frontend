import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { Project } from '../../../../projects/domain/model/project.entity';
import { ProjectsApi } from '../../../../projects/infrastructure/projects-api';
import { initials, tone } from '../../../../projects/presentation/project-identity';
import { formatDate } from '../../../../shared/infrastructure/i18n/formatting';
import { Icon } from '../../../../shared/presentation/components/icon/icon';
import { LoadingIndicator } from '../../../../shared/presentation/components/loading-indicator/loading-indicator';
import { LayerSummary } from '../../../domain/model/raster-layer.entity';
import { LayersApi } from '../../../infrastructure/layers-api';

/** An illustrated block whose texts are translation keys. */
interface Block {
  readonly icon: string;
  readonly key: string;
}

/** How many projects are shown in «Continue working». */
const RECENT = 3;

/**
 * Home page of the geoportal.
 *
 * <p>It answers, in this order, the three questions of whoever arrives: what is
 * this (the hero, with the real figures of the system), where do I continue (their
 * recent projects, one click away from the viewer) and how is it used (the four
 * steps of the flow). The capabilities and the catalog come afterwards.
 *
 * <p>The blocks are declared as data and the template goes through them: adding a
 * step or a capability is editing an array (and its translations), not
 * duplicating markup.
 */
@Component({
  selector: 'app-home',
  imports: [RouterLink, Icon, LoadingIndicator, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class Home {

  private readonly layersApi = inject(LayersApi);
  private readonly projectsApi = inject(ProjectsApi);
  private readonly translate = inject(TranslateService);

  protected readonly layers = signal<readonly LayerSummary[]>([]);
  protected readonly loading = signal(true);

  protected readonly projects = signal<readonly Project[]>([]);
  protected readonly loadingProjects = signal(true);
  /** The backend did not answer: the figures are not invented, it is said there are none. */
  protected readonly offline = signal(false);

  protected readonly initialsOf = initials;
  protected readonly color = tone;

  protected readonly figures = computed(() => {
    const list = this.projects();
    return [
      { icon: 'folder_open', value: list.length,
        key: list.length === 1 ? 'home.figures.project' : 'home.figures.projects' },
      { icon: 'flight', value: sum(list, (p) => p.flights), key: 'home.figures.flights' },
      { icon: 'layers', value: sum(list, (p) => p.layers), key: 'home.figures.layers' },
      { icon: 'forum', value: sum(list, (p) => p.withReport), key: 'home.figures.reports' },
    ];
  });

  protected readonly recent = computed(() =>
    [...this.projects()]
      .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
      .slice(0, RECENT),
  );

  protected readonly steps: readonly Block[] = [
    { icon: 'create_new_folder', key: 'home.steps.create' },
    { icon: 'layers', key: 'home.steps.upload' },
    { icon: 'picture_as_pdf', key: 'home.steps.review' },
    { icon: 'forum', key: 'home.steps.explore' },
  ];

  protected readonly highlights: readonly Block[] = [
    { icon: 'layers', key: 'home.highlights.layer-types' },
    { icon: 'colorize', key: 'home.highlights.pixel' },
    { icon: 'straighten', key: 'home.highlights.measure' },
    { icon: 'forum', key: 'home.highlights.chat' },
    { icon: 'auto_awesome', key: 'home.highlights.summary' },
    { icon: 'public', key: 'home.highlights.local' },
  ];

  constructor() {
    this.layersApi
      .getAll()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (layers) => {
          this.layers.set(layers);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });

    this.projectsApi
      .getAll()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (projects) => {
          this.projects.set(projects);
          this.loadingProjects.set(false);
        },
        error: () => {
          this.offline.set(true);
          this.loadingProjects.set(false);
        },
      });
  }

  protected date(iso: string | null): string {
    return iso ? formatDate(iso.slice(0, 10), this.translate.getCurrentLang()) : '';
  }

  protected status(p: Project): { css: string; key: string } {
    if (p.withReport > 0) {
      return { css: 'chat', key: 'projects.status.chat-ready' };
    }
    if (p.flights === 0 && p.layers === 0) {
      return { css: 'empty', key: 'projects.status.empty' };
    }
    return { css: 'layers', key: p.flights > 0 ? 'projects.status.no-report' : 'projects.status.layers-only' };
  }
}

function sum(list: readonly Project[], of: (p: Project) => number): number {
  return list.reduce((total, p) => total + of(p), 0);
}
