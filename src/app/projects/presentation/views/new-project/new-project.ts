import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { HttpContext } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Observable } from 'rxjs';

import { ERRORS_SHOWN_BY_THE_FORM } from '../../../../identity/infrastructure/auth-api';
import { ToastStore } from '../../../../shared/application/toast.store';
import { ConfirmationDialog } from '../../../../shared/presentation/components/confirmation-dialog/confirmation-dialog';
import { Icon } from '../../../../shared/presentation/components/icon/icon';
import { PendingReport } from '../../../domain/model/project.entity';
import { MAX_REPORT_MB, reportFileProblem } from '../../../domain/model/report-file';
import { ProjectsApi } from '../../../infrastructure/projects-api';
import { ReportPreview } from '../../components/report-preview/report-preview';

type Visibility = 'published' | 'draft';
type TaskId = 'create' | 'layer' | 'report' | 'publish';
type TaskState = 'pending' | 'running' | 'done' | 'failed' | 'skipped';

interface Task {
  readonly id: TaskId;
  readonly state: TaskState;
}

/** The page shows every error next to its tasks: no toast repeats it. */
const IN_PAGE = () => new HttpContext().set(ERRORS_SHOWN_BY_THE_FORM, true);

/** The same cap the server applies; here only to say it before uploading. */
const MAX_LAYER_MB = 25;

/** Publishing a project, on its own page. */
@Component({
  selector: 'app-new-project',
  imports: [FormsModule, RouterLink, Icon, ReportPreview, ConfirmationDialog, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './new-project.html',
  styleUrl: './new-project.scss',
})
export class NewProject {
  protected readonly accepted = { layer: '.kml', report: 'application/json,.json' };

  private readonly api = inject(ProjectsApi);
  private readonly toasts = inject(ToastStore);
  private readonly translate = inject(TranslateService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);


  // ── Data ──
  protected name = '';
  protected description = '';
  protected readonly nameError = signal<string | null>(null);
  private readonly nameField = viewChild<ElementRef<HTMLInputElement>>('nameField');

  // ── Files ──
  protected readonly layer = signal<File | null>(null);
  protected readonly report = signal<File | null>(null);
  protected readonly layerError = signal<string | null>(null);
  protected readonly reportError = signal<string | null>(null);
  protected readonly filesError = signal<string | null>(null);
  protected readonly dragging = signal<'layer' | 'report' | null>(null);

  // ── Who sees it, and the tasks ──
  protected readonly visibility = signal<Visibility>('published');

  // ── Running ──
  protected readonly tasks = signal<readonly Task[]>([]);
  protected readonly failure = signal<string | null>(null);
  /** The confirmation window, open between «Publish» and the first request. */
  protected readonly confirming = signal(false);
  protected readonly pending = signal<PendingReport | null>(null);
  protected readonly confirmingReport = signal(false);
  private projectId: number | null = null;

  /** Once the tasks started, the form is no longer edited: it shows what happens. */
  protected readonly started = computed(() => this.tasks().length > 0);

  constructor() {
    queueMicrotask(() => this.nameField()?.nativeElement.focus());
  }

  // ── Files ─────────────────────────────────────────────────────────────────

  protected onPicked(kind: 'layer' | 'report', event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = ''; // choosing the same file again must fire the change
    if (file) {
      this.accept(kind, file);
    }
  }

  protected onDragOver(kind: 'layer' | 'report', event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(kind);
  }

  protected onDrop(kind: 'layer' | 'report', event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(null);
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      this.accept(kind, file);
    }
  }

  protected remove(kind: 'layer' | 'report'): void {
    (kind === 'layer' ? this.layer : this.report).set(null);
  }

  private accept(kind: 'layer' | 'report', file: File): void {
    const error = kind === 'layer' ? this.layerError : this.reportError;
    const max = kind === 'layer' ? MAX_LAYER_MB : MAX_REPORT_MB;
    if (kind === 'layer' ? !file.name.toLowerCase().endsWith('.kml') : reportFileProblem(file) === 'not-json') {
      error.set(this.t(kind === 'layer' ? 'publish.wrong-layer' : 'publish.wrong-report'));
      return;
    }
    if (file.size > max * 1024 * 1024) {
      error.set(this.t('publish.too-big', { size: this.size(file), max }));
      return;
    }
    error.set(null);
    this.filesError.set(null);
    (kind === 'layer' ? this.layer : this.report).set(file);
  }

  protected size(file: File): string {
    const mb = file.size / (1024 * 1024);
    const lang = this.translate.getCurrentLang() || 'es';
    return mb >= 1
      ? `${mb.toLocaleString(lang, { maximumFractionDigits: 1 })} MB`
      : `${Math.max(1, Math.round(file.size / 1024)).toLocaleString(lang)} kB`;
  }

  // ── Running the tasks ─────────────────────────────────────────────────────

  protected submit(): void {
    if (!this.name.trim()) {
      this.nameError.set(this.t('publish.name-required'));
      this.nameField()?.nativeElement.focus();
      return;
    }
    this.nameError.set(null);
    if (!this.layer() && !this.report()) {
      this.filesError.set(this.t('publish.need-file'));
      return;
    }
    this.filesError.set(null);
    this.confirming.set(true);
  }

  /** Confirmed: the tasks run and the form stays locked until they end. */
  protected start(): void {
    this.confirming.set(false);
    const plan: Task[] = [{ id: 'create', state: 'pending' }];
    plan.push({ id: 'layer', state: this.layer() ? 'pending' : 'skipped' });
    plan.push({ id: 'report', state: this.report() ? 'pending' : 'skipped' });
    plan.push({ id: 'publish', state: this.visibility() === 'published' ? 'pending' : 'skipped' });
    this.tasks.set(plan);
    this.failure.set(null);
    this.runNext();
  }

  /** Retries the task that failed, and goes on with the rest. */
  protected retry(): void {
    this.failure.set(null);
    this.tasks.update((list) => list.map((t) => (t.state === 'failed' ? { ...t, state: 'pending' } : t)));
    this.runNext();
  }

  private runNext(): void {
    const task = this.tasks().find((t) => t.state === 'pending');
    if (!task) {
      this.finish();
      return;
    }
    this.mark(task.id, 'running');
    switch (task.id) {
      case 'create': return this.run(task.id, this.api.create({
        name: this.name.trim(), description: this.description.trim() || undefined,
      }, IN_PAGE()), (project) => {
        this.projectId = project.id;
      });
      case 'layer': return this.run(task.id,
        this.api.upload(this.projectId!, null, this.layer(), IN_PAGE()),
        () => undefined);
      case 'report': return this.openReport();
      case 'publish': return this.run(task.id, this.api.publish(this.projectId!, IN_PAGE()), () => undefined);
    }
  }

  private run<T>(id: TaskId, request: Observable<T>, done: (value: T) => void): void {
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (value) => {
        done(value);
        this.mark(id, 'done');
        this.runNext();
      },
      error: (error: unknown) => this.fail(id, error),
    });
  }

  /** The server reads the report and its preview opens: the user decides. */
  private openReport(): void {
    const file = this.report();
    if (!file || this.projectId === null) {
      this.mark('report', 'skipped');
      this.runNext();
      return;
    }
    this.api.previewReport(this.projectId, file, IN_PAGE()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (preview) => this.pending.set({ file, preview }),
      error: (error: unknown) => this.fail('report', error),
    });
  }

  protected confirmReport(): void {
    const pending = this.pending();
    if (!pending || this.projectId === null) {
      return;
    }
    this.confirmingReport.set(true);
    this.api.upload(this.projectId, pending.file, null, IN_PAGE()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.confirmingReport.set(false);
        this.pending.set(null);
        this.mark('report', 'done');
        this.runNext();
      },
      error: (error: unknown) => {
        this.confirmingReport.set(false);
        this.pending.set(null);
        this.fail('report', error);
      },
    });
  }

  /** Not the report that was wanted: the project goes on without it. */
  protected discardReport(): void {
    this.pending.set(null);
    this.mark('report', 'skipped');
    this.runNext();
  }

  private fail(id: TaskId, error: unknown): void {
    this.mark(id, 'failed');
    const step = this.t(`publish.task.${id}`);
    this.failure.set(this.toasts.errorMessage(error, this.t('publish.failed', { step })));
  }

  /** All done: one short message, and the viewer opens on the project. */
  private finish(): void {
    const published = this.tasks().some((t) => t.id === 'publish' && t.state === 'done');
    const name = this.name.trim();
    this.toasts.success(this.t(published ? 'publish.done-published' : 'publish.done-draft', { name }));
    this.openInViewer();
  }

  private mark(id: TaskId, state: TaskState): void {
    this.tasks.update((list) => list.map((t) => (t.id === id ? { ...t, state } : t)));
  }

  // ── After ──────────────────────────────────────────────────────────────────

  protected openInViewer(): void {
    void this.router.navigate(['/viewer'], { queryParams: { project: this.projectId } });
  }

  private t(key: string, params?: Record<string, unknown>): string {
    return this.translate.instant(key, params);
  }
}
