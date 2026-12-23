import { describe, expect, it } from 'vitest';
import { UPLOAD_LIMIT_MB, UploadKind, fileProblem } from './upload-file';

describe('fileProblem', () => {
  it.each<[UploadKind, string]>([['report', 'datos_vuelo.json'], ['layer', 'palmeras.kml']])(
    'accepts a %s up to its limit, whatever the case of its extension', (kind, name) => {
      const limit = UPLOAD_LIMIT_MB[kind] * 1024 * 1024;
      expect(fileProblem(kind, { name: name.toUpperCase(), size: limit })).toBeNull();
      expect(fileProblem(kind, { name, size: limit + 1 })).toBe('too-big');
    });

  it('rejects the other file, and any other format', () => {
    expect(fileProblem('report', { name: 'palmeras.kml', size: 1000 })).toBe('wrong-type');
    expect(fileProblem('layer', { name: 'datos_vuelo.json', size: 1000 })).toBe('wrong-type');
    expect(fileProblem('layer', { name: 'palmeras.kmz', size: 1000 })).toBe('wrong-type');
  });
});
