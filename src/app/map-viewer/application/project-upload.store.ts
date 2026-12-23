import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslateService } from '@ngx-translate/core';
import { Subject } from 'rxjs';

import { PendingReport, ProjectUpload } from '../../projects/domain/model/project.entity';
import { UPLOAD_LIMIT_MB, fileProblem } from '../../projects/domain/model/upload-file';
import { ProjectsApi } from '../../projects/infrastructure/projects-api';
import { ToastStore } from '../../shared/application/toast.store';
import { HANDLED_BY_THE_COMPONENT } from '../../shared/infrastructure/http-errors';

/** Uploads to the open project. A report is always reviewed before it is registered. */
@Injectable()
export class ProjectUploadStore {
  private readonly api = inject(ProjectsApi);
  private readonly toasts = inject(ToastStore);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly uploadedSubject = new Subject<ProjectUpload>();

  readonly uploaded$ = this.uploadedSubject.asObservable();

  readonly uploading = signal(false);
  readonly confirming = signal(false);
  /** Report already read by the server, waiting for the user to confirm it. */
  readonly pending = signal<PendingReport | null>(null);

  uploadLayer(projectId: number, layer: File): void {
    this.uploading.set(true);
    this.api.upload(projectId, null, layer)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.uploading.set(false);
          this.finish(result);
        },
        error: (error: unknown) => {
          this.uploading.set(false);
          this.notifyRejection(error, 'viewer.upload-failed');
        },
      });
  }

  previewReport(projectId: number, file: File): void {
    const problem = fileProblem('report', file);
    if (problem) {
      const key = problem === 'wrong-type' ? 'upload.report-must-be-json' : 'upload.too-large';
      this.toasts.error(this.translate.instant(key, { name: file.name, max: UPLOAD_LIMIT_MB.report }));
      return;
    }
    this.uploading.set(true);
    this.api.previewReport(projectId, file)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (preview) => {
          this.uploading.set(false);
          this.pending.set({ file, preview });
        },
        error: (error: unknown) => {
          this.uploading.set(false);
          this.notifyRejection(error, 'viewer.report-unreadable');
        },
      });
  }

  confirmReport(projectId: number): void {
    const pending = this.pending();
    if (!pending) {
      return;
    }
    this.confirming.set(true);
    this.api.upload(projectId, pending.file, null)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.confirming.set(false);
          this.pending.set(null);
          this.finish(result);
          this.toasts.info(this.translate.instant('viewer.report-confirmed'));
        },
        error: (error: unknown) => {
          this.confirming.set(false);
          this.notifyRejection(error, 'viewer.confirm-failed');
        },
      });
  }

  private finish(result: ProjectUpload): void {
    result.notes.forEach((note) => this.toasts.info(note));
    this.uploadedSubject.next(result);
  }

  /** The other failures were already notified by the interceptor. */
  private notifyRejection(error: unknown, fallbackKey: string): void {
    if (HANDLED_BY_THE_COMPONENT.has((error as { status?: number })?.status ?? 0)) {
      this.toasts.error(this.toasts.errorMessage(error, this.translate.instant(fallbackKey)));
    }
  }
}
