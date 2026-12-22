import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { formatNumber } from '../../../../shared/infrastructure/i18n/formatting';
import { confidenceLevel, palmFacts } from '../../../domain/model/palm-inventory';
import { Icon } from '../../../../shared/presentation/components/icon/icon';
import { VectorFeatureProperties } from '../../../domain/model/project.entity';
import { vectorColor } from '../../../infrastructure/vector-layer.factory';

/** A feature of a vector layer (KML), anchored to the point clicked. */
@Component({
  selector: 'app-vector-feature-panel',
  imports: [Icon, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (palm(); as p) {
      <!-- A palm of a Telepalma inventory: its data with their meaning. -->
      <article class="panel panel--palm" [style.--species]="p.species.color">
        <header class="panel__header">
          <span class="panel__dot"></span>
          <div class="panel__identity">
            <h3 class="panel__title">
              {{ p.species.label }}
              @if (p.id) {
                <span class="panel__id">#{{ p.id }}</span>
              }
            </h3>
            <p class="panel__scientific">{{ p.species.scientific }}</p>
          </div>
          <button type="button" class="panel__close" (click)="close.emit()"
                  [attr.aria-label]="'feature.close' | translate">
            <app-icon name="close" />
          </button>
        </header>

        @if (p.confidence !== null) {
          <div class="confidence" [attr.data-level]="level()">
            <div class="confidence__head">
              <span>{{ 'feature.palm.confidence' | translate }}</span>
              <strong>{{ percent(p.confidence) }}</strong>
            </div>
            <div class="confidence__track" role="meter" aria-valuemin="0" aria-valuemax="100"
                 [attr.aria-valuenow]="round(p.confidence * 100)"
                 [attr.aria-label]="'feature.palm.confidence' | translate">
              <span [style.width.%]="p.confidence * 100"></span>
            </div>
            <p class="confidence__note">{{ 'feature.palm.level.' + level() | translate }}</p>
          </div>
        }

        <dl class="facts">
          @if (p.crownDiameterM !== null) {
            <div><dt>{{ 'feature.palm.crown' | translate }}</dt>
                 <dd>{{ number(p.crownDiameterM, 1) }} m</dd></div>
          }
          @if (p.views !== null) {
            <div><dt>{{ 'feature.palm.views' | translate }}</dt>
                 <dd>{{ 'feature.palm.views-value' | translate: { count: p.views } }}</dd></div>
          }
          @if (p.agreement !== null) {
            <div><dt>{{ 'feature.palm.agreement' | translate }}</dt>
                 <dd>{{ percent(p.agreement) }}</dd></div>
          }
          <!-- One row each: in Spanish the decimal comma would blur «lat, lon». -->
          @if (p.lat !== null && p.lon !== null) {
            <div><dt>{{ 'feature.palm.lat' | translate }}</dt>
                 <dd class="facts__coords">{{ number(p.lat, 6) }}°</dd></div>
            <div><dt>{{ 'feature.palm.lon' | translate }}</dt>
                 <dd class="facts__coords">{{ number(p.lon, 6) }}°</dd></div>
          }
        </dl>

        <p class="panel__layer panel__layer--foot" [title]="layerTitle()">
          {{ 'feature.palm.source' | translate: { title: layerTitle() } }}
        </p>
      </article>
    } @else {
      <article class="panel">
        <header class="panel__header">
          <span class="panel__swatch" [style.background]="color()"></span>
          <div class="panel__identity">
            <h3 class="panel__title">{{ data().name ?? ('feature.untitled' | translate) }}</h3>
            <p class="panel__layer" [title]="layerTitle()">{{ layerTitle() }}</p>
          </div>
          <button type="button" class="panel__close" (click)="close.emit()"
                  [attr.aria-label]="'feature.close' | translate">
            <app-icon name="close" />
          </button>
        </header>

        @if (data().description; as description) {
          <p class="panel__description">{{ description }}</p>
        }

        @if (attributes().length) {
          <dl class="panel__attributes" [attr.aria-label]="'feature.attributes' | translate">
            @for (a of attributes(); track a.key) {
              <div>
                <dt [title]="a.key">{{ a.key }}</dt>
                <dd>{{ a.value || '—' }}</dd>
              </div>
            }
          </dl>
        }
      </article>
    }
  `,
  styles: `
    /* A block of its own: the map measures it to bring it whole on screen. */
    :host { display: block; }

    .panel {
      min-width: 15rem; max-width: 20rem; max-height: 22rem; overflow: auto;
      background: var(--card); color: var(--ink);
      border: 1px solid var(--border); border-radius: var(--radius-sm);
      box-shadow: var(--shadow-xl);
      padding: .7rem .8rem; font-size: var(--texto-sm);
    }

    .panel__header { display: flex; align-items: flex-start; gap: .5rem; }
    .panel__swatch { flex: 0 0 auto; width: .8rem; height: .8rem; border-radius: 3px;
                     margin-top: .2rem; border: 1px solid rgba(15, 23, 42, .5); }
    .panel__identity { flex: 1 1 auto; min-width: 0; }
    .panel__title { margin: 0; font-size: var(--texto-base); font-weight: var(--peso-seminegrita); overflow-wrap: anywhere; }
    .panel__layer { margin: .1rem 0 0; font-size: var(--texto-xs); opacity: .7;
                    overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

    .panel__close { flex: 0 0 auto; background: transparent; border: 0; cursor: pointer;
                    color: inherit; opacity: .6; padding: .1rem; line-height: 0;
                    font-size: var(--texto-lg); }
    .panel__close:hover { opacity: 1; }

    /* pre-line: the server turns the paragraphs of the HTML into line breaks. */
    .panel__description { margin: .55rem 0 0; line-height: 1.45; white-space: pre-line;
                          overflow-wrap: anywhere; color: var(--ink-secondary); }

    .panel__attributes { display: grid; gap: .25rem; margin: .6rem 0 0; padding-top: .5rem;
                         border-top: 1px dashed var(--border); }
    .panel__attributes div { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
                             gap: .5rem; }
    .panel__attributes dt { overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
                            color: var(--muted); }
    .panel__attributes dd { margin: 0; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }

    /* ── Palm of an inventory ── */
    .panel--palm { border-top: 3px solid var(--species); min-width: 16rem; }
    .panel__dot { flex: 0 0 auto; width: .85rem; height: .85rem; margin-top: .2rem; border-radius: 50%;
                  background: var(--species); box-shadow: 0 0 0 2px #fff, 0 0 0 3px rgba(15, 23, 42, .3); }
    .panel__id { margin-left: .25rem; font-weight: var(--peso-medio); font-size: var(--texto-xs); color: var(--muted);
                 font-variant-numeric: tabular-nums; }
    .panel__scientific { margin: .1rem 0 0; font-size: var(--texto-xs); font-style: italic; color: var(--muted); }

    .confidence { margin-top: .7rem; }
    .confidence__head { display: flex; justify-content: space-between; align-items: baseline;
                        font-size: var(--texto-xs); color: var(--muted); }
    .confidence__head strong { font-size: var(--texto-base); color: var(--ink); font-variant-numeric: tabular-nums; }
    .confidence__track { height: 6px; margin-top: .3rem; border-radius: 3px; background: var(--border);
                         overflow: hidden; }
    .confidence__track > span { display: block; height: 100%; border-radius: 3px; background: var(--species); }
    .confidence__note { margin: .3rem 0 0; font-size: var(--texto-xs); line-height: 1.4; color: var(--muted); }
    .confidence[data-level='low'] .confidence__note { color: var(--warning); }

    .facts { display: grid; gap: .3rem; margin: .7rem 0 0; padding-top: .55rem;
             border-top: 1px dashed var(--border); }
    .facts div { display: flex; justify-content: space-between; gap: .75rem; }
    .facts dt { color: var(--muted); }
    .facts dd { margin: 0; font-weight: var(--peso-seminegrita); text-align: right; font-variant-numeric: tabular-nums; }
    .facts__coords { font-weight: var(--peso-medio) !important; font-size: var(--texto-xs); }

    .panel__layer--foot { margin-top: .6rem; padding-top: .45rem; border-top: 1px solid var(--border); }
  `,
})
export class VectorFeaturePanel {
  private readonly translate = inject(TranslateService);
  readonly data = input.required<VectorFeatureProperties>();
  readonly slug = input.required<string>();
  readonly layerTitle = input('');

  readonly close = output<void>();

  protected readonly color = computed(() => vectorColor(this.slug()));

  /** The palm, if the feature belongs to a Telepalma inventory. */
  protected readonly palm = computed(() => palmFacts(this.data().attributes));

  protected readonly level = computed(() => {
    const confidence = this.palm()?.confidence;
    return confidence === null || confidence === undefined ? 'low' : confidenceLevel(confidence);
  });

  protected number(value: number, digits: number): string {
    return formatNumber(value, this.translate.getCurrentLang(), digits);
  }

  protected percent(value: number): string {
    return `${formatNumber(Math.round(value * 100), this.translate.getCurrentLang())} %`;
  }

  protected round(value: number): number {
    return Math.round(value);
  }

  protected readonly attributes = computed(() =>
    Object.entries(this.data().attributes ?? {}).map(([key, value]) => ({ key, value })),
  );
}
