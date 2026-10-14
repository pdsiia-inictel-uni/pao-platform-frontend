/**
 * Model of the reports context.
 *
 * <p>It mirrors the contract of the backend: the same names, so there is no
 * second vocabulary for the same things.
 */

/** State of the processing of the report of a flight. */
export type ReportStatus = 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED';

/**
 * State of the semantic indexing of the report (fragments + embeddings).
 *
 * <p>Separate from the extraction one: a report can be extracted (READY) and
 * still being indexed. The chat about the PDF requires both.
 */
export type IndexStatus = 'PENDING' | 'INDEXING' | 'READY' | 'FAILED';

/** State of the processing of ONE image of the flight. */
export type ImageStatus = 'OK' | 'FAILED' | 'PENDING';

export interface Flight {
  readonly flightId: number;
  readonly flightCode: string;
  readonly zone: string | null;
  readonly version: string | null;
  readonly capturedOn: string | null;
  /**
   * `null` means «this flight has no report yet», and it is NOT an error: it is
   * the normal state of a newly created flight. The viewer shows it as «no
   * report» instead of hiding it.
   */
  readonly reportStatus: ReportStatus | null;
  readonly reportId: string | null;
  readonly indexStatus?: IndexStatus | null;
  /** The server decides it: report extracted AND indexed. */
  readonly chatAvailable?: boolean;
  readonly pageCount?: number | null;
}

/** Can people chat about the PDF of this flight? */
export function chatReady(flight: Flight | null | undefined): boolean {
  return !!flight && (flight.chatAvailable ?? flight.reportStatus === 'READY');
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

/**
 * Detailed state of the report of a flight, with its warnings.
 *
 * <p>Different from `ReportStatus`, which is only the label of the state. This
 * one also brings the ingestion warnings, which are what allows warning the user
 * that they uploaded the report of the wrong flight.
 */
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

/** Severity of a consistency finding. */
export type Severity = 'OK' | 'WARNING' | 'SEVERE';

export interface Finding {
  readonly code: string;
  readonly severity: Severity;
  readonly message: string;
}

/**
 * Consistency between what the report declares and the layer actually published.
 *
 * <p>The three things are returned —what is declared, what is published and the
 * findings— and not just the verdict: a notice saying «they do not match»
 * without showing what was compared forces people to believe it without being
 * able to check it.
 */
export interface Validation {
  readonly flightId: number;
  readonly flightCode: string | null;
  readonly declared: Record<string, string>;
  readonly published: readonly { slug: string; title: string }[];
  readonly findings: readonly Finding[];
}
