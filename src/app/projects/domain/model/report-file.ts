/** The same cap the server applies; here only to say it before uploading. */
export const MAX_REPORT_MB = 25;

export type ReportFileProblem = 'not-pdf' | 'too-big';

/** What is wrong with the chosen file, or `null` if it can be sent. The server checks it again. */
export function reportFileProblem(file: { readonly name: string; readonly size: number }): ReportFileProblem | null {
  if (!file.name.toLowerCase().endsWith('.pdf')) {
    return 'not-pdf';
  }
  return file.size > MAX_REPORT_MB * 1024 * 1024 ? 'too-big' : null;
}
