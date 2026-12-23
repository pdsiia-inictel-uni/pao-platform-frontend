export type UploadKind = 'layer' | 'report';
export type FileProblem = 'wrong-type' | 'too-big';

/** The same caps the server applies; here only to say it before uploading. */
export const UPLOAD_LIMIT_MB: Readonly<Record<UploadKind, number>> = { layer: 25, report: 5 };

const EXTENSION: Readonly<Record<UploadKind, string>> = { layer: '.kml', report: '.json' };

/** What is wrong with the chosen file, or `null` if it can be sent. The server checks it again. */
export function fileProblem(kind: UploadKind,
                            file: { readonly name: string; readonly size: number }): FileProblem | null {
  if (!file.name.toLowerCase().endsWith(EXTENSION[kind])) {
    return 'wrong-type';
  }
  return file.size > UPLOAD_LIMIT_MB[kind] * 1024 * 1024 ? 'too-big' : null;
}
