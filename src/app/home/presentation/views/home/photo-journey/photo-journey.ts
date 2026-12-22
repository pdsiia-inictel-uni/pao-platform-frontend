import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { COVER_CROWNS, COVER_PHOTO, coverPhotoSrc, crownColor } from '../cover-crowns';

/** The corner of the cover photo shown three times, in units of the photo. */
const DETAIL = {
  x: COVER_PHOTO.width * 0.5,
  y: COVER_PHOTO.height * 0.52,
  width: COVER_PHOTO.width * 0.5,
  height: COVER_PHOTO.height * 0.48,
};

/** «From the photo to the map»: one corner of the cover photo shown three times, side by side. */
@Component({
  selector: 'app-photo-journey',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './photo-journey.html',
  styleUrl: './photo-journey.scss',
})
export class PhotoJourney {
  protected readonly photo = COVER_PHOTO;
  protected readonly photoSrc = coverPhotoSrc();
  protected readonly colorOf = crownColor;
  protected readonly detail = DETAIL;
  protected readonly detailBox = `${DETAIL.x} ${DETAIL.y} ${DETAIL.width} ${DETAIL.height}`;
  protected readonly steps = ['photo', 'crowns', 'map'] as const;
  /** Every palm is the same point on the map, whatever its crown: so it is here. */
  protected readonly pointRadius = DETAIL.width * 0.022;
  protected readonly detailCrowns = COVER_CROWNS.filter(
    (c) => c.x * COVER_PHOTO.width >= DETAIL.x && c.y * COVER_PHOTO.height >= DETAIL.y,
  );
}
