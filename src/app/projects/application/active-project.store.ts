import { Injectable, computed, signal } from '@angular/core';

import { Project } from '../domain/model/project.entity';

/** Where the project is remembered between reloads. */
const STORAGE_KEY = 'geoportal.activeProject';

/** The project being looked at. */
@Injectable({ providedIn: 'root' })
export class ActiveProjectStore {

  private readonly projectSignal = signal<Project | null>(null);

  /** The active project, or `null` if none has been chosen yet. */
  readonly project = this.projectSignal.asReadonly();

  readonly id = computed(() => this.projectSignal()?.id ?? null);
  readonly hasProject = computed(() => this.projectSignal() !== null);

  /** Identifier remembered from the previous session. */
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
