/** Accounts of the geoportal. */
export type Role = 'ADMIN' | 'PUBLISHER';

export interface User {
  readonly id: string;
  readonly firstNames: string;
  readonly lastNames: string;
  readonly email: string;
  readonly role: Role;
  /** A temporary password is still in use: it must be changed before working. */
  readonly mustChangePassword: boolean;
}

/** A row of the administrator's list: the account and what it owns. */
export interface UserSummary extends User {
  readonly projects: number;
  readonly publishedProjects: number;
}

export interface Profile {
  readonly firstNames: string;
  readonly lastNames: string;
  readonly email: string;
}

/** Shown ONCE: the server keeps only its hash. */
export interface WithTemporaryPassword {
  readonly user: User;
  readonly temporaryPassword: string;
}

/** Minimum length checked here only to help; the server is the authority. */
export const MIN_PASSWORD_LENGTH = 6;

export function fullName(user: Pick<User, 'firstNames' | 'lastNames'>): string {
  return `${user.firstNames} ${user.lastNames}`;
}

/** «Ana María Ríos» → «AR». */
export function initialsOf(user: Pick<User, 'firstNames' | 'lastNames'>): string {
  const first = user.firstNames.trim().charAt(0);
  const last = user.lastNames.trim().charAt(0);
  return (first + last).toLocaleUpperCase();
}
