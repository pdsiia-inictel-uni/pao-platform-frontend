import { Injectable, inject, signal } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';

export type ToastKind = 'success' | 'error' | 'info' | 'warning';

export interface Toast {
  id: number;
  kind: ToastKind;
  message: string;
}

/**
 * Global visual notifications (instead of `alert()`).
 *
 * <p>`errorMessage()` is coupled to the error contract of the backend
 * —{@code {message, details[]}}—, whose `message` already arrives in the language
 * of the interface (the request carries `Accept-Language`).
 */
@Injectable({ providedIn: 'root' })
export class ToastStore {
  private readonly translate = inject(TranslateService);
  private seq = 0;
  readonly toasts = signal<Toast[]>([]);

  success(message: string): void {
    this.push('success', message);
  }

  info(message: string): void {
    this.push('info', message);
  }

  warning(message: string): void {
    this.push('warning', message, 5000);
  }

  error(message: string): void {
    this.push('error', message, 6500);
  }

  /** Extracts a readable message from the error format of the backend. */
  errorMessage(err: unknown, fallback: string): string {
    const e = err as { status?: number; error?: { message?: string; details?: string[] } | string };

    if (e?.status === 0) {
      return this.translate.instant('errors.no-connection');
    }

    const body = e?.error;
    if (body && typeof body === 'object') {
      if (Array.isArray(body.details) && body.details.length > 0) {
        return body.details.join(' · ');
      }
      if (body.message) {
        return body.message;
      }
    }
    if (typeof body === 'string' && body.length > 0) {
      return body;
    }
    return fallback;
  }

  close(id: number): void {
    this.toasts.update((list) => list.filter((t) => t.id !== id));
  }

  private push(kind: ToastKind, message: string, durationMs = 4000): void {
    const id = ++this.seq;
    this.toasts.update((list) => [...list, { id, kind, message }]);
    setTimeout(() => this.close(id), durationMs);
  }
}
