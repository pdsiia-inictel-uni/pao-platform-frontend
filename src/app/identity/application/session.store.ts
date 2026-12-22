import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, firstValueFrom, of, tap } from 'rxjs';

import { Profile, User } from '../domain/model/user.entity';
import { AuthApi } from '../infrastructure/auth-api';

/** Who is using the geoportal right now. */
@Injectable({ providedIn: 'root' })
export class SessionStore {
  private readonly api = inject(AuthApi);

  readonly user = signal<User | null>(null);
  /** The first answer of the server arrived: the guards can decide. */
  readonly loaded = signal(false);

  readonly signedIn = computed(() => this.user() !== null);
  readonly isAdmin = computed(() => this.user()?.role === 'ADMIN');
  readonly mustChangePassword = computed(() => this.user()?.mustChangePassword ?? false);
  /** Can create projects and upload: signed in, temporary password already replaced. */
  readonly canPublish = computed(() => !!this.user() && !this.user()!.mustChangePassword);

  /** On start: a reload of the page keeps the session (the cookie survives). */
  load(): Promise<void> {
    return firstValueFrom(this.api.me().pipe(
      tap((user) => this.user.set(user)),
      catchError(() => of(null)),
    )).then(() => this.loaded.set(true));
  }

  signIn(email: string, password: string): Observable<User> {
    return this.api.signIn(email, password).pipe(tap((user) => this.user.set(user)));
  }

  signOut(): Observable<void> {
    return this.api.signOut().pipe(
      catchError(() => of(undefined)),
      tap(() => this.user.set(null)),
    );
  }

  updateProfile(profile: Profile): Observable<User> {
    return this.api.updateProfile(profile).pipe(tap((user) => this.user.set(user)));
  }

  changePassword(current: string, next: string): Observable<User> {
    return this.api.changePassword(current, next).pipe(tap((user) => this.user.set(user)));
  }

  /** The server stopped recognizing the session (expired, password reset…). */
  expire(): void {
    this.user.set(null);
  }
}
