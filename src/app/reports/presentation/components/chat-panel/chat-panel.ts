import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { environment } from '../../../../../environments/environment';
import { formatDate } from '../../../../shared/infrastructure/i18n/formatting';
import { Icon } from '../../../../shared/presentation/components/icon/icon';
import { AnswerPoint, ChatSource, ResultEvent, Turn, pointOf } from '../../../domain/model/chat.entity';
import { Flight, chatReady } from '../../../domain/model/flight.entity';
import { ChatApi } from '../../../infrastructure/chat-api';

/**
 * Chat about a flight, as a floating card over the map.
 *
 * <p><strong>Why floating and not a third column.</strong> As a card anchored at
 * the bottom right, the chat takes room only while it is used and the map —the
 * context of what is asked— stays whole behind it.
 *
 * <p><strong>The flight selector lives INSIDE the chat.</strong> The chat opens
 * and, if there is no active flight, the first thing it offers is choosing one.
 *
 * <p><strong>The scope is always visible</strong>: the same question has
 * different answers depending on the flight, and a correct answer about the
 * wrong flight is indistinguishable from a correct answer.
 *
 * <p>The answer comes in the language of the interface: the request carries
 * `Accept-Language`.
 */
@Component({
  selector: 'app-chat-panel',
  imports: [FormsModule, Icon, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="chat" aria-labelledby="chat-title">

      <header class="chat__header">
        @if (flight(); as f) {
          <span class="chat__dot" aria-hidden="true"></span>
          <div class="chat__scope">
            <h2 id="chat-title">{{ 'chat.querying' | translate }}</h2>
            <p class="chat__flight">
              {{ f.flightCode }}
              @if (f.capturedOn) {
                <span class="chat__date">· {{ date(f.capturedOn) }}</span>
              }
            </p>
          </div>
          @if (queryable().length > 1) {
            <button type="button" class="chat__icon" [title]="'chat.change-flight' | translate"
                    (click)="chooseFlight.emit(null)">
              <app-icon name="arrow_back" [label]="'chat.change-flight' | translate" />
            </button>
          }
        } @else {
          <app-icon class="chat__title-icon" name="forum" />
          <div class="chat__scope">
            <h2 id="chat-title">{{ 'chat.ask' | translate }}</h2>
            <p class="chat__flight">{{ 'chat.choose-flight' | translate }}</p>
          </div>
        }

        <button type="button" class="chat__icon" [title]="'chat.minimize' | translate"
                (click)="minimize.emit()">
          <app-icon name="remove" [label]="'chat.minimize' | translate" />
        </button>
        <button type="button" class="chat__icon" [title]="'chat.close' | translate"
                (click)="close.emit()">
          <app-icon name="close" [label]="'chat.close' | translate" />
        </button>
      </header>

      <!-- ── No flight chosen: chosen right here ── -->
      @if (!flight()) {
        <div class="chat__body">
          @if (queryable().length === 0) {
            <div class="notice">
              <app-icon name="upload_file" />
              <p>{{ 'chat.no-queryable' | translate }}</p>
            </div>
          } @else {
            <p class="chat__instruction">{{ 'chat.which-flight' | translate }}</p>
            <ul class="choice">
              @for (f of queryable(); track f.flightId) {
                <li>
                  <button type="button" (click)="chooseFlight.emit(f)">
                    <app-icon name="flight" />
                    <span>
                      <strong>{{ f.flightCode }}</strong>
                      @if (f.capturedOn) { <em>{{ date(f.capturedOn) }}</em> }
                    </span>
                    <app-icon name="chevron_right" />
                  </button>
                </li>
              }
            </ul>
          }
        </div>
      } @else {

        <!-- ── Thread ── -->
        <div class="chat__body" #thread role="log" aria-live="polite">
          @if (turns().length === 0) {
            <div class="welcome">
              <p class="welcome__title">{{ 'chat.welcome-title' | translate }}</p>
              <p class="welcome__note">{{ 'chat.welcome-note' | translate }}</p>
              <div class="suggestions">
                @for (s of suggestions; track s) {
                  <button type="button" (click)="quickAsk(s)">{{ s | translate }}</button>
                }
              </div>
            </div>
          }

          @for (turn of turns(); track turn.id) {
            <article class="turn" [class.turn--user]="turn.role === 'user'">
              <div class="bubble" [class.bubble--error]="!!turn.error">
                @if (turn.error) {
                  <p class="bubble__error">
                    <app-icon name="error_outline" /> {{ turn.error }}
                  </p>
                } @else if (turn.inProgress && !turn.text) {
                  <span class="typing" [attr.aria-label]="'chat.preparing' | translate">
                    <i></i><i></i><i></i>
                  </span>
                } @else {
                  <p class="bubble__text">{{ turn.text }}</p>
                }

                @if (turn.result; as r) {
                  <!--
                    The footer is not decoration: it says where the figure came from
                    and whether the wording of the model passed the verification.
                    Without it, a fallback answer and a model answer read the same.
                  -->
                  <footer class="footer">
                    @if (r.sourceType === 'NO_CONTEXT') {
                      <span class="tag">{{ 'chat.not-in-report' | translate }}</span>
                    } @else {
                      <span class="tag">{{ 'chat.from-pdf' | translate }}</span>
                    }

                    @if (!r.verified) {
                      <span class="tag tag--fallback" [title]="r.fallbackReason ?? ''">
                        <app-icon name="check_circle" /> {{ 'chat.literal-passages' | translate }}
                      </span>
                    }

                    @if (answerPoint(r); as p) {
                      <button type="button" class="tag tag--fly" (click)="flyTo.emit(p)">
                        <app-icon name="my_location" /> {{ 'chat.see-image' | translate: { index: p.imageIndex } }}
                      </button>
                    }
                  </footer>

                  @if (r.sources?.length) {
                    <!-- Where the answer comes from: the fragments of the PDF given to
                         the model, with their page to check it in the original. -->
                    <details class="sources">
                      <summary>{{ 'chat.sources' | translate: { count: r.sources!.length } }}</summary>
                      <ol>
                        @for (s of r.sources!; track s.ref) {
                          <li>
                            <span class="sources__ref">{{ s.ref }}</span>
                            <span class="sources__text">
                              <strong>{{ s.title }}</strong>
                              <span class="sources__excerpt">{{ s.excerpt }}</span>
                            </span>
                            @if (s.page) {
                              <a class="sources__page" [href]="pageUrl(s)" target="_blank"
                                 rel="noopener" [title]="'chat.open-page' | translate: { page: s.page }">
                                {{ 'chat.page-short' | translate: { page: s.page } }} <app-icon name="open_in_new" />
                              </a>
                            }
                          </li>
                        }
                      </ol>
                    </details>
                  }
                }
              </div>
            </article>
          }
        </div>

        <!-- ── Input ── -->
        <form class="chat__input" (submit)="send($event)">
          <input
            type="text"
            name="question"
            [(ngModel)]="draft"
            [disabled]="busy()"
            [placeholder]="'chat.placeholder' | translate"
            autocomplete="off"
            [attr.aria-label]="'chat.question' | translate"
          />
          <button type="submit" [disabled]="busy() || !draft.trim()"
                  [title]="(busy() ? 'chat.waiting' : 'chat.send') | translate">
            <app-icon [name]="busy() ? 'hourglass_empty' : 'send'"
                      [label]="(busy() ? 'chat.waiting' : 'chat.send') | translate" />
          </button>
        </form>
      }
    </section>
  `,
  styles: `
    .chat {
      display: flex; flex-direction: column;
      width: min(23rem, calc(100vw - 2rem));
      height: min(32rem, calc(100vh - 14rem));
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
      box-shadow: 0 12px 40px rgba(15, 23, 42, .22);
      overflow: hidden;
    }

    /* ── Header ── */
    .chat__header { display: flex; align-items: center; gap: .5rem;
                    padding: .55rem .5rem .55rem .75rem;
                    border-bottom: 1px solid var(--border);
                    background: var(--bg-alt); }
    .chat__dot { flex: 0 0 auto; width: .5rem; height: .5rem; border-radius: 50%;
                 background: var(--success); box-shadow: 0 0 0 3px rgba(22,163,74,.18); }
    .chat__title-icon { font-size: 18px; color: var(--pri); }
    .chat__scope { flex: 1 1 auto; min-width: 0; }
    .chat__header h2 { margin: 0; font-size: .62rem; font-weight: 700; color: var(--muted);
                       text-transform: uppercase; letter-spacing: .08em; }
    .chat__flight { margin: 0; font-size: .85rem; font-weight: 600; color: var(--ink);
                    overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .chat__date { font-weight: 400; color: var(--muted); }

    .chat__icon { flex: 0 0 auto; background: transparent; border: 0; cursor: pointer;
                  color: var(--muted); padding: .3rem; line-height: 0; font-size: 18px;
                  border-radius: 6px; }
    .chat__icon:hover { color: var(--ink); background: var(--border); }

    /* ── Body ── */
    .chat__body { flex: 1 1 auto; overflow-y: auto; padding: .75rem;
                  display: flex; flex-direction: column; gap: .55rem; }

    .chat__instruction { margin: .25rem 0 .1rem; font-size: .82rem; color: var(--ink-secondary); }

    .choice { list-style: none; margin: 0; padding: 0;
              display: flex; flex-direction: column; gap: .3rem; }
    .choice button { width: 100%; display: flex; align-items: center; gap: .55rem;
                     padding: .55rem .6rem; font: inherit; font-size: 18px; text-align: left;
                     cursor: pointer; color: var(--muted);
                     border: 1px solid var(--border); border-radius: 8px;
                     background: var(--card); }
    .choice button:hover { background: var(--pri-bg); border-color: rgba(0,87,168,.35); }
    .choice span { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; }
    .choice strong { font-size: .85rem; color: var(--ink); }
    .choice em { font-style: normal; font-size: .72rem; color: var(--muted); }

    .notice { display: flex; gap: .6rem; align-items: flex-start; margin: auto 0;
              padding: .8rem; border-radius: 8px; background: #FFFBEB;
              border: 1px solid #FDE68A; font-size: .82rem; }
    .notice app-icon { flex: 0 0 auto; font-size: 20px; color: var(--warning); }
    .notice p { margin: 0; }

    /* ── Welcome ── */
    .welcome { margin: auto 0; text-align: center; }
    .welcome__title { margin: 0; font-size: .88rem; font-weight: 600; color: var(--ink); }
    .welcome__note { margin: .3rem 0 0; font-size: .75rem; color: var(--muted); }
    .suggestions { display: flex; flex-wrap: wrap; gap: .35rem; justify-content: center;
                   margin-top: .9rem; }
    .suggestions button { padding: .35rem .6rem; font: inherit; font-size: .75rem;
                          cursor: pointer; color: var(--pri); border-radius: 999px;
                          border: 1px solid rgba(0,87,168,.3);
                          background: var(--pri-bg); }
    .suggestions button:hover { background: rgba(0,87,168,.14); }

    /* ── Turns ── */
    .turn { display: flex; }
    .turn--user { justify-content: flex-end; }

    .bubble { max-width: 92%; padding: .5rem .7rem; border-radius: .8rem;
              background: var(--bg-alt); font-size: .83rem; line-height: 1.45;
              border-bottom-left-radius: .25rem; }
    .turn--user .bubble { background: var(--pri); color: #fff;
                          border-bottom-left-radius: .8rem;
                          border-bottom-right-radius: .25rem; }
    .turn--user .bubble__text { color: #fff; }
    .bubble--error { background: var(--danger-bg); }

    .bubble__text { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
    .bubble__error { margin: 0; display: flex; gap: .35rem; align-items: flex-start;
                     color: #b91c1c; }
    .bubble__error app-icon { flex: 0 0 auto; font-size: 16px; }

    /* Three animated dots: without them, the seconds the model takes read as the
       application having hung. */
    .typing { display: inline-flex; gap: .22rem; padding: .15rem 0; }
    .typing i { width: .35rem; height: .35rem; border-radius: 50%;
                background: currentColor; opacity: .35;
                animation: beat 1.2s infinite ease-in-out; }
    .typing i:nth-child(2) { animation-delay: .15s; }
    .typing i:nth-child(3) { animation-delay: .3s; }
    @keyframes beat { 0%, 60%, 100% { opacity: .25; transform: translateY(0); }
                      30% { opacity: .9; transform: translateY(-.15rem); } }
    @media (prefers-reduced-motion: reduce) { .typing i { animation: none; } }

    /* ── Footer of the answer ── */
    .footer { display: flex; flex-wrap: wrap; gap: .3rem; margin-top: .5rem; }
    .tag { display: inline-flex; align-items: center; gap: .22rem;
           font-size: .65rem; padding: .12rem .45rem; border-radius: 999px;
           background: var(--border); color: var(--ink-secondary); }
    .tag app-icon { font-size: .8rem; }
    .tag--fallback { background: rgba(22,163,74,.15); color: #15803d; }
    .tag--fly { cursor: pointer; border: 0; font: inherit; font-size: .65rem;
                color: var(--pri); background: rgba(0,87,168,.12); }
    .tag--fly:hover { background: rgba(0,87,168,.22); }

    /* ── Cited sources ── */
    .sources { margin-top: .4rem; font-size: .72rem; }
    .sources summary { cursor: pointer; color: var(--pri); }
    .sources ol { margin: .35rem 0 0; padding: 0; list-style: none;
                  display: flex; flex-direction: column; gap: .35rem; }
    .sources li { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: .4rem;
                  align-items: start; }
    .sources__ref { font-weight: 700; color: var(--pri); }
    .sources__text { display: flex; flex-direction: column; min-width: 0; }
    .sources__excerpt { color: var(--muted); display: -webkit-box; -webkit-line-clamp: 3;
                        -webkit-box-orient: vertical; overflow: hidden; white-space: pre-line; }
    .sources__page { display: inline-flex; align-items: center; gap: .15rem; white-space: nowrap;
                     color: var(--pri); text-decoration: none; }
    .sources__page app-icon { font-size: .75rem; }

    /* ── Input ── */
    .chat__input { display: flex; gap: .4rem; padding: .55rem;
                   border-top: 1px solid var(--border); }
    .chat__input input { flex: 1 1 auto; min-width: 0; padding: .5rem .7rem; font: inherit;
                         font-size: .83rem; border-radius: 999px; color: var(--ink);
                         border: 1px solid var(--border); background: var(--card); }
    .chat__input input:focus { outline: none; border-color: var(--pri);
                               box-shadow: 0 0 0 3px var(--pri-bg); }
    .chat__input button { flex: 0 0 auto; width: 2.2rem; height: 2.2rem; cursor: pointer;
                          display: inline-flex; align-items: center; justify-content: center;
                          font-size: 17px; border: 0; border-radius: 50%;
                          background: var(--pri); color: #fff; }
    .chat__input button:hover:not(:disabled) { background: var(--pri-dark); }
    .chat__input button:disabled { opacity: .4; cursor: not-allowed; }
  `,
})
export class ChatPanel {
  private readonly api = inject(ChatApi);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  readonly projectId = input.required<number>();
  /** All the flights of the project, to choose without leaving the chat. */
  readonly flights = input.required<readonly Flight[]>();
  /** `null` while none has been chosen. */
  readonly flight = input<Flight | null>(null);

  readonly close = output<void>();
  readonly minimize = output<void>();
  readonly chooseFlight = output<Flight | null>();
  /** The answer mentions an image and the map flies to it. */
  readonly flyTo = output<AnswerPoint>();

  protected readonly turns = signal<readonly Turn[]>([]);
  protected readonly busy = signal(false);
  protected draft = '';

  protected readonly answerPoint = pointOf;

  /** Only a confirmed, extracted and indexed PDF accepts questions. */
  protected readonly queryable = computed(() => this.flights().filter((f) => chatReady(f)));

  /** Translation keys of the suggested questions. */
  protected readonly suggestions = [
    'chat.suggestions.failed',
    'chat.suggestions.trees',
    'chat.suggestions.most-trees',
    'chat.suggestions.coverage',
  ];

  protected date(iso: string): string {
    return formatDate(iso, this.translate.getCurrentLang());
  }

  /** Page of the confirmed PDF, rendered by the server. */
  protected pageUrl(source: ChatSource): string {
    const flight = this.flight();
    return flight && source.page
      ? `${environment.apiUrl}/projects/${this.projectId()}/flights/${flight.flightId}/report/pages/${source.page}`
      : '';
  }

  private readonly thread = viewChild<ElementRef<HTMLDivElement>>('thread');

  private sessionId: number | null = null;
  private nextId = 1;
  private abort: AbortController | null = null;

  constructor() {
    // Changing flight RESTARTS the conversation. Carrying it over would make a
    // follow-up question be read against the history of the previous flight; the
    // server would not allow it either, but it is better that it shows.
    effect(() => {
      this.flight();
      untracked(() => this.restart());
    });

    this.destroyRef.onDestroy(() => this.cancel());
  }

  private restart(): void {
    this.cancel();
    this.sessionId = null;
    this.turns.set([]);
  }

  private cancel(): void {
    this.abort?.abort();
    this.abort = null;
    this.busy.set(false);
  }

  protected quickAsk(key: string): void {
    void this.ask(this.translate.instant(key));
  }

  protected send(event: Event): void {
    event.preventDefault();
    const question = this.draft.trim();
    if (question && !this.busy()) {
      void this.ask(question);
    }
  }

  private async ask(question: string): Promise<void> {
    const flight = this.flight();
    if (!flight) {
      return;
    }
    this.draft = '';
    this.busy.set(true);

    const userId = this.nextId++;
    const assistantId = this.nextId++;

    this.turns.update((t) => [
      ...t,
      { id: userId, role: 'user', text: question },
      { id: assistantId, role: 'assistant', text: '', inProgress: true },
    ]);
    this.scrollToEnd();

    this.abort = new AbortController();

    try {
      for await (const event of this.api.converse(
        this.projectId(), flight.flightId, question, this.sessionId, this.abort.signal,
      )) {
        this.apply(assistantId, event.name, event.data);
      }
    } catch (error) {
      // AbortError is expected: the user changed flight or closed the panel.
      if ((error as Error)?.name !== 'AbortError') {
        this.update(assistantId, (t) => ({
          ...t,
          inProgress: false,
          error: (error as Error)?.message ?? this.translate.instant('chat.could-not-complete'),
        }));
      }
    } finally {
      this.update(assistantId, (t) => ({ ...t, inProgress: false }));
      this.busy.set(false);
      this.abort = null;
    }
  }

  private apply(id: number, name: string, data: any): void {
    switch (name) {
      case 'session':
        this.sessionId = data.sessionId;
        break;

      case 'token':
        this.update(id, (t) => ({ ...t, text: t.text + data.text }));
        this.scrollToEnd();
        break;

      case 'result': {
        const result = data as ResultEvent;
        // The authoritative text is the one of `result`, not the sum of the tokens.
        this.update(id, (t) => ({ ...t, text: result.answer, result }));
        this.scrollToEnd();
        break;
      }

      case 'error':
        this.update(id, (t) => ({
          ...t,
          inProgress: false,
          error: data?.message ?? this.translate.instant('chat.could-not-complete'),
        }));
        break;
    }
  }

  private update(id: number, change: (t: Turn) => Turn): void {
    this.turns.update((turns) => turns.map((t) => (t.id === id ? change(t) : t)));
  }

  private scrollToEnd(): void {
    // Outside the render cycle: the node has not grown yet when the signal
    // changes, so measuring here would give the previous height.
    queueMicrotask(() => {
      const el = this.thread()?.nativeElement;
      if (el) {
        el.scrollTop = el.scrollHeight;
      }
    });
  }
}
