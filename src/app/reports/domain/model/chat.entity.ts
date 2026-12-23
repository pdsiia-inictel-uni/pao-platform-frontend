export type EventName = 'session' | 'sources' | 'result' | 'done' | 'error';

/** A fragment of the report retrieved by the semantic search and cited as [F1], [F2]… */
export interface ChatSource {
  readonly ref: string;
  /** FLIGHT | PHOTOS | INVENTORY | METHOD | IMAGE */
  readonly kind: string;
  readonly title: string;
  readonly imageIndex: number | null;
  /** 1 = identical to the question. */
  readonly similarity: number;
  readonly excerpt: string;
  readonly lat: number | null;
  readonly lon: number | null;
}

export interface ResultEvent {
  /** Already checked by the backend: no draft of the model is ever received. */
  readonly answer: string;
  /** `false` if the text of the model did not pass the checks and the literal passages are given. */
  readonly verified: boolean;
  readonly fallbackReason: string | null;
  /** `SEMANTIC`: answer with fragments of the report; `NO_CONTEXT`: the report does not cover it. */
  readonly sourceType: 'SEMANTIC' | 'NO_CONTEXT';
  /** Fragments of the report the answer relies on. */
  readonly sources?: readonly ChatSource[];
  readonly data: unknown;
  readonly latencyMs: number;
}

export interface Turn {
  readonly id: number;
  readonly role: 'user' | 'assistant';
  text: string;
  result?: ResultEvent;
  /** `true` until the checked answer arrives. */
  inProgress?: boolean;
  error?: string;
}

/** Coordinate the map can use to fly to the point. */
export interface AnswerPoint {
  readonly lat: number;
  readonly lon: number;
  readonly imageIndex: number;
}

export function pointOf(result: ResultEvent | undefined): AnswerPoint | null {
  if (!result || !Array.isArray(result.data) || result.data.length === 0) {
    return null;
  }
  const row = result.data[0] as Record<string, unknown>;
  const lat = Number(row['lat']);
  const lon = Number(row['lon']);
  const index = Number(row['image_index']);

  if (!Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(index)) {
    return null;
  }
  return { lat, lon, imageIndex: index };
}
