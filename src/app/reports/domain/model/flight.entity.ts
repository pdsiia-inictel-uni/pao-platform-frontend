/** Model of the reports context. */

/** State of the semantic indexing of the report (fragments + embeddings). */
export type IndexStatus = 'PENDING' | 'INDEXING' | 'READY' | 'FAILED';

export interface Flight {
  readonly flightId: number;
  readonly flightCode: string;
  readonly zone: string | null;
  readonly version: string | null;
  readonly capturedOn: string | null;
  /** `null` while the flight has no report. */
  readonly reportId: string | null;
  readonly filename: string | null;
  readonly indexStatus: IndexStatus | null;
  /** The server decides it: report registered AND indexed. */
  readonly chatAvailable: boolean;
  /** Palms of the inventory; `null` if the report did not count them. */
  readonly palms: number | null;
  readonly photos: number;
}

/** Can people chat about the report of this flight? */
export function chatReady(flight: Flight | null | undefined): boolean {
  return !!flight?.chatAvailable;
}

/** Is the server still preparing its chat? */
export function isIndexing(flight: Pick<Flight, 'reportId' | 'indexStatus'>): boolean {
  return flight.reportId !== null && flight.indexStatus !== 'READY' && flight.indexStatus !== 'FAILED';
}

/** One report per project: another is accepted only if the one it has could not be indexed. */
export function canUploadReport(flights: readonly Flight[]): boolean {
  return flights.every((f) => f.reportId === null || f.indexStatus === 'FAILED');
}

/** Properties of each point of the results GeoJSON. */
export interface ImageProperties {
  readonly image_index: number;
  readonly filename: string;
  /** Palms that appear in the photo; the same one appears in several. */
  readonly palms: number | null;
}

/** Detailed state of the report of a flight. */
export interface ReportDetail {
  readonly flightId: number;
  readonly flightCode: string;
  /** `null` when the flight has no report yet. It is NOT an error. */
  readonly reportId: string | null;
  readonly indexStatus: IndexStatus | null;
  readonly chatAvailable: boolean;
  /** What is missing to have a chat, written by the server. */
  readonly chatReason: string | null;
}
