import { Injectable, inject } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';

import { environment } from '../../../environments/environment';
import { EventName } from '../domain/model/chat.entity';

/** An SSE event already decomposed. */
export interface SseEvent {
  readonly name: EventName;
  readonly data: any;
}

/** Client of the chat over Server-Sent Events. */
@Injectable({ providedIn: 'root' })
export class ChatApi {
  private readonly translate = inject(TranslateService);

  /** Opens the conversation and yields events as they arrive. */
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
      // The backend returns the usual error contract when it fails BEFORE the stream starts.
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
        pending += decoder.decode(value, { stream: true });

        // SSE events are separated by a blank line.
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
      // Comments (leading `:`) and everything else are ignored, as the SSE specification says.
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
