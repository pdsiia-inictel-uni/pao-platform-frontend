import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { HomeCover } from './home-cover/home-cover';
import { HomeSpecies } from './home-species/home-species';
import { PhotoJourney } from './photo-journey/photo-journey';

/** Home page of the geoportal. */
@Component({
  selector: 'app-home',
  imports: [TranslatePipe, HomeCover, HomeSpecies, PhotoJourney],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class Home {}
