import { HttpContext } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { ERRORS_SHOWN_BY_THE_FORM } from '../../../../identity/infrastructure/auth-api';
import { ToastStore } from '../../../../shared/application/toast.store';
import { Icon } from '../../../../shared/presentation/components/icon/icon';
import { ReportPreview as ReportPreviewEntity } from '../../../domain/model/project.entity';
import { MAX_REPORT_MB, reportFileProblem } from '../../../domain/model/report-file';
import { ProjectsApi } from '../../../infrastructure/projects-api';
import { ReportPreview } from '../report-preview/report-preview';

/** The error is written next to the button: no toast repeats it. */
const IN_PAGE = () => new HttpContext().set(ERRORS_SHOWN_BY_THE_FORM, true);

/** Uploads the only PDF of a project: choose, review and confirm. */
@Component({
  selector: 'app-report-upload',
  imports: [Icon, ReportPreview, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="hint">{{ (again() ? 'files.pdf-again' : 'files.pdf-later') | translate }}</p>
    <label class="btn btn--primary" [class.busy]="reading()">
      <input class="visually-hidden" type="file" accept="application/pdf,.pdf"
             [disabled]="reading()" (change)="onPicked($event)" />
      <app-icon [name]="reading() ? 'hourglass_empty' : 'upload_file'" />
      {{ (reading() ? 'files.pdf-reading' : 'files.pdf-upload') | translate }}
    </label>
    @if (error(); as message) {
      <p class="error" role="alert">{{ message }}</p>
    }

    @if (preview(); as p) {
      <app-report-preview [preview]="p" [pageUrl]="pageUrl" [confirming]="confirming()"
                          (confirm)="confirm()" (discard)="discard()" />
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; align-items: flex-start; gap: 12px; }
    .hint { margin: 0; font-size: var(--texto-sm); color: var(--muted); }
    .error { margin: 0; font-size: var(--texto-sm); color: var(--danger); }
    .btn:focus-within { outline: 2px solid var(--pri); outline-offset: 2px; }
    .busy { opacity: 0.6; cursor: progress; }
  `,
})
export class ReportUpload {
  private readonly api = inject(ProjectsApi);
  private readonly toasts = inject(ToastStore);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  readonly projectId = input.required<number>();
  /** The one it had could not be processed. */
  readonly again = input(false);
  /** The PDF is registered; the server starts reading it. */
  readonly registered = output<void>();

  protected readonly reading = signal(false);
  protected readonly confirming = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly preview = signal<ReportPreviewEntity | null>(null);

  protected readonly pageUrl = (page: number): string => {
    const preview = this.preview();
    return preview ? this.api.previewPageUrl(this.projectId(), preview.token, page) : '';
  };

  protected onPicked(event: Event): void {
    const field = event.target as HTMLInputElement;
    const file = field.files?.[0];
    field.value = ''; // choosing the same file again must fire the change
    if (!file) {
      return;
    }
    const problem = reportFileProblem(file);
    if (problem) {
      this.error.set(this.translate.instant(
        problem === 'not-pdf' ? 'upload.report-must-be-pdf' : 'upload.too-large',
        { name: file.name, max: MAX_REPORT_MB }));
      return;
    }
    this.error.set(null);
    this.reading.set(true);
    this.api.createPreview(this.projectId(), file, IN_PAGE()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (preview) => {
        this.reading.set(false);
        this.preview.set(preview);
      },
      error: (error: unknown) => {
        this.reading.set(false);
        this.fail(error, 'viewer.report-unreadable');
      },
    });
  }

  protected confirm(): void {
    const preview = this.preview();
    if (!preview) {
      return;
    }
    this.confirming.set(true);
    this.api.confirmPreview(this.projectId(), preview.token, IN_PAGE())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.confirming.set(false);
          this.preview.set(null);
          this.toasts.success(this.translate.instant('viewer.report-confirmed'));
          this.registered.emit();
        },
        error: (error: unknown) => {
          this.confirming.set(false);
          this.preview.set(null);
          this.fail(error, 'viewer.confirm-failed');
        },
      });
  }

  protected discard(): void {
    const preview = this.preview();
    this.preview.set(null);
    if (preview) {
      // If it already expired, the server answers 404 and there is nothing else to do.
      this.api.discardPreview(this.projectId(), preview.token)
        .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => undefined });
    }
  }

  private fail(error: unknown, fallback: string): void {
    this.error.set(this.toasts.errorMessage(error, this.translate.instant(fallback)));
  }
}
