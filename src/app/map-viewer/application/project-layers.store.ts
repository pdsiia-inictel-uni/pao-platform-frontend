import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslateService } from '@ngx-translate/core';
import type { Coordinate } from 'ol/coordinate';

import { SpeciesCount, speciesOf } from '../../projects/domain/model/palm-inventory';
import { VectorFeatureProperties, VectorLayer } from '../../projects/domain/model/project.entity';
import { ProjectsApi } from '../../projects/infrastructure/projects-api';
import { ToastStore } from '../../shared/application/toast.store';
import { GeographicPoint, MapService } from '../infrastructure/map.service';

export interface SelectedFeature {
  readonly slug: string;
  readonly layerTitle: string;
  readonly properties: VectorFeatureProperties;
  readonly coordinate: Coordinate;
}

/** KML layers of the open project: which are on the map, their legend and the selected feature. */
@Injectable()
export class ProjectLayersStore {
  private readonly api = inject(ProjectsApi);
  private readonly map = inject(MapService);
  private readonly toasts = inject(ToastStore);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  private projectId: number | null = null;

  readonly layers = signal<readonly VectorLayer[]>([]);
  readonly loading = signal(false);
  readonly visible = signal<ReadonlySet<string>>(new Set());
  /** Palms per species of the visible inventories, by slug. */
  readonly species = signal<ReadonlyMap<string, readonly SpeciesCount[]>>(new Map());
  /** Species turned off in the legend of each inventory, by slug. */
  readonly hiddenSpecies = signal<ReadonlyMap<string, ReadonlySet<string>>>(new Map());
  readonly selected = signal<SelectedFeature | null>(null);

  constructor() {
    this.map.vectorFailed$.pipe(takeUntilDestroyed()).subscribe((slug) => {
      this.visible.update((all) => without(all, slug));
      this.toasts.error(this.translate.instant('viewer.vector-failed'));
    });
    this.map.vectorLoaded$.pipe(takeUntilDestroyed()).subscribe(({ slug, species }) => {
      if (species && this.visible().has(slug)) {
        this.species.update((all) => new Map(all).set(slug, species));
      }
    });
  }

  /** `show` is turned on once listed; `settled` runs when the answer arrives, good or bad. */
  load(projectId: number, { show, settled }: { show?: string; settled?: () => void } = {}): void {
    this.projectId = projectId;
    this.loading.set(this.layers().length === 0);
    const finish = (list: readonly VectorLayer[]) => {
      if (projectId !== this.projectId) {
        return; // another project was opened meanwhile
      }
      this.replace(list, show);
      this.loading.set(false);
      settled?.();
    };
    this.api.getVectorLayers(projectId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: finish, error: () => finish([]) });
  }

  clear(): void {
    this.projectId = null;
    this.closeFeature();
    this.layers.set([]);
    this.loading.set(false);
    this.visible.set(new Set());
    this.species.set(new Map());
    this.hiddenSpecies.set(new Map());
    this.map.unmountVectors();
  }

  toggle(layer: VectorLayer): void {
    if (this.visible().has(layer.slug)) {
      this.hide(layer.slug);
    } else if (this.projectId !== null) {
      this.visible.update((all) => new Set(all).add(layer.slug));
      this.map.mountVector(layer.slug, this.api.vectorFeaturesUrl(this.projectId, layer.slug));
    }
  }

  toggleSpecies({ slug, species }: { slug: string; species: string }): void {
    const current = this.hiddenSpecies().get(slug) ?? new Set<string>();
    const hidden = current.has(species) ? without(current, species) : new Set(current).add(species);
    this.hiddenSpecies.update((all) => new Map(all).set(slug, hidden));
    this.map.setHiddenSpecies(slug, hidden);

    // The open panel would talk about a palm that is no longer on the map.
    const open = this.selected();
    if (open?.slug === slug && hidden.has(speciesOf(open.properties.attributes)?.key ?? '')) {
      this.closeFeature();
    }
  }

  showAllSpecies(slug: string): void {
    this.hiddenSpecies.update((all) => withoutKey(all, slug));
    this.map.setHiddenSpecies(slug, new Set());
  }

  /** @returns `true` if there was a feature of a visible layer at the point. */
  selectAt(point: GeographicPoint): boolean {
    const hit = this.map.vectorAt(point);
    if (!hit) {
      return false;
    }
    const { name, description, attributes } = hit.feature.getProperties();
    this.map.selectVector(hit.feature);
    this.selected.set({
      slug: hit.slug,
      layerTitle: this.layers().find((layer) => layer.slug === hit.slug)?.title ?? '',
      properties: {
        name: typeof name === 'string' ? name : null,
        description: typeof description === 'string' ? description : null,
        attributes: attributes && typeof attributes === 'object' ? attributes : {},
      },
      coordinate: this.map.toViewCoordinate(point),
    });
    return true;
  }

  closeFeature(): void {
    this.selected.set(null);
    this.map.selectVector(null);
  }

  private replace(list: readonly VectorLayer[], show?: string): void {
    this.layers.set(list);
    const listed = new Set(list.map((layer) => layer.slug));
    [...this.visible()].filter((slug) => !listed.has(slug)).forEach((slug) => this.hide(slug));
    const wanted = list.find((layer) => layer.slug === show);
    if (wanted && !this.visible().has(wanted.slug)) {
      this.toggle(wanted);
    }
  }

  private hide(slug: string): void {
    if (this.selected()?.slug === slug) {
      this.closeFeature();
    }
    this.map.unmountVector(slug);
    this.visible.update((all) => without(all, slug));
    this.species.update((all) => withoutKey(all, slug));
    this.hiddenSpecies.update((all) => withoutKey(all, slug));
  }
}

function without(set: ReadonlySet<string>, value: string): ReadonlySet<string> {
  return new Set([...set].filter((item) => item !== value));
}

function withoutKey<V>(map: ReadonlyMap<string, V>, key: string): ReadonlyMap<string, V> {
  return new Map([...map].filter(([k]) => k !== key));
}
