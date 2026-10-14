/**
 * Visual identity of a project: the same avatar on the home page and in the
 * viewer panel, so a project is recognized the same in both.
 */

/**
 * «Aguajales de Parinari» → «AP». Short words («de», «la») are skipped unless
 * they carry a digit; if nothing is left, the first words are used.
 */
export function initials(name: string): string {
  const words = name.split(/\s+/).filter((w) => w.length > 2 || /\d/.test(w));
  const source = words.length ? words : name.split(/\s+/);
  return source.slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('') || '·';
}

/** Stable colour per project: the same project is always recognized by its colour. */
export function tone(id: number): string {
  return `avatar--${Math.abs(id) % 6}`;
}
