import { Injectable, computed, signal } from '@angular/core';

import { Project } from '../domain/model/project.entity';

/** Where the project is remembered between reloads. */
const STORAGE_KEY = 'geoportal.activeProject';

/**
 * The project being looked at. **One and only one.**
 *
 * <p><strong>Exclusivity is why this exists.</strong> It is not a limitation of
 * the interface: it is what keeps two campaigns from mixing on the map. Two
 * flights of different areas painted at once produce a cloud of points where it
 * cannot be told which mark belongs to which, and —worse— the chat would answer
 * «46 images failed» without it being clear for which project.
 *
 * <p>A correct answer about the wrong project is indistinguishable from a
 * correct answer. So activating one DEACTIVATES the previous one, without
 * exception and without a «compare» mode.
 *
 * <p>A `signal` and not a plain field because half a dozen components depend on
 * it: the selector, the upload zone, the map layer and the chat. With a signal,
 * activating a project readjusts all of them without any of them knowing about
 * the others.
 */
@Injectable({ providedIn: 'root' })
export class ActiveProjectStore {

  private readonly projectSignal = signal<Project | null>(null);

  /** The active project, or `null` if none has been chosen yet. */
  readonly project = this.projectSignal.asReadonly();

  readonly id = computed(() => this.projectSignal()?.id ?? null);
  readonly hasProject = computed(() => this.projectSignal() !== null);

  /**
   * Identifier remembered from the previous session.
   *
   * <p>The ID is kept and not the whole project: its counts change every time
   * something is uploaded, and restoring an old copy would show «0 flights» on a
   * project that already has three. Whoever restores it asks the server again.
   */
  rememberedId(): number | null {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      const id = stored === null ? NaN : Number(stored);
      return Number.isInteger(id) && id > 0 ? id : null;
    } catch {
      // Private mode, blocked storage: start without a project.
      return null;
    }
  }

  /** Activating one deactivates the previous one. There is no way to have two. */
  activate(project: Project): void {
    this.projectSignal.set(project);
    this.remember(String(project.id));
  }

  /** Refreshes the data of the active one without changing project. */
  refresh(project: Project): void {
    if (this.projectSignal()?.id === project.id) {
      this.projectSignal.set(project);
    }
  }

  deactivate(): void {
    this.projectSignal.set(null);
    this.remember(null);
  }

  private remember(value: string | null): void {
    try {
      if (value === null) {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        localStorage.setItem(STORAGE_KEY, value);
      }
    } catch {
      // Not being able to remember the choice does not prevent working with it.
    }
  }
}
