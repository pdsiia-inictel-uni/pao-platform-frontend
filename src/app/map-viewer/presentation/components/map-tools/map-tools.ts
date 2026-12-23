import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { Icon } from '../../../../shared/presentation/components/icon/icon';
import { MeasureMode } from '../../../infrastructure/measurement-tool';

/** Toolbar over the map: measuring and, on tablet and phone, the drawer of the side panel. */
@Component({
  selector: 'app-map-tools',
  imports: [Icon, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="tools" role="toolbar" [attr.aria-label]="'viewer.tools' | translate">
      @for (tool of tools; track tool.mode) {
        <button type="button" class="tool" [class.tool--active]="mode() === tool.mode"
                [attr.aria-pressed]="mode() === tool.mode" [title]="tool.label | translate"
                (click)="measure.emit(tool.mode)">
          <app-icon [name]="tool.icon" [label]="tool.label | translate" />
        </button>
      }
      <button type="button" class="tool" [title]="'viewer.clear-measurements' | translate" (click)="clear.emit()">
        <app-icon name="refresh" [label]="'viewer.clear-measurements' | translate" />
      </button>

      <span class="tools__separator tools__drawer" aria-hidden="true"></span>
      <button type="button" class="tool tools__drawer" aria-controls="management-panel"
              [attr.aria-expanded]="panelOpen()"
              [title]="(panelOpen() ? 'viewer.hide-panel' : 'viewer.show-panel') | translate"
              (click)="togglePanel.emit()">
        <app-icon [name]="panelOpen() ? 'chevron_left' : 'menu'"
                  [label]="(panelOpen() ? 'viewer.hide-panel' : 'viewer.show-panel') | translate" />
      </button>
    </div>

    @for (tool of tools; track tool.mode) {
      @if (mode() === tool.mode) {
        <div class="mode-notice" role="status">
          <app-icon [name]="tool.icon" />
          <span>{{ tool.hint | translate }}</span>
        </div>
      }
    }
  `,
  styles: `
    :host { display: contents; }

    .tools {
      position: absolute;
      top: 12px;
      right: 12px;
      z-index: 5;
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 4px;
      background: rgba(255, 255, 255, 0.94);
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
      box-shadow: var(--shadow-md);
    }

    .tool {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 34px;
      height: 34px;
      border: none;
      background: transparent;
      color: var(--ink-secondary);
      border-radius: var(--radius-sm);
      cursor: pointer;
      font-size: 19px;
      transition: background var(--transition), color var(--transition);
    }

    .tool:hover { background: var(--bg-alt); color: var(--pri); }

    .tool--active,
    .tool--active:hover {
      background: var(--pri);
      color: #fff;
    }

    .tools__separator {
      width: 1px;
      height: 20px;
      background: var(--border);
      margin: 0 2px;
    }

    .mode-notice {
      position: absolute;
      top: 12px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 5;
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 14px;
      background: rgba(28, 25, 23, 0.9);
      color: #fff;
      border-radius: var(--radius-full);
      box-shadow: var(--shadow-lg);
      font-size: var(--texto-sm);
      font-weight: var(--peso-medio);
      max-width: calc(100% - 24px);
    }

    .mode-notice app-icon { font-size: 17px; }

    @media (min-width: 1024px) { .tools__drawer { display: none; } }

    @media (max-width: 639.98px) {
      .tools { top: 8px; right: 8px; }
      .tool { width: 40px; height: 40px; }
    }
  `,
})
export class MapTools {
  readonly mode = input.required<MeasureMode>();
  readonly panelOpen = input.required<boolean>();

  readonly measure = output<Exclude<MeasureMode, null>>();
  readonly clear = output<void>();
  readonly togglePanel = output<void>();

  protected readonly tools = [
    { mode: 'distance', icon: 'straighten', label: 'viewer.measure-distance', hint: 'viewer.measure-distance-hint' },
    { mode: 'area', icon: 'square_foot', label: 'viewer.measure-area', hint: 'viewer.measure-area-hint' },
  ] as const;
}
