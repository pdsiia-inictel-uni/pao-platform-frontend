/** Model of the reports context. */

/** State of the processing of the report of a flight. */
export type ReportStatus = 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED';

/** State of the semantic indexing of the report (fragments + embeddings). */
export type IndexStatus = 'PENDING' | 'INDEXING' | 'READY' | 'FAILED';

/** State of the processing of ONE image of the flight. */
export type ImageStatus = 'OK' | 'FAILED' | 'PENDING';

export interface Flight {
  readonly flightId: number;
  readonly flightCode: string;
  readonly zone: string | null;
  readonly version: string | null;
  readonly capturedOn: string | null;
  readonly reportStatus: ReportStatus | null;
  readonly reportId: string | null;
  readonly indexStatus?: IndexStatus | null;
  /** The server decides it: report extracted AND indexed. */
  readonly chatAvailable?: boolean;
  readonly pageCount?: number | null;
  /** Kind of report: «telepalma-…» (palm inventory) or «tpl-…» (aguajal results). */
  readonly templateVersion?: string | null;
}

/** Is it a palm inventory? It counts palms by species and does not measure aguajal coverage. */
export function isPalmInventory(flight: Flight | null | undefined): boolean {
  return !!flight?.templateVersion?.startsWith('telepalma-');
}

/** Can people chat about the PDF of this flight? */
export function chatReady(flight: Flight | null | undefined): boolean {
  return !!flight && (flight.chatAvailable ?? flight.reportStatus === 'READY');
}

/** One PDF per project: another is accepted only if the one it has could not be processed. */
export function canUploadReport(flights: readonly Flight[]): boolean {
  return flights.every((f) => f.reportStatus === null || f.reportStatus === 'FAILED' || f.indexStatus === 'FAILED');
}

/** Properties of each point of the results GeoJSON. */
export interface ImageProperties {
  readonly image_index: number;
  readonly filename: string;
  readonly status: ImageStatus;
  readonly is_selected: boolean | null;
  /** `null` when the status is not OK. Never 0: they are different things. */
  readonly coverage_pct: number | null;
  readonly area_m2: number | null;
  readonly tree_count: number | null;
}

/** Non fatal warning recorded during the ingestion (already in the interface language). */
export interface ReportWarning {
  readonly code: string;
  readonly message: string;
  readonly detail?: Record<string, unknown>;
}

/** Detailed state of the report of a flight, with its warnings. */
export interface ReportDetail {
  readonly flightId: number;
  readonly flightCode: string;
  /** `null` when the flight has no report yet. It is NOT an error. */
  readonly status: ReportStatus | null;
  readonly reportId?: string;
  readonly errorCode?: string | null;
  readonly errorMessage?: string | null;
  readonly warnings?: readonly ReportWarning[];
  readonly filename?: string;
  readonly pageCount?: number;
  readonly processedAt?: string;
  readonly indexStatus?: IndexStatus | null;
  readonly indexError?: string | null;
  readonly fragmentCount?: number | null;
  readonly chatAvailable?: boolean;
  /** What is missing to have a chat, written by the server. */
  readonly chatReason?: string | null;
}
