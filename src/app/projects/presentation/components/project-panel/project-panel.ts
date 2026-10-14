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
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { formatDate } from '../../../../shared/infrastructure/i18n/formatting';
import { ConfirmationDialog } from '../../../../shared/presentation/components/confirmation-dialog/confirmation-dialog';
import { Icon } from '../../../../shared/presentation/components/icon/icon';
import { LoadingIndicator } from '../../../../shared/presentation/components/loading-indicator/loading-indicator';
import { ActiveProjectStore } from '../../../application/active-project.store';
import { CreateProject, Project } from '../../../domain/model/project.entity';
import { initials, tone } from '../../project-identity';

type Filter = 'all' | 'chat' | 'layers' | 'empty';
type Sort = 'recent' | 'name' | 'content';

const FILTERS: readonly Filter[] = ['all', 'chat', 'layers', 'empty'];

const MATCHES: Record<Filter, (p: Project) => boolean> = {
  all: () => true,
  chat: (p) => p.withReport > 0,
  layers: (p) => p.layers > 0,
  empty: (p) => p.flights === 0 && p.layers === 0,
};

/** Without accents or capitals: «Parinarí» is found typing «parinari». */
function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/**
 * Project explorer: search, filter, sort, create, open and delete.
 *
 * <p><strong>Organized list.</strong> Every project is a card that tells at a
 * glance what it contains —flights, layers— and whether its report can already
 * be chatted about. With many projects, the search (accent insensitive), the
 * filters by state and the sort order lead to the one being looked for without
 * going through the list.
 *
 * <p><strong>One project at a time, and it shows.</strong> With one open, the list
 * is replaced by its header; going back is an explicit gesture. So there is never
 * doubt about which campaign what is seen on the map belongs to.
 */
@Component({
  selector: 'app-project-panel',
  imports: [FormsModule, Icon, LoadingIndicator, ConfirmationDialog, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (active(); as p) {
      <!-- ══ Open project ══ -->
      <section class="active" aria-labelledby="active-project-name">
        <nav class="active__bar" [attr.aria-label]="'projects.nav-label' | translate">
          <button type="button" class="back" (click)="close.emit()">
            <app-icon name="arrow_back" />
            {{ 'projects.title' | translate }}
          </button>
          <button type="button" class="btn-icon btn-icon--danger"
                  [title]="'projects.delete-named' | translate: { name: p.name }" (click)="toDelete.set(p)">
            <app-icon name="delete" [label]="'projects.delete-named' | translate: { name: p.name }" />
          </button>
        </nav>

        <div class="active__identity">
          <span [class]="'avatar avatar--large ' + color(p.id)"
                aria-hidden="true">{{ initialsOf(p.name) }}</span>
          <div class="active__titles">
            <h2 id="active-project-name" class="active__name">{{ p.name }}</h2>
            @if (p.createdAt) {
              <p class="active__date">
                <app-icon name="schedule" /> {{ 'projects.created-on' | translate: { date: date(p.createdAt) } }}
              </p>
            }
          </div>
        </div>
        @if (p.description) {
          <p class="active__description">{{ p.description }}</p>
        }
      </section>

    } @else {
      <!-- ══ Explorer ══ -->
      <section class="explorer" aria-labelledby="projects-title">
        <header class="explorer__header">
          <div>
            <h2 id="projects-title" class="explorer__title">{{ 'projects.title' | translate }}</h2>
            <p class="explorer__subtitle">
              @if (loading()) { {{ 'common.loading' | translate }} }
              @else { {{ (projects().length === 1 ? 'projects.count-one' : 'projects.count-other') | translate: { count: projects().length } }} }
            </p>
          </div>
          @if (!creating()) {
            <button type="button" class="btn btn--primary btn--compact" (click)="openCreation()">
              <app-icon name="add" /> {{ 'projects.new' | translate }}
            </button>
          }
        </header>

        @if (creating()) {
          <form class="form" (submit)="create($event)" [attr.aria-label]="'projects.new-project' | translate">
            <p class="form__title">
              <app-icon name="create_new_folder" /> {{ 'projects.new-project' | translate }}
            </p>
            <label class="field">
              <span class="field__label">
                {{ 'projects.name' | translate }} <span class="field__count">{{ name.length }}/120</span>
              </span>
              <input #nameField type="text" name="name" [(ngModel)]="name" maxlength="120"
                     [placeholder]="'projects.name-placeholder' | translate" autocomplete="off" required />
            </label>
            <label class="field">
              <span class="field__label">{{ 'projects.description' | translate }} <em>({{ 'common.optional' | translate }})</em></span>
              <textarea name="description" [(ngModel)]="description" rows="2" maxlength="2000"
                        [placeholder]="'projects.description-placeholder' | translate"></textarea>
            </label>
            <div class="form__actions">
              <button type="button" class="btn btn--soft btn--compact" (click)="cancelCreation()">
                {{ 'common.cancel' | translate }}
              </button>
              <button type="submit" class="btn btn--primary btn--compact"
                      [disabled]="!name.trim() || saving()">
                {{ (saving() ? 'projects.creating' : 'projects.create') | translate }}
              </button>
            </div>
          </form>
        }

        @if (loading()) {
          <app-loading-indicator message="projects.loading" />
        } @else if (projects().length === 0) {
          @if (!creating()) {
            <div class="empty">
              <span class="empty__icon"><app-icon name="create_new_folder" /></span>
              <p class="empty__title">{{ 'projects.none-title' | translate }}</p>
              <p class="empty__text">{{ 'projects.none-text' | translate }}</p>
              <button type="button" class="btn btn--primary btn--compact" (click)="openCreation()">
                <app-icon name="add" /> {{ 'projects.create-first' | translate }}
              </button>
            </div>
          }
        } @else {
          <!-- ── Search, filter, sort ── -->
          <div class="tools">
            <label class="search">
              <app-icon class="search__icon" name="search" />
              <span class="visually-hidden">{{ 'projects.search' | translate }}</span>
              <input type="search" [placeholder]="'projects.search-placeholder' | translate"
                     [ngModel]="query()" (ngModelChange)="query.set($event)"
                     autocomplete="off" />
            </label>
            <label class="sort" [title]="'projects.sort' | translate">
              <app-icon name="swap_vert" />
              <span class="visually-hidden">{{ 'projects.sort-by' | translate }}</span>
              <select [ngModel]="sort()" (ngModelChange)="sort.set($event)">
                <option value="recent">{{ 'projects.sort-recent' | translate }}</option>
                <option value="name">{{ 'projects.sort-name' | translate }}</option>
                <option value="content">{{ 'projects.sort-content' | translate }}</option>
              </select>
            </label>
          </div>

          <div class="filters" role="radiogroup" [attr.aria-label]="'projects.filter' | translate">
            @for (f of filters; track f) {
              <button type="button" role="radio" class="filter"
                      [class.filter--active]="filter() === f"
                      [attr.aria-checked]="filter() === f"
                      (click)="filter.set(f)">
                {{ 'projects.filters.' + f | translate }}
                <span class="filter__count">{{ counts()[f] }}</span>
              </button>
            }
          </div>

          @if (visible().length === 0) {
            <div class="empty empty--compact">
              <p class="empty__text">{{ 'projects.no-match' | translate }}</p>
              <button type="button" class="btn btn--soft btn--compact" (click)="clearFilters()">
                {{ 'projects.clear-filters' | translate }}
              </button>
            </div>
          } @else {
            <ul class="cards" [attr.aria-label]="'projects.list' | translate">
              @for (p of visible(); track p.id) {
                <li class="project-card">
                  <button type="button" class="project-card__open" (click)="open.emit(p)"
                          [attr.aria-label]="'projects.open-named' | translate: { name: p.name }">
                    <span [class]="'avatar ' + color(p.id)" aria-hidden="true">{{ initialsOf(p.name) }}</span>
                    <span class="project-card__body">
                      <span class="project-card__name">{{ p.name }}</span>
                      @if (p.description) {
                        <span class="project-card__description">{{ p.description }}</span>
                      }
                      <span class="project-card__meta">
                        <span [class]="'pill pill--' + status(p).css">{{ status(p).key | translate }}</span>
                        <span class="datum" [title]="'home.figures.flights' | translate">
                          <app-icon name="flight" /> {{ p.flights }}
                        </span>
                        <span class="datum" [title]="'home.figures.layers' | translate">
                          <app-icon name="layers" /> {{ p.layers }}
                        </span>
                        @if (p.createdAt) {
                          <span class="datum datum--date">{{ date(p.createdAt) }}</span>
                        }
                      </span>
                    </span>
                  </button>
                  <button type="button" class="btn-icon btn-icon--danger project-card__delete"
                          [title]="'projects.delete-named' | translate: { name: p.name }" (click)="toDelete.set(p)">
                    <app-icon name="delete" [label]="'projects.delete-named' | translate: { name: p.name }" />
                  </button>
                </li>
              }
            </ul>
          }
        }
      </section>
    }

    <!--
      The confirmation lists what disappears. A plain «are you sure?» says
      nothing: whoever reads it already knew they were deleting something.
    -->
    <app-confirmation-dialog
      [open]="!!toDelete()"
      [title]="'projects.delete-title' | translate"
      [message]="deletionMessage()"
      [confirmText]="'projects.delete' | translate"
      [dangerous]="true"
      [busy]="deleting()"
      (confirm)="confirmDeletion()"
      (cancel)="toDelete.set(null)"
    >
      @if (toDelete(); as p) {
        <ul class="consequences">
          <li>
            <app-icon name="close" />
            <span [innerHTML]="'projects.consequences.flights' | translate: { flights: p.flights, reports: p.withReport }"></span>
          </li>
          <li>
            <app-icon name="close" />
            <span [innerHTML]="'projects.consequences.pdfs' | translate"></span>
          </li>
          <li>
            <app-icon name="close" />
            <span [innerHTML]="'projects.consequences.index' | translate"></span>
          </li>
          <li>
            <app-icon name="close" />
            <span [innerHTML]="'projects.consequences.layers' | translate: { layers: p.layers }"></span>
          </li>
        </ul>
      }
    </app-confirmation-dialog>
  `,
  styles: `
    :host { display: block; }

    /* ── Open project ── */
    .active { padding: 14px 18px 12px; }
    .active__bar { display: flex; align-items: center; justify-content: space-between;
                   margin: -4px -6px 10px -8px; }
    .back { display: inline-flex; align-items: center; gap: 6px; padding: 6px 8px;
            font: inherit; font-size: 12.5px; font-weight: 600; color: var(--pri);
            background: transparent; border: 0; border-radius: 6px; cursor: pointer; }
    .back:hover { background: var(--pri-bg); }
    .back app-icon { font-size: 16px; }
    .active__identity { display: flex; align-items: center; gap: 12px; }
    .active__titles { min-width: 0; }
    .active__name { margin: 0; font-size: 17px; line-height: 1.3; overflow-wrap: anywhere; }
    .active__date { display: flex; align-items: center; gap: 4px; margin: 2px 0 0;
                    font-size: 11.5px; color: var(--muted); }
    .active__date app-icon { font-size: 13px; }
    .active__description { margin: 10px 0 0; font-size: 12.5px; line-height: 1.5;
                           color: var(--ink-secondary); display: -webkit-box;
                           -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }

    /* ── Explorer ── */
    .explorer { padding: 16px 18px; }
    .explorer__header { display: flex; align-items: center; justify-content: space-between;
                        gap: 12px; margin-bottom: 12px; }
    .explorer__title { margin: 0; font-size: 16px; }
    .explorer__subtitle { margin: 0; font-size: 12px; color: var(--muted); }

    .tools { display: flex; gap: 8px; margin-bottom: 10px; }
    .search { position: relative; flex: 1 1 auto; min-width: 0; }
    .search__icon { position: absolute; left: 9px; top: 50%; transform: translateY(-50%);
                    font-size: 17px; color: var(--subtle); pointer-events: none; }
    .search input { width: 100%; height: 36px; padding: 0 10px 0 32px; font: inherit;
                    font-size: 13px; color: var(--ink); background: var(--bg-alt);
                    border: 1px solid transparent; border-radius: var(--radius-sm); }
    .search input:focus { outline: none; background: var(--card); border-color: var(--pri);
                          box-shadow: 0 0 0 3px var(--pri-bg); }
    .sort { position: relative; display: inline-flex; align-items: center; flex: 0 0 auto;
            height: 36px; padding: 0 0 0 8px; background: var(--bg-alt);
            border-radius: var(--radius-sm); color: var(--muted); font-size: 16px; }
    .sort select { height: 100%; padding: 0 8px 0 4px; font: inherit; font-size: 12.5px;
                   color: var(--ink-secondary); background: transparent; border: 0; cursor: pointer; }
    .sort:focus-within { outline: 2px solid var(--pri); outline-offset: 1px; }
    .sort select:focus { outline: none; }

    /* A single scrollable row: with four filters and their counts, wrapping left
       one orphan on a second line. */
    .filters { display: flex; gap: 6px; margin: 0 -18px 12px; padding: 0 18px 2px;
               overflow-x: auto; scrollbar-width: none; }
    .filters::-webkit-scrollbar { display: none; }
    .filter { display: inline-flex; flex: 0 0 auto; align-items: center; gap: 5px; height: 30px; padding: 0 9px;
              font: inherit; font-size: 12px; font-weight: 600; color: var(--ink-secondary);
              background: var(--card); border: 1px solid var(--border);
              border-radius: var(--radius-full); cursor: pointer;
              transition: background var(--transition), border-color var(--transition), color var(--transition); }
    .filter:hover { border-color: var(--pri); color: var(--pri); }
    .filter--active, .filter--active:hover { color: #fff; background: var(--pri); border-color: var(--pri); }
    .filter__count { min-width: 18px; padding: 0 5px; font-size: 11px; line-height: 16px;
                     text-align: center; border-radius: var(--radius-full);
                     background: var(--bg-alt); color: var(--muted); }
    .filter--active .filter__count { background: rgba(255, 255, 255, .22); color: #fff; }

    /* ── Cards ── */
    .cards { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
    .project-card { position: relative; }
    .project-card__open { display: grid; grid-template-columns: auto minmax(0, 1fr);
                          align-items: start; gap: 12px; width: 100%; padding: 12px 44px 12px 12px;
                          font: inherit; text-align: left; color: var(--ink); cursor: pointer;
                          background: var(--card); border: 1px solid var(--border);
                          border-radius: var(--radius-md);
                          transition: border-color var(--transition), box-shadow var(--transition),
                                      transform var(--transition); }
    .project-card__open:hover { border-color: rgba(0, 87, 168, .45); box-shadow: var(--shadow-md); }
    .project-card__open:active { transform: translateY(1px); }
    .project-card__body { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
    .project-card__name { font-size: 13.5px; font-weight: 600; line-height: 1.3;
                          overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .project-card__description { font-size: 12px; line-height: 1.4; color: var(--muted);
                                 overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .project-card__meta { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; margin-top: 3px; }
    .project-card__delete { position: absolute; top: 8px; right: 8px; opacity: 0;
                            transition: opacity var(--transition); }
    .project-card:hover .project-card__delete,
    .project-card:focus-within .project-card__delete { opacity: 1; }
    @media (hover: none) { .project-card__delete { opacity: 1; } }

    /* ── Empty states ── */
    .empty { display: flex; flex-direction: column; align-items: center; gap: 8px;
             padding: 28px 16px; text-align: center; background: var(--bg-alt);
             border: 1px dashed var(--border); border-radius: var(--radius-md); }
    .empty--compact { padding: 18px 12px; }
    .empty__icon { display: inline-flex; padding: 12px; font-size: 26px; color: var(--pri);
                   background: var(--pri-bg); border-radius: 50%; }
    .empty__title { margin: 0; font-size: 14px; font-weight: 600; color: var(--ink); }
    .empty__text { margin: 0 0 4px; font-size: 12.5px; color: var(--muted); max-width: 28ch; }

    /* ── Creation form ── */
    .form { display: flex; flex-direction: column; gap: 10px; margin-bottom: 14px;
            padding: 14px; background: var(--card); border: 1px solid var(--pri);
            border-radius: var(--radius-md); box-shadow: 0 0 0 3px var(--pri-bg); }
    .form__title { display: flex; align-items: center; gap: 6px; margin: 0;
                   font-size: 13px; font-weight: 600; color: var(--ink); }
    .form__title app-icon { font-size: 17px; color: var(--pri); }
    .field { display: flex; flex-direction: column; gap: 4px; }
    .field__label { display: flex; justify-content: space-between; font-size: 12px;
                    font-weight: 600; color: var(--ink-secondary); }
    .field__label em { font-style: normal; font-weight: 400; color: var(--muted); }
    .field__count { font-weight: 400; color: var(--subtle); font-variant-numeric: tabular-nums; }
    .field input, .field textarea { padding: 8px 10px; font: inherit; font-size: 13px; color: var(--ink);
                                    background: var(--card); border: 1px solid var(--border);
                                    border-radius: 6px; resize: vertical; }
    .field input:focus, .field textarea:focus { outline: none; border-color: var(--pri);
                                                box-shadow: 0 0 0 3px var(--pri-bg); }
    .form__actions { display: flex; justify-content: flex-end; gap: 8px; }

    /* ── Deletion dialog ── */
    .consequences { list-style: none; display: flex; flex-direction: column; gap: 6px;
                    margin: 12px 0 0; padding: 0; }
    .consequences li { display: flex; align-items: flex-start; gap: 8px; font-size: 13px; line-height: 1.45; }
    .consequences li app-icon { flex-shrink: 0; margin-top: 2px; font-size: 16px; color: var(--danger); }

    @media (prefers-reduced-motion: reduce) {
      .project-card__open, .filter, .project-card__delete { transition: none; }
      .project-card__open:active { transform: none; }
    }
  `,
})
export class ProjectPanel {
  private readonly store = inject(ActiveProjectStore);
  private readonly translate = inject(TranslateService);

  readonly projects = input.required<readonly Project[]>();
  readonly loading = input(false);
  readonly saving = input(false);
  readonly deleting = input(false);

  readonly open = output<Project>();
  readonly close = output<void>();
  readonly createProject = output<CreateProject>();
  readonly deleteProject = output<Project>();

  protected readonly active = this.store.project;
  protected readonly filters = FILTERS;
  protected readonly initialsOf = initials;
  protected readonly color = tone;

  protected readonly query = signal('');
  protected readonly filter = signal<Filter>('all');
  protected readonly sort = signal<Sort>('recent');

  /** Project waiting for the deletion confirmation. `null` = dialog closed. */
  protected readonly toDelete = signal<Project | null>(null);

  protected readonly creating = signal(false);
  protected name = '';
  protected description = '';

  private readonly nameField = viewChild<ElementRef<HTMLInputElement>>('nameField');

  protected readonly counts = computed(() => {
    const list = this.projects();
    return Object.fromEntries(
      FILTERS.map((f) => [f, list.filter(MATCHES[f]).length]),
    ) as Record<Filter, number>;
  });

  protected readonly visible = computed(() => {
    const text = normalize(this.query().trim());
    const matches = MATCHES[this.filter()];
    const list = this.projects().filter((p) => matches(p) && (!text
      || normalize(`${p.name} ${p.description ?? ''}`).includes(text)));
    const sort = this.sort();
    return [...list].sort((a, b) =>
      sort === 'name' ? a.name.localeCompare(b.name, this.translate.getCurrentLang())
        : sort === 'content' ? (b.flights + b.layers) - (a.flights + a.layers)
          : (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  });

  constructor() {
    // When the form opens, the focus goes to the name: it is the only required field.
    effect(() => {
      if (this.creating()) {
        queueMicrotask(() => this.nameField()?.nativeElement.focus());
      }
    });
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

  protected date(iso: string): string {
    return formatDate(iso.slice(0, 10), this.translate.getCurrentLang());
  }

  protected clearFilters(): void {
    this.query.set('');
    this.filter.set('all');
  }

  protected openCreation(): void {
    this.creating.set(true);
  }

  protected confirmDeletion(): void {
    const project = this.toDelete();
    if (project) {
      this.deleteProject.emit(project);
    }
  }

  /** The message names the project: confirming blindly is how the wrong one gets deleted. */
  protected deletionMessage(): string {
    const p = this.toDelete();
    return p ? this.translate.instant('projects.delete-message', { name: p.name }) : '';
  }

  protected create(event: Event): void {
    event.preventDefault();
    const name = this.name.trim();
    if (!name) {
      return;
    }
    this.createProject.emit({ name, description: this.description.trim() || undefined });
    this.cancelCreation();
  }

  protected cancelCreation(): void {
    this.name = '';
    this.description = '';
    this.creating.set(false);
  }
}
