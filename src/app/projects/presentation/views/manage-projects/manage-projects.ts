import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { SessionStore } from '../../../../identity/application/session.store';
import { formatDate } from '../../../../shared/infrastructure/i18n/formatting';
import { Icon } from '../../../../shared/presentation/components/icon/icon';
import { LoadingIndicator } from '../../../../shared/presentation/components/loading-indicator/loading-indicator';
import { Project } from '../../../domain/model/project.entity';
import { ProjectsApi } from '../../../infrastructure/projects-api';

type Status = 'all' | 'PUBLISHED' | 'DRAFT';

/** Without accents or capitals: «Parinarí» is found typing «parinari». */
function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

@Component({
  selector: 'app-manage-projects',
  imports: [FormsModule, RouterLink, Icon, LoadingIndicator, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './manage-projects.html',
})
export class ManageProjects {
  private readonly api = inject(ProjectsApi);
  private readonly translate = inject(TranslateService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly session = inject(SessionStore);

  protected readonly projects = signal<readonly Project[]>([]);
  protected readonly loading = signal(true);
  protected readonly query = signal('');
  protected readonly status = signal<Status>('all');


  /** The list of what this person can change: everything for the administrator. */
  protected readonly mine = computed(() => this.projects().filter((p) => p.canEdit));

  protected readonly visible = computed(() => {
    const text = normalize(this.query().trim());
    const status = this.status();
    return this.mine()
      .filter((p) => status === 'all' || p.status === status)
      .filter((p) => !text || normalize(`${p.name} ${p.description ?? ''} ${p.ownerName ?? ''}`).includes(text))
      .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  });

  constructor() {
    // Old links (`/projects?project=7`) still arrive: they now open the project's page.
    const wanted = Number(inject(ActivatedRoute).snapshot.queryParamMap.get('project'));
    if (wanted) {
      void this.router.navigate(['/projects', wanted], { replaceUrl: true });
      return;
    }
    this.api.getAll().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (list) => {
        this.projects.set(list);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  protected date(iso: string | null): string {
    return iso ? formatDate(iso.slice(0, 10), this.translate.getCurrentLang()) : '';
  }
}
