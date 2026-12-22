import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { ToastStore } from '../../../../shared/application/toast.store';
import { formatDate } from '../../../../shared/infrastructure/i18n/formatting';
import { ConfirmationDialog } from '../../../../shared/presentation/components/confirmation-dialog/confirmation-dialog';
import { Icon } from '../../../../shared/presentation/components/icon/icon';
import { LoadingIndicator } from '../../../../shared/presentation/components/loading-indicator/loading-indicator';
import { Modal } from '../../../../shared/presentation/components/modal/modal';
import { ActiveProjectStore } from '../../../application/active-project.store';
import { Project } from '../../../domain/model/project.entity';
import { ProjectsApi } from '../../../infrastructure/projects-api';
import { ProjectFiles } from '../../components/project-files/project-files';

/** The one window open over the page, if any: never two at once. */
type Window = 'edit' | 'publish' | 'unpublish' | 'delete' | null;

@Component({
  selector: 'app-project-detail',
  imports: [FormsModule, RouterLink, Icon, LoadingIndicator, Modal, ConfirmationDialog, ProjectFiles, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <a class="back" routerLink="/projects"><app-icon name="arrow_back" /> {{ 'detail.back' | translate }}</a>

      @if (loading()) {
        <app-loading-indicator message="projects.loading" />
      } @else if (project(); as p) {
        <header class="head">
          <div class="head__identity">
            <h1 class="head__name">{{ p.name }}</h1>
            <p class="head__meta">
              <span class="badge" [class.badge--published]="p.status === 'PUBLISHED'"
                    [class.badge--draft]="p.status === 'DRAFT'">
                {{ (p.status === 'PUBLISHED' ? 'projects.published' : 'projects.draft') | translate }}
              </span>
              <span>{{ (p.status === 'PUBLISHED' ? 'projects.published-hint' : 'projects.draft-hint') | translate }}</span>
            </p>
          </div>
          <div class="head__actions">
            <button type="button" class="btn btn--soft" (click)="openInViewer(p)">
              <app-icon name="map" /> {{ 'publish.open-viewer' | translate }}
            </button>
            <button type="button" class="btn btn--tint" (click)="startEdit(p)">
              <app-icon name="edit" /> {{ 'manage.edit' | translate }}
            </button>
            @if (p.status === 'DRAFT') {
              <button type="button" class="btn btn--primary" (click)="window.set('publish')">
                <app-icon name="public" /> {{ 'projects.publish' | translate }}
              </button>
            } @else {
              <button type="button" class="btn btn--soft" (click)="window.set('unpublish')">
                <app-icon name="lock" /> {{ 'projects.unpublish' | translate }}
              </button>
            }
          </div>
        </header>

        <div class="sheet">
          <section class="setting" aria-labelledby="data-title">
            <h2 id="data-title" class="setting__title">{{ 'detail.data-title' | translate }}</h2>
            <dl class="rows">
              <div>
                <dt>{{ 'projects.description' | translate }}</dt>
                <dd [class.rows__none]="!p.description">{{ p.description || ('projects.no-description' | translate) }}</dd>
              </div>
              @if (p.ownerName) {
                <div><dt>{{ 'manage.col-owner' | translate }}</dt><dd>{{ p.ownerName }}</dd></div>
              }
              <div><dt>{{ 'manage.col-created' | translate }}</dt><dd>{{ date(p.createdAt) }}</dd></div>
              @if (p.publishedAt) {
                <div><dt>{{ 'manage.published-on' | translate }}</dt><dd>{{ date(p.publishedAt) }}</dd></div>
              }
            </dl>
          </section>

          <section class="setting setting--wide" aria-labelledby="kml-title">
            <h2 id="kml-title" class="setting__title">{{ 'files.kml-title' | translate }}</h2>
            <app-project-files [projectId]="p.id" show="kml" (changed)="load()" (openMap)="openInViewer(p)" />
          </section>

          <section class="setting setting--wide" aria-labelledby="report-title">
            <h2 id="report-title" class="setting__title">{{ 'files.report-title' | translate }}</h2>
            <app-project-files [projectId]="p.id" show="report" (changed)="load()"
                               (openChat)="openInViewer(p, true)" />
          </section>
        </div>

        <!-- Deleting is apart, at the end: it cannot be undone. -->
        <div class="danger">
          <div>
            <p class="danger__title">{{ 'projects.delete-title' | translate }}</p>
            <p class="danger__text">{{ 'detail.delete-text' | translate }}</p>
          </div>
          <button type="button" class="btn btn--soft delete-link" (click)="window.set('delete')">
            <app-icon name="delete" /> {{ 'projects.delete' | translate }}
          </button>
        </div>

        <!-- ── Edit ── -->
        <app-modal [open]="window() === 'edit'" [title]="'manage.edit-title' | translate" (closed)="close()">
          <form id="edit-project" (submit)="saveEdit($event, p)" novalidate>
            <div class="text-field">
              <label for="pd-name">{{ 'projects.name' | translate }}</label>
              <input placeholder=" " id="pd-name" type="text" name="name" [(ngModel)]="editName" maxlength="120" autocomplete="off"
                     [attr.aria-invalid]="!!editError()" />
              @if (editError(); as e) { <span class="text-field__error">{{ e }}</span> }
            </div>
            <div class="text-field">
              <label for="pd-description">{{ 'projects.description' | translate }}
                <span class="text-field__hint">({{ 'common.optional' | translate }})</span></label>
              <textarea placeholder=" " id="pd-description" name="description" [(ngModel)]="editDescription" rows="3"
                        maxlength="2000"></textarea>
            </div>
          </form>
          <ng-container actions>
            <button type="button" class="btn btn--soft" (click)="close()">{{ 'common.cancel' | translate }}</button>
            <button type="submit" form="edit-project" class="btn btn--primary" [disabled]="busy()">
              {{ (busy() ? 'common.saving' : 'account.save-profile') | translate }}
            </button>
          </ng-container>
        </app-modal>

        <!-- ── Confirmations ── -->
        <app-confirmation-dialog
          [open]="window() === 'publish' || window() === 'unpublish'"
          [title]="(window() === 'publish' ? 'manage.publish-title' : 'manage.unpublish-title') | translate"
          [message]="confirmMessage(p)"
          [confirmText]="(window() === 'publish' ? 'projects.publish' : 'projects.unpublish') | translate"
          [busy]="busy()"
          [busyText]="'common.saving' | translate"
          (confirm)="changePublication(p)"
          (cancel)="close()"
        />
        <app-confirmation-dialog
          [open]="window() === 'delete'"
          [title]="'projects.delete-title' | translate"
          [message]="confirmMessage(p)"
          [confirmText]="'projects.delete' | translate"
          [dangerous]="true"
          [busy]="busy()"
          (confirm)="remove(p)"
          (cancel)="close()"
        >
          <ul class="consequence-list">
            <li>{{ 'manage.consequence-layers' | translate: { count: p.vectorLayers } }}</li>
            <li>{{ 'manage.consequence-flights' | translate: { flights: p.flights, reports: p.withReport } }}</li>
            <li>{{ 'manage.consequence-chat' | translate }}</li>
          </ul>
        </app-confirmation-dialog>
      } @else {
        <div class="empty-state">
          <p class="empty-state__title">{{ 'detail.missing-title' | translate }}</p>
          <p class="empty-state__text">{{ 'detail.missing-text' | translate }}</p>
          <a class="btn btn--soft" routerLink="/projects">{{ 'detail.back' | translate }}</a>
        </div>
      }
    </div>
  `,
  styles: `
    :host { display: block; }
    .page { display: flex; flex-direction: column; gap: 20px; max-width: 1040px; margin: 0 auto;
            padding: 32px clamp(16px, 4vw, 32px) 64px; }

    .back { display: inline-flex; align-self: flex-start; align-items: center; gap: 6px;
            font-size: var(--texto-sm); font-weight: var(--peso-medio); color: var(--muted); }
    .back:hover { color: var(--marca-700); }
    .back app-icon { font-size: 16px; }

    .head { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 12px 24px; }
    .head__identity { flex: 1 1 18rem; min-width: 0; }
    .head__name { margin: 0; font-size: var(--texto-lg); overflow-wrap: anywhere; }
    .head__meta { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; margin: 6px 0 0;
                  font-size: var(--texto-sm); color: var(--muted); }
    .head__actions { display: flex; flex-wrap: wrap; gap: 8px; }

    .sheet { background: var(--card); border: 1px solid var(--border); border-radius: var(--radius-lg); }
    .setting { display: grid; grid-template-columns: minmax(0, 13rem) minmax(0, 1fr); gap: 16px 40px;
               padding: 24px 28px; }
    .setting + .setting { border-top: 1px solid var(--border); }
    /* The files take the whole width of the sheet: the drawing of the layer needs room. */
    .setting--wide { grid-template-columns: minmax(0, 1fr); }
    .setting__title { margin: 0; font-size: var(--texto-base); }

    .rows { width: 100%; margin: 0; }
    .rows > div { display: grid; grid-template-columns: minmax(0, 9rem) minmax(0, 1fr); gap: 12px;
                  padding: 9px 0; border-bottom: 1px solid var(--gris-100); }
    .rows > div:first-child { padding-top: 0; }
    .rows > div:last-child { border-bottom: 0; }
    .rows dt { font-size: var(--texto-sm); color: var(--muted); }
    .rows dd { margin: 0; font-size: var(--texto-sm); font-weight: var(--peso-medio); color: var(--ink);
               overflow-wrap: anywhere; }
    .rows dd.rows__none { font-weight: var(--peso-normal); color: var(--subtle); }

    .danger { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 24px;
              padding: 16px 28px; border: 1px solid var(--border); border-radius: var(--radius-lg); }
    .danger__title { margin: 0; font-size: var(--texto-sm); font-weight: var(--peso-seminegrita); color: var(--ink); }
    .danger__text { margin: 2px 0 0; font-size: var(--texto-xs); color: var(--muted); }


    @media (max-width: 720px) {
      .setting { grid-template-columns: minmax(0, 1fr); padding: 20px; }
      .danger { padding: 16px 20px; }
    }
    @media (max-width: 560px) {
      .rows > div { grid-template-columns: minmax(0, 1fr); gap: 2px; }
      .head__actions { width: 100%; }
    }
  `,
})
export class ProjectDetail {
  private readonly api = inject(ProjectsApi);
  private readonly toasts = inject(ToastStore);
  private readonly translate = inject(TranslateService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly activeProject = inject(ActiveProjectStore);
  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

  protected readonly loading = signal(true);
  private readonly projects = signal<readonly Project[]>([]);
  /** Only a project this person can change: the server says it in `canEdit`. */
  protected readonly project = computed(() => this.projects().find((p) => p.id === this.id && p.canEdit) ?? null);

  protected readonly window = signal<Window>(null);
  protected readonly busy = signal(false);
  protected editName = '';
  protected editDescription = '';
  protected readonly editError = signal<string | null>(null);

  constructor() {
    this.load();
  }

  protected load(): void {
    this.api.getAll().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (list) => {
        this.projects.set(list);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  protected close(): void {
    if (!this.busy()) {
      this.window.set(null);
    }
  }

  protected startEdit(p: Project): void {
    this.editName = p.name;
    this.editDescription = p.description ?? '';
    this.editError.set(null);
    this.window.set('edit');
  }

  protected saveEdit(event: Event, p: Project): void {
    event.preventDefault();
    const name = this.editName.trim();
    if (!name) {
      this.editError.set(this.t('publish.name-required'));
      return;
    }
    this.busy.set(true);
    this.api.update({ id: p.id, name, description: this.editDescription.trim() || undefined })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => this.done(updated, this.t('viewer.project-updated')),
        error: () => this.busy.set(false),
      });
  }

  protected changePublication(p: Project): void {
    const publish = this.window() === 'publish';
    this.busy.set(true);
    (publish ? this.api.publish(p.id) : this.api.unpublish(p.id))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => this.done(updated,
          this.t(publish ? 'viewer.project-published' : 'viewer.project-unpublished', { name: updated.name })),
        error: () => this.busy.set(false),
      });
  }

  protected remove(p: Project): void {
    this.busy.set(true);
    this.api.delete(p.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.busy.set(false);
        // The viewer must not reopen a project that no longer exists.
        if (this.activeProject.id() === p.id) {
          this.activeProject.deactivate();
        }
        this.window.set(null);
        this.toasts.success(result.message);
        void this.router.navigateByUrl('/projects');
      },
      error: () => this.busy.set(false),
    });
  }

  private done(updated: Project, message: string): void {
    this.busy.set(false);
    this.projects.update((list) => list.map((p) => (p.id === updated.id ? updated : p)));
    if (this.activeProject.id() === updated.id) {
      this.activeProject.refresh(updated);
    }
    this.window.set(null);
    this.toasts.success(message);
  }

  protected openInViewer(p: Project, chat = false): void {
    void this.router.navigate(['/viewer'], { queryParams: { project: p.id, chat: chat ? 1 : null } });
  }

  protected date(iso: string | null): string {
    return iso ? formatDate(iso.slice(0, 10), this.translate.getCurrentLang()) : '';
  }

  protected confirmMessage(p: Project): string {
    const key = this.window() === 'publish' ? 'manage.publish-message'
      : this.window() === 'unpublish' ? 'manage.unpublish-message' : 'projects.delete-message';
    return this.t(key, { name: p.name });
  }

  private t(key: string, params?: Record<string, unknown>): string {
    return this.translate.instant(key, params);
  }
}
