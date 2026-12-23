import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { PALM_SPECIES } from '../../../../../projects/domain/model/palm-inventory';
import { COVER_CROWNS, COVER_PHOTO, CoverCrown, CoverSpecies, coverPhotoSrc, crownColor } from '../cover-crowns';

@Component({
  selector: 'app-home-cover',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home-cover.html',
  styleUrl: './home-cover.scss',
})
export class HomeCover {
  protected readonly crowns = COVER_CROWNS;
  protected readonly photo = COVER_PHOTO;
  protected readonly photoSrc = coverPhotoSrc();
  protected readonly colorOf = crownColor;

  protected readonly coverSpecies = PALM_SPECIES
    .map((s) => ({ ...s, count: COVER_CROWNS.filter((c) => c.species === s.key).length }))
    .filter((s) => s.count > 0);

  protected readonly focus = signal<CoverSpecies | null>(null);

  protected readonly inspected = signal<CoverCrown | null>(null);

  protected nameOf(crown: CoverCrown): string {
    return PALM_SPECIES.find((s) => s.key === crown.species)?.label ?? crown.species;
  }

  protected percent(crown: CoverCrown): number {
    return Math.round(crown.confidence * 100);
  }

  protected toggleFocus(key: string): void {
    this.focus.update((now) => (now === key ? null : (key as CoverSpecies)));
  }
}
