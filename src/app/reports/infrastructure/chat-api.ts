import { Injectable, inject } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';

import { environment } from '../../../environments/environment';
import { EventName } from '../domain/model/chat.entity';

/** An SSE event already decomposed. */
export interface SseEvent {
  readonly name: EventName;
  readonly data: any;
}

/**
 * Client of the chat over Server-Sent Events.
 *
 * <p><strong>`fetch` and not `HttpClient`.</strong> It is not a matter of style:
 * `HttpClient` delivers the response when it has finished arriving. With it, the
 * user would see half a minute of silence and then the whole text at once —the
 * token by token effect would vanish in the last stretch.
 *
 * <p><strong>`fetch` and not `EventSource` either.</strong> The native SSE API
 * only does GET, and this conversation goes by POST with the question in the
 * body. Putting a 2000 character question in the URL would be worse in every
 * way: length limits, encoding, and the whole question written in the access
 * logs of every intermediate hop.
 *
 * <p>Since it does not go through `HttpClient`, the language interceptor does not
 * see it: `Accept-Language` is set here, so the answer arrives in the language
 * of the interface.
 */
@Injectable({ providedIn: 'root' })
export class ChatApi {
  private readonly translate = inject(TranslateService);

  /**
   * Opens the conversation and yields events as they arrive.
   *
   * <p>The `AbortSignal` is not optional in practice: without it, changing flight
   * or closing the panel would leave the previous stream writing over the state
   * of a conversation that is no longer shown.
   */
  async *converse(
    projectId: number,
    flightId: number,
    question: string,
    sessionId: number | null,
    signal: AbortSignal,
  ): AsyncGenerator<SseEvent> {

    const response = await fetch(
      `${environment.apiUrl}/projects/${projectId}/flights/${flightId}/chat`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
          'Accept-Language': this.translate.getCurrentLang() || 'en',
        },
        body: JSON.stringify({ question, sessionId }),
        signal,
      },
    );

    if (!response.ok || !response.body) {
      // The backend returns the usual error contract when it fails BEFORE the
      // stream starts. Once started it cannot: then the failure arrives as an
      // `error` event, which is what the consumer must expect.
      let message = this.translate.instant('chat.could-not-start');
      try {
        const body = await response.json();
        message = body?.message ?? message;
      } catch {
        // Response without JSON: the generic message stays.
      }
      throw new Error(message);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let pending = '';

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          break;
        }
        // `stream: true` is essential: a multibyte character —any accent— can be
        // split between two network blocks, and without it would be decoded as
        // garbage right in the middle of a word.
        pending += decoder.decode(value, { stream: true });

        // SSE events are separated by a blank line. Only up to the last complete
        // separator is processed; the rest is a half event that the next block
        // will complete.
        let cut: number;
        while ((cut = pending.indexOf('\n\n')) !== -1) {
          const raw = pending.slice(0, cut);
          pending = pending.slice(cut + 2);

          const event = this.decompose(raw);
          if (event) {
            yield event;
          }
        }
      }
    } finally {
      // Releases the connection even if the consumer abandons the generator half
      // way (a `break` in the for-await, or the component being destroyed).
      reader.cancel().catch(() => undefined);
    }
  }

  private decompose(raw: string): SseEvent | null {
    let name: string | null = null;
    const dataLines: string[] = [];

    for (const line of raw.split('\n')) {
      if (line.startsWith('event:')) {
        name = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trimStart());
      }
      // Comments (leading `:`) and everything else are ignored, as the SSE
      // specification says.
    }

    if (!name || dataLines.length === 0) {
      return null;
    }
    try {
      return { name: name as EventName, data: JSON.parse(dataLines.join('\n')) };
    } catch {
      return null;
    }
  }
}
