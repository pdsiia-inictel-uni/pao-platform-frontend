import { ChangeDetectionStrategy, Component, ElementRef, inject, input, model } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { Icon } from '../../../../shared/presentation/components/icon/icon';

export type Tab = 'layers' | 'flights';

const TABS: readonly { readonly id: Tab; readonly icon: string }[] = [
  { id: 'layers', icon: 'layers' },
  { id: 'flights', icon: 'fact_check' },
];

/** Tabs of an open project, with the keyboard of the ARIA tabs pattern. */
@Component({
  selector: 'app-project-tabs',
  imports: [Icon, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="tabs" role="tablist" [attr.aria-label]="'viewer.sections' | translate" (keydown)="onKeydown($event)">
      @for (t of tabs; track t.id) {
        <button type="button" role="tab" class="tab" [id]="'tab-' + t.id"
                [class.tab--active]="active() === t.id"
                [attr.aria-selected]="active() === t.id"
                [attr.aria-controls]="'tabpanel-' + t.id"
                [attr.tabindex]="active() === t.id ? 0 : -1"
                (click)="active.set(t.id)">
          <app-icon [name]="t.icon" />
          <span class="tab__text">{{ 'viewer.tabs.' + t.id | translate }}</span>
          <span class="tab__count">{{ counts()[t.id] }}</span>
        </button>
      }
    </div>
  `,
  styles: `
    :host { display: contents; }

    .tabs {
      position: sticky;
      top: 0;
      z-index: 2;
      display: flex;
      gap: 2px;
      padding: 4px 8px 0;
      background: var(--card);
      border-bottom: 1px solid var(--border);
    }

    .tab {
      display: inline-flex;
      flex: 1 1 auto;
      align-items: center;
      justify-content: center;
      gap: 5px;
      min-height: 42px;
      padding: 0 6px;
      font: inherit;
      font-size: var(--texto-sm);
      font-weight: var(--peso-seminegrita);
      color: var(--muted);
      background: transparent;
      border: 0;
      border-bottom: 2px solid transparent;
      cursor: pointer;
      transition: color var(--transition), border-color var(--transition), background var(--transition);
    }

    .tab app-icon { font-size: 17px; }
    .tab:hover { color: var(--ink); background: var(--bg-alt); }

    .tab--active,
    .tab--active:hover {
      color: var(--pri);
      border-bottom-color: var(--pri);
      background: transparent;
    }

    .tab__text { white-space: nowrap; }

    .tab__count {
      min-width: 16px;
      padding: 0 4px;
      font-size: var(--texto-xs);
      line-height: 16px;
      text-align: center;
      font-variant-numeric: tabular-nums;
      color: var(--ink-secondary);
      background: var(--bg-alt);
      border-radius: var(--radius-full);
    }

    .tab--active .tab__count { color: var(--pri); background: var(--pri-bg); }

    @media (max-width: 639.98px) {
      .tab { flex-direction: column; gap: 1px; min-height: 52px; font-size: var(--texto-xs); }
    }
  `,
})
export class ProjectTabs {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly active = model.required<Tab>();
  readonly counts = input.required<Readonly<Record<Tab, number>>>();

  protected readonly tabs = TABS;

  protected onKeydown(event: KeyboardEvent): void {
    const offset = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!offset) {
      return;
    }
    event.preventDefault();
    const index = TABS.findIndex((t) => t.id === this.active());
    const next = (index + offset + TABS.length) % TABS.length;
    this.active.set(TABS[next].id);
    this.host.nativeElement.querySelectorAll<HTMLElement>('.tab')[next].focus();
  }
}
