import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { errorsInForm } from '../../../../shared/infrastructure/http-errors';
import { ToastStore } from '../../../../shared/application/toast.store';
import { Icon } from '../../../../shared/presentation/components/icon/icon';
import { PendingReport } from '../../../domain/model/project.entity';
import { UPLOAD_LIMIT_MB, fileProblem } from '../../../domain/model/upload-file';
import { ProjectsApi } from '../../../infrastructure/projects-api';
import { ReportPreview } from '../report-preview/report-preview';

/** Uploads the only flight report of a project: choose, review and confirm. */
@Component({
  selector: 'app-report-upload',
  imports: [Icon, ReportPreview, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="hint">{{ (again() ? 'files.report-again' : 'files.report-later') | translate }}</p>
    <label class="btn btn--primary" [class.busy]="reading()">
      <input class="visually-hidden" type="file" accept="application/json,.json"
             [disabled]="reading()" (change)="onPicked($event)" />
      <app-icon [name]="reading() ? 'hourglass_empty' : 'upload_file'" />
      {{ (reading() ? 'files.report-reading' : 'files.report-upload') | translate }}
    </label>
    @if (error(); as message) {
      <p class="error" role="alert">{{ message }}</p>
    }

    @if (pending(); as p) {
      <app-report-preview [preview]="p.preview" [confirming]="confirming()"
                          (confirm)="confirm()" (discard)="pending.set(null)" />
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
  /** The report is registered; the server starts indexing it. */
  readonly registered = output<void>();

  protected readonly reading = signal(false);
  protected readonly confirming = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly pending = signal<PendingReport | null>(null);

  protected onPicked(event: Event): void {
    const field = event.target as HTMLInputElement;
    const file = field.files?.[0];
    field.value = ''; // choosing the same file again must fire the change
    if (!file) {
      return;
    }
    const problem = fileProblem('report', file);
    if (problem) {
      this.error.set(this.translate.instant(
        problem === 'wrong-type' ? 'upload.report-must-be-json' : 'upload.too-large',
        { name: file.name, max: UPLOAD_LIMIT_MB.report }));
      return;
    }
    this.error.set(null);
    this.reading.set(true);
    this.api.previewReport(this.projectId(), file, errorsInForm()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (preview) => {
        this.reading.set(false);
        this.pending.set({ file, preview });
      },
      error: (error: unknown) => {
        this.reading.set(false);
        this.fail(error, 'viewer.report-unreadable');
      },
    });
  }

  protected confirm(): void {
    const pending = this.pending();
    if (!pending) {
      return;
    }
    this.confirming.set(true);
    this.api.upload(this.projectId(), pending.file, null, errorsInForm())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.confirming.set(false);
          this.pending.set(null);
          this.toasts.success(this.translate.instant('viewer.report-confirmed'));
          this.registered.emit();
        },
        error: (error: unknown) => {
          this.confirming.set(false);
          this.pending.set(null);
          this.fail(error, 'viewer.confirm-failed');
        },
      });
  }

  private fail(error: unknown, fallback: string): void {
    this.error.set(this.toasts.errorMessage(error, this.translate.instant(fallback)));
  }
}
