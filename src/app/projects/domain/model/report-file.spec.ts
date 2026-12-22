import { describe, expect, it } from 'vitest';
import { MAX_REPORT_MB, reportFileProblem } from './report-file';

const LIMIT = MAX_REPORT_MB * 1024 * 1024;

describe('reportFileProblem', () => {
  it('accepts a JSON up to the limit, whatever the case of its extension', () => {
    expect(reportFileProblem({ name: 'datos_vuelo.json', size: 1000 })).toBeNull();
    expect(reportFileProblem({ name: 'DATOS_VUELO.JSON', size: LIMIT })).toBeNull();
  });

  it('rejects other files and those over the limit', () => {
    expect(reportFileProblem({ name: 'palmeras.kml', size: 1000 })).toBe('not-json');
    expect(reportFileProblem({ name: 'datos_vuelo.json', size: LIMIT + 1 })).toBe('too-big');
  });
});
