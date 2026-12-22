import { HttpClient, HttpContext, HttpContextToken } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { environment } from '../../../environments/environment';
import { Profile, User, UserSummary, WithTemporaryPassword } from '../domain/model/user.entity';

export const ERRORS_SHOWN_BY_THE_FORM = new HttpContextToken<boolean>(() => false);

const inForm = () => ({ context: new HttpContext().set(ERRORS_SHOWN_BY_THE_FORM, true) });

/** Session and own account. */
@Injectable({ providedIn: 'root' })
export class AuthApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/auth`;

  /** The signed-in user, or null for a visitor (204). */
  me(): Observable<User | null> {
    return this.http.get<User | null>(`${this.base}/me`, { observe: 'response' })
      .pipe(map((r) => (r.status === 204 ? null : r.body)));
  }

  signIn(email: string, password: string): Observable<User> {
    return this.http.post<User>(`${this.base}/session`, { email, password }, inForm());
  }

  signOut(): Observable<void> {
    return this.http.delete<void>(`${this.base}/session`);
  }

  updateProfile(profile: Profile): Observable<User> {
    return this.http.put<User>(`${this.base}/me`, profile, inForm());
  }

  changePassword(currentPassword: string, newPassword: string): Observable<User> {
    return this.http.put<User>(`${this.base}/me/password`, { currentPassword, newPassword },
                               inForm());
  }
}

/** Administration of the publishers. Only the administrator gets answers here. */
@Injectable({ providedIn: 'root' })
export class UsersApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/users`;

  getAll(): Observable<UserSummary[]> {
    return this.http.get<UserSummary[]>(this.base);
  }

  create(profile: Profile): Observable<WithTemporaryPassword> {
    return this.http.post<WithTemporaryPassword>(this.base, profile, inForm());
  }

  resetPassword(id: string): Observable<WithTemporaryPassword> {
    return this.http.post<WithTemporaryPassword>(
      `${this.base}/${encodeURIComponent(id)}/password-reset`, {});
  }

  /** Irreversible: the publisher and every project they own. */
  delete(id: string, confirmEmail: string): Observable<{ projects: number }> {
    return this.http.delete<{ projects: number }>(`${this.base}/${encodeURIComponent(id)}`,
                                                  { body: { confirmEmail }, ...inForm() });
  }
}
