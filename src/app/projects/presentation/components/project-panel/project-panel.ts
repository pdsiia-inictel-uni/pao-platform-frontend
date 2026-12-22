import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { formatDate } from '../../../../shared/infrastructure/i18n/formatting';
import { Icon } from '../../../../shared/presentation/components/icon/icon';
import { LoadingIndicator } from '../../../../shared/presentation/components/loading-indicator/loading-indicator';
import { ActiveProjectStore } from '../../../application/active-project.store';
import { Project } from '../../../domain/model/project.entity';

/** From this many projects on, a search box earns its place. */
const SEARCH_FROM = 7;

/** Without accents or capitals: «Parinarí» is found typing «parinari». */
function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** The projects in the viewer: find one and open it. */
@Component({
  selector: 'app-project-panel',
  imports: [FormsModule, RouterLink, Icon, LoadingIndicator, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (active(); as p) {
      <!-- ══ Open project ══ -->
      <section class="active" aria-labelledby="active-project-name">
        <div class="active__bar">
          <button type="button" class="btn btn--tint back" (click)="close.emit()"
                  [title]="'projects.back-to-all-hint' | translate">
            <app-icon name="arrow_back" /> {{ 'projects.back-to-all' | translate }}
          </button>
          @if (p.canEdit) {
            <a class="manage-link" [routerLink]="['/projects', p.id]">
              {{ 'projects.manage' | translate }}
            </a>
          }
        </div>
        <h2 id="active-project-name" class="active__name">
          {{ p.name }}
          @if (p.status === 'DRAFT') { <span class="badge badge--draft">{{ 'projects.draft' | translate }}</span> }
        </h2>
        @if (p.ownerName) {
          <p class="active__owner">{{ 'projects.by' | translate: { name: p.ownerName } }}</p>
        }
        @if (p.description) {
          <p class="active__description">{{ p.description }}</p>
        }
      </section>

    } @else {
      <!-- ══ Explorer ══ -->
      <section class="explorer" aria-labelledby="projects-title">
        <h2 id="projects-title" class="explorer__title">{{ 'projects.title' | translate }}</h2>

        @if (loading()) {
          <app-loading-indicator message="projects.loading" />
        } @else if (projects().length === 0) {
          <div class="empty">
            <p class="empty__title">{{ 'projects.none-public-title' | translate }}</p>
            <p class="empty__text">{{ 'projects.none-public-text' | translate }}</p>
            @if (canCreate()) {
              <a routerLink="/projects/new" class="btn btn--primary btn--compact">
                <app-icon name="add" /> {{ 'nav.publish' | translate }}
              </a>
            }
          </div>
        } @else {
          @if (projects().length >= searchFrom) {
            <label class="search">
              <app-icon class="search__icon" name="search" />
              <span class="visually-hidden">{{ 'projects.search' | translate }}</span>
              <input type="search" [placeholder]="'projects.search-placeholder' | translate"
                     [ngModel]="query()" (ngModelChange)="query.set($event)" autocomplete="off" />
            </label>
          }

          @if (visible().length === 0) {
            <p class="empty__text empty__text--left">{{ 'projects.no-match' | translate }}</p>
          } @else {
            <ul class="list" [attr.aria-label]="'projects.list' | translate">
              @for (p of visible(); track p.id) {
                <li>
                  <button type="button" class="item" (click)="open.emit(p)"
                          [attr.aria-label]="'projects.open-named' | translate: { name: p.name }">
                    <span class="item__name">{{ p.name }}</span>
                    <span class="item__meta">
                      @if (p.status === 'DRAFT') {
                        <span class="badge badge--draft">{{ 'projects.draft' | translate }}</span>
                      }
                      {{ p.ownerName || (p.createdAt ? date(p.createdAt) : '') }}
                    </span>
                    <app-icon class="item__chevron" name="chevron_right" />
                  </button>
                </li>
              }
            </ul>
          }
        }
      </section>
    }
  `,
  styles: `
    :host { display: block; }

    /* ── Open project ── */
    .active { padding: 12px 18px 14px; }
    .active__bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 0 -6px 12px 0; }
    .back { padding-left: .6rem; }
    .manage-link { padding: 6px 8px; font-size: var(--texto-sm); font-weight: var(--peso-medio);
                   color: var(--marca-700); text-decoration: none; border-radius: var(--radio-md); }
    .manage-link:hover { background: var(--marca-50, var(--gris-100)); text-decoration: underline; }
    .active__name { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; margin: 0;
                    font-size: var(--texto-lg); line-height: 1.3; overflow-wrap: anywhere; }
    .active__owner { margin: 2px 0 0; font-size: var(--texto-sm); color: var(--texto-tenue); }
    .active__description { margin: 8px 0 0; font-size: var(--texto-sm); line-height: 1.5;
                           color: var(--texto-secundario); overflow-wrap: anywhere; }

    /* ── Explorer ── */
    .explorer { padding: 16px 18px; }
    .explorer__title { margin: 0 0 10px; font-size: var(--texto-base); }

    .search { position: relative; display: block; margin-bottom: 8px; }
    .search__icon { position: absolute; left: 9px; top: 50%; transform: translateY(-50%);
                    font-size: 16px; color: var(--texto-tenue); pointer-events: none; }
    .search input { width: 100%; height: var(--alto-control); padding: 0 10px 0 32px; font: inherit;
                    font-size: var(--texto-sm); background: var(--blanco); border: 1px solid var(--gris-300);
                    border-radius: var(--radio-md); }
    .search input:focus { outline: none; border-color: var(--marca-600); box-shadow: 0 0 0 2px var(--anillo-foco); }

    /* One line per project, separated by a soft rule: no cards, no counters. */
    .list { margin: 0 -18px; padding: 0; list-style: none; }
    .list li + li { border-top: 1px solid var(--gris-100); }
    .item { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; column-gap: 8px;
            width: 100%; padding: 10px 18px; font: inherit; text-align: left; background: none; border: 0;
            cursor: pointer; }
    .item:hover { background: var(--gris-50); }
    .item:focus-visible { outline: 2px solid var(--marca-600); outline-offset: -2px; }
    .item__name { grid-column: 1; font-size: var(--texto-sm); font-weight: var(--peso-seminegrita);
                  color: var(--texto-principal); overflow-wrap: anywhere; }
    .item__meta { grid-column: 1; display: flex; align-items: center; gap: 6px; margin-top: 2px;
                  font-size: var(--texto-xs); color: var(--texto-tenue); }
    .item__chevron { grid-column: 2; grid-row: 1 / span 2; font-size: 18px; color: var(--texto-tenue); }
    .item:hover .item__chevron { color: var(--marca-700); }

    .empty { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; padding: 8px 0; }
    .empty__title { margin: 0; font-size: var(--texto-sm); font-weight: var(--peso-seminegrita); }
    .empty__text { margin: 0 0 4px; font-size: var(--texto-sm); color: var(--texto-tenue); }
    .empty__text--left { padding: 8px 0; }
  `,
})
export class ProjectPanel {
  private readonly store = inject(ActiveProjectStore);
  private readonly translate = inject(TranslateService);

  readonly projects = input.required<readonly Project[]>();
  readonly loading = input(false);
  /** Signed in with a final password: may publish. Visitors only browse. */
  readonly canCreate = input(false);

  readonly open = output<Project>();
  readonly close = output<void>();

  protected readonly active = this.store.project;
  protected readonly searchFrom = SEARCH_FROM;
  protected readonly query = signal('');

  /** The most recent first: it is usually the one being looked for. */
  protected readonly visible = computed(() => {
    const text = normalize(this.query().trim());
    return this.projects()
      .filter((p) => !text || normalize(`${p.name} ${p.description ?? ''} ${p.ownerName ?? ''}`).includes(text))
      .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  });

  protected date(iso: string): string {
    return formatDate(iso.slice(0, 10), this.translate.getCurrentLang());
  }
}
