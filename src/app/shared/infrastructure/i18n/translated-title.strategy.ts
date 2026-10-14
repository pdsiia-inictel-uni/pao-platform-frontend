import { Injectable, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';

/**
 * The `title` of every route is a translation key. The window title follows the
 * language: it is written when navigating and again when the language changes.
 */
@Injectable({ providedIn: 'root' })
export class TranslatedTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly translate = inject(TranslateService);
  private key: string | undefined;

  constructor() {
    super();
    this.translate.onLangChange.subscribe(() => this.write());
  }

  override updateTitle(snapshot: RouterStateSnapshot): void {
    this.key = this.buildTitle(snapshot);
    this.write();
  }

  private write(): void {
    if (!this.key) {
      return;
    }
    this.translate.get([this.key, 'app.title']).subscribe((t) =>
      this.title.setTitle(`${t[this.key!]} — ${t['app.title']}`),
    );
  }
}
