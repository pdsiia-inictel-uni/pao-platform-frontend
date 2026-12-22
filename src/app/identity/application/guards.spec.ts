import { describe, expect, it } from 'vitest';

import { fullName, initialsOf } from '../domain/model/user.entity';
import { safeNext } from './guards';

describe('after signing in', () => {
  it('returns to a page of the geoportal', () => {
    expect(safeNext('/viewer?project=2')).toBe('/viewer?project=2');
    expect(safeNext('/users')).toBe('/users');
  });

  it('never leaves the site nor loops on the sign-in page', () => {
    expect(safeNext('https://evil.example/x')).toBe('/viewer');
    expect(safeNext('//evil.example')).toBe('/viewer');
    expect(safeNext('/sign-in?next=/users')).toBe('/viewer');
    expect(safeNext(undefined)).toBe('/viewer');
  });
});

describe('names of a user', () => {
  const ana = { firstNames: 'Ana María', lastNames: 'ríos Paredes' };

  it('joins names and takes one initial of each part', () => {
    expect(fullName(ana)).toBe('Ana María ríos Paredes');
    expect(initialsOf(ana)).toBe('AR');
  });
});
