import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { PALM_SPECIES } from '../../../../../projects/domain/model/palm-inventory';

/** The three palms of the study, one beside the other. */
@Component({
  selector: 'app-home-species',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul class="species">
      @for (s of species; track s.key) {
        <li class="plate" [style.--tone]="s.color">
          <span class="plate__crown" aria-hidden="true"></span>
          <h3 class="plate__name">{{ s.label }}</h3>
          <p class="plate__latin" lang="la">{{ s.scientific }}</p>
          <p class="plate__seen">{{ 'home.species.' + s.key + '.crown' | translate }}</p>
          <p class="plate__text">{{ 'home.species.' + s.key + '.text' | translate }}</p>
        </li>
      }
    </ul>
  `,
  styles: `
    :host { display: block; }

    .species {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 40px;
      list-style: none;
    }

    .plate { padding-top: 20px; border-top: 3px solid var(--tone); }

    .plate__crown {
      display: block;
      width: 56px;
      height: 56px;
      margin-bottom: 18px;
      border: 5px solid var(--tone);
      border-radius: 50%;
      box-shadow: 0 0 0 3px #fff, 0 0 0 4px var(--border);
    }

    .plate__name { font-size: var(--texto-xl); }
    /* Scientific names go in italics: the botanical convention, not a decoration. */
    .plate__latin { margin-top: 2px; font-style: italic; color: var(--muted); }

    .plate__seen {
      margin-top: 16px;
      font-size: var(--texto-sm);
      font-weight: var(--peso-seminegrita);
      color: var(--ink);
    }

    .plate__text { margin-top: 6px; max-width: 40ch; }

    @media (max-width: 1023.98px) {
      .species { grid-template-columns: minmax(0, 1fr); gap: 28px; }
      .plate {
        display: grid;
        grid-template-columns: 56px minmax(0, 1fr);
        column-gap: 18px;
      }
      .plate__crown { grid-row: span 4; margin-bottom: 0; }
      .plate__text { max-width: 60ch; }
    }
  `,
})
export class HomeSpecies {
  protected readonly species = PALM_SPECIES;
}
