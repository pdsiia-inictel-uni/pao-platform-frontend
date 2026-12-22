import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { Icon } from '../../../../shared/presentation/components/icon/icon';
import { LoadingIndicator } from '../../../../shared/presentation/components/loading-indicator/loading-indicator';
import { SpeciesCount } from '../../../domain/model/palm-inventory';
import { VectorLayer } from '../../../domain/model/project.entity';
import { vectorColor } from '../../../infrastructure/vector-layer.factory';
import { PalmInventoryPanel } from '../palm-inventory-panel/palm-inventory-panel';

/** Layers of the open project, as the server lists them. */
@Component({
  selector: 'app-layer-selector',
  imports: [Icon, LoadingIndicator, TranslatePipe, PalmInventoryPanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="panel-section" [attr.aria-label]="'layers.title' | translate">
      @if (loading()) {
        <app-loading-indicator message="layers.loading" />
      } @else if (vectorLayers().length === 0) {
        <p class="panel-text">{{ 'layers.none' | translate }}</p>
      } @else {
        @if (vectorLayers().length) {
          <div class="vectors">
            <ul class="panel-list">
              @for (v of vectorLayers(); track v.slug) {
                <li>
                  <button
                    type="button"
                    class="panel-row"
                    [class.panel-row--active]="visibleVectors().has(v.slug)"
                    [attr.aria-pressed]="visibleVectors().has(v.slug)"
                    [title]="(visibleVectors().has(v.slug) ? 'layers.hide' : 'layers.show') | translate"
                    (click)="toggleVector.emit(v)"
                  >
                    @if (species(v.slug); as list) {
                      <!-- An inventory has no single colour: one per species. -->
                      <span class="swatch swatch--species" [style.background]="speciesSwatch(list)"></span>
                    } @else {
                      <span class="swatch" [style.border-color]="color(v.slug)"
                            [style.background]="visibleVectors().has(v.slug) ? color(v.slug) : 'transparent'"></span>
                    }
                    <span class="panel-row__text">
                      <span class="panel-row__title">{{ v.title }}</span>
                      <span class="panel-row__meta">
                        @if (species(v.slug)) {
                          <span>{{ 'layers.palms-count' | translate: { count: v.pointCount } }}</span>
                        } @else {
                          <span class="type">KML</span>
                          @if (v.polygonCount) {
                            <span>{{ 'layers.vector-polygons' | translate: { count: v.polygonCount } }}</span>
                          }
                          @if (v.lineCount) {
                            <span>{{ 'layers.vector-lines' | translate: { count: v.lineCount } }}</span>
                          }
                          @if (v.pointCount) {
                            <span>{{ 'layers.vector-points' | translate: { count: v.pointCount } }}</span>
                          }
                        }
                      </span>
                    </span>
                    <app-icon class="panel-row__eye"
                              [name]="visibleVectors().has(v.slug) ? 'visibility' : 'visibility_off'" />
                  </button>

                  <!-- A palm inventory: its legend by species, in its own panel. -->
                  @if (species(v.slug); as list) {
                    <app-palm-inventory-panel
                      [title]="v.title"
                      [species]="list"
                      [hidden]="hiddenSpecies().get(v.slug) ?? noneHidden"
                      (toggleSpecies)="toggleSpecies.emit({ slug: v.slug, species: $event })"
                      (reset)="resetPalms.emit(v.slug)"
                    />
                  }
                </li>
              }
            </ul>
          </div>
        }
      }
    </section>
  `,
  styles: `
    .panel-row__eye { font-size: var(--texto-lg); color: var(--subtle); }
    .panel-row--active .panel-row__eye { color: var(--pri); }

    .type {
      padding: 1px 6px;
      font-size: var(--texto-xs);
      font-weight: var(--peso-seminegrita);
      color: var(--ink-secondary);
      background: var(--bg-alt);
      border-radius: var(--radius-full);
    }

    /* The «·» separator of the panel must not appear after the type label. */
    .panel-row__meta > .type + span::before { content: none; margin-right: 0; }

    /* The colour of the layer on the map: filled while it is visible. */
    .swatch {
      flex-shrink: 0;
      width: 14px;
      height: 14px;
      border: 2.5px solid;
      border-radius: 4px;
      box-shadow: 0 0 0 1px rgba(15, 23, 42, 0.35);
    }

    /* Three species in one square: the layer has one colour per species. */
    .swatch--species { border: 0; }

  `,
})
export class LayerSelector {
  readonly loading = input(false);
  /** Vector layers (KML) of the project, and which ones are on the map. */
  readonly vectorLayers = input<readonly VectorLayer[]>([]);
  readonly visibleVectors = input<ReadonlySet<string>>(new Set());

  /** Palms per species of the visible inventories, and the species turned off. */
  readonly vectorSpecies = input<ReadonlyMap<string, readonly SpeciesCount[]>>(new Map());
  readonly hiddenSpecies = input<ReadonlyMap<string, ReadonlySet<string>>>(new Map());

  /** Shows or hides a vector layer; the others stay as they are. */
  readonly toggleVector = output<VectorLayer>();
  /** Turns a species of an inventory on or off. */
  readonly toggleSpecies = output<{ slug: string; species: string }>();
  /** Every species of an inventory on again. */
  readonly resetPalms = output<string>();

  protected readonly noneHidden: ReadonlySet<string> = new Set();

  protected color(slug: string): string {
    return vectorColor(slug);
  }

  /** Species of a VISIBLE inventory; `null` for any other vector layer. */
  protected species(slug: string): readonly SpeciesCount[] | null {
    return this.visibleVectors().has(slug) ? (this.vectorSpecies().get(slug) ?? null) : null;
  }






  /** The species colours side by side, in the square of the layer. */
  protected speciesSwatch(list: readonly SpeciesCount[]): string {
    const step = 100 / list.length;
    const stops = list.map((s, i) => `${s.color} ${i * step}% ${(i + 1) * step}%`);
    return `linear-gradient(135deg, ${stops.join(', ')})`;
  }
}
