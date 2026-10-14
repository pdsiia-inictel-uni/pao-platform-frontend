import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { formatNumber } from '../../../../shared/infrastructure/i18n/formatting';
import { Icon } from '../../../../shared/presentation/components/icon/icon';
import {
  ChatStateCode,
  ProjectNarrative,
  ProjectSummary as ProjectSummaryEntity,
} from '../../../domain/model/project.entity';

/** Icon and colour of each chat state. */
const STATES: Record<ChatStateCode, { readonly icon: string; readonly css: string }> = {
  AVAILABLE: { icon: 'forum', css: 'chat-state--available' },
  PROCESSING: { icon: 'hourglass_empty', css: 'chat-state--processing' },
  NO_REPORT: { icon: 'lock', css: 'chat-state--locked' },
  ERROR: { icon: 'error_outline', css: 'chat-state--error' },
  UNAVAILABLE: { icon: 'warning_amber', css: 'chat-state--error' },
};

/**
 * Card of the open project: where it is, what it contains and whether there is a chat.
 *
 * <p><strong>It is what replaces the chat when there is none.</strong> A project
 * with only images has nothing to chat about —the chat answers with figures
 * extracted from the report—, but it does have something to tell: its images say
 * where the flight was and how much ground they cover.
 *
 * <p>The chat state is always stated, even when it is available: it is the
 * difference between «there is no chat here» and «the chat is not enabled yet,
 * and this is what is missing».
 *
 * <p>The prose description is written by the local model and arrives later,
 * because it takes seconds. Until then —or if the model is not there, or if its
 * text does not pass the verification— the system one is shown, which is always
 * correct. The authorship mark is not decoration: it says who wrote what is read.
 */
@Component({
  selector: 'app-project-summary',
  imports: [Icon, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (summary(); as s) {
      <section class="panel-section summary" aria-labelledby="summary-title">
        <header class="panel-section__header">
          <h2 id="summary-title" class="panel-section__title">{{ 'summary.title' | translate }}</h2>
          @if (s.extent) {
            <button type="button" class="btn btn--soft btn--compact panel-section__action"
                    [title]="'summary.fit-hint' | translate" (click)="fit.emit()">
              <app-icon name="crop_free" />
              {{ 'summary.fit' | translate }}
            </button>
          }
        </header>

        <!-- ── Where ── -->
        @if (s.location?.description) {
          <p class="location">
            <app-icon name="place" />
            <span>
              {{ capitalize(s.location!.description) }}
              @if (s.location!.origin === 'REPORT') {
                <em class="location__origin">{{ 'summary.from-report' | translate }}</em>
              }
            </span>
          </p>
          <p class="attribution" [title]="s.location!.attribution">{{ s.location!.attribution }}</p>
        } @else if (s.layers > 0) {
          <p class="panel-text">{{ 'summary.outside-peru' | translate }}</p>
        }

        <!-- ── What ── -->
        @if (s.layers > 0) {
          <ul class="types">
            @for (t of s.layersByType; track t.type) {
              <li class="types__one">{{ t.count }} × {{ t.label }}</li>
            }
          </ul>

          <dl class="figures figures--two">
            @if (s.areaHa !== null) {
              <div>
                <dt>{{ 'summary.area' | translate }}</dt>
                <dd>{{ number(s.areaHa) }} <small>ha</small></dd>
              </div>
            }
            @if (s.resolutionCm !== null) {
              <div>
                <dt>{{ 'summary.resolution' | translate }}</dt>
                <dd>{{ number(s.resolutionCm) }} <small>cm/px</small></dd>
              </div>
            }
          </dl>
        }

        <!--
          Its own class and not the global «status» class: that one is the status
          pill of a flight —one line, no wrapping— and here the message is a
          sentence that has to be able to break into several lines.
        -->
        <p [class]="'chat-state ' + chatClass()" role="status">
          <app-icon [name]="chatIcon()" />
          <span>{{ s.chat.message }}</span>
        </p>

        <!-- ── In prose ── -->
        <div class="narrative">
          <p class="narrative__text">{{ narrative()?.text ?? s.text }}</p>
          <p class="narrative__author">
            @if (loadingNarrative()) {
              <app-icon name="hourglass_empty" />
              {{ 'summary.writing' | translate }}
            } @else if (narrative()?.author === 'MODEL') {
              <app-icon name="auto_awesome" />
              {{ 'summary.by-model' | translate }}
            } @else {
              <app-icon name="info" />
              {{ 'summary.by-system' | translate }}
              @if (narrative()?.reason; as reason) {
                <span class="narrative__reason" [title]="reason">({{ reason }})</span>
              }
            }
          </p>
        </div>
      </section>
    }
  `,
  styles: `
    .location {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      margin: 0 0 2px;
      font-size: 13px;
      line-height: 1.45;
      color: var(--ink);
    }

    .location app-icon {
      flex-shrink: 0;
      margin-top: 2px;
      font-size: 17px;
      color: var(--pri);
    }

    .location__origin {
      font-style: normal;
      font-size: 11.5px;
      color: var(--muted);
    }

    .attribution {
      overflow: hidden;
      margin: 0 0 10px 25px;
      font-size: 10.5px;
      line-height: 1.4;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: var(--subtle);
    }

    .types {
      list-style: none;
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin: 0;
      padding: 0;
    }

    .types__one {
      padding: 2px 8px;
      font-size: 11.5px;
      font-weight: 600;
      color: var(--ink-secondary);
      background: var(--bg-alt);
      border: 1px solid var(--border);
      border-radius: var(--radius-full);
    }

    .figures dd small {
      font-size: 11px;
      font-weight: 600;
      color: var(--muted);
    }

    /* ── Chat state ── */
    .chat-state {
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

    .chat-state app-icon { flex-shrink: 0; margin-top: 1px; font-size: 17px; }

    .chat-state--available {
      color: #14532D;
      background: var(--success-bg);
    }

    .chat-state--processing,
    .chat-state--locked {
      color: var(--ink-secondary);
      background: var(--bg-alt);
    }

    .chat-state--error {
      color: #7F1D1D;
      background: var(--danger-bg);
    }

    /* ── Narrative ── */
    .narrative {
      margin-top: 12px;
      padding-top: 12px;
      border-top: 1px dashed var(--border);
    }

    .narrative__text {
      margin: 0;
      font-size: 12.5px;
      line-height: 1.55;
      color: var(--ink-secondary);
    }

    .narrative__author {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 5px;
      margin: 6px 0 0;
      font-size: 10.5px;
      color: var(--subtle);
    }

    .narrative__author app-icon { font-size: 13px; }

    .narrative__reason {
      overflow: hidden;
      max-width: 100%;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `,
})
export class ProjectSummary {
  private readonly translate = inject(TranslateService);

  readonly summary = input<ProjectSummaryEntity | null>(null);
  readonly narrative = input<ProjectNarrative | null>(null);
  readonly loadingNarrative = input(false);

  /** Frame the map over the area of the project. */
  readonly fit = output<void>();

  protected readonly chatClass = computed(
    () => STATES[this.summary()?.chat.state ?? 'NO_REPORT'].css,
  );

  protected readonly chatIcon = computed(
    () => STATES[this.summary()?.chat.state ?? 'NO_REPORT'].icon,
  );

  protected number(value: number): string {
    return formatNumber(Number(value.toFixed(2)), this.translate.getCurrentLang());
  }

  protected capitalize(text: string): string {
    return text.charAt(0).toUpperCase() + text.slice(1);
  }
}
