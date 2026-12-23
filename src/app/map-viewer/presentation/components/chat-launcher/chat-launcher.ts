import { ChangeDetectionStrategy, Component, effect, input, output, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { Icon } from '../../../../shared/presentation/components/icon/icon';

/** How long the robot invites to ask. */
export const GREETING_MS = 6000;

/** The robot that opens the chat. It greets once per project, when there is something to ask. */
@Component({
  selector: 'app-chat-launcher',
  imports: [Icon, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!chatOpen()) {
      <button type="button" class="chat-fab" [class.chat-fab--locked]="!available()"
              [class.chat-fab--greeting]="greeting()"
              [attr.aria-disabled]="!available()"
              [attr.aria-label]="(available() ? 'viewer.ask' : 'viewer.chat-unavailable') | translate"
              [title]="available() ? ('viewer.chat-title' | translate) : lockedReason()"
              (click)="open.emit()">
        @if (greeting()) {
          <!-- The button already says it to screen readers. -->
          <span class="chat-fab__bubble" aria-hidden="true">{{ 'viewer.ask-me' | translate }}</span>
        }
        <img class="chat-fab__robot" src="assets/img/chat-assistant.png" alt="" width="216" height="256" />
        @if (!available()) {
          <span class="chat-fab__lock" aria-hidden="true"><app-icon name="lock" /></span>
        }
      </button>
    }
  `,
  styles: `
    .chat-fab {
      position: relative;
      padding: 0;
      cursor: pointer;
      border: 0;
      border-radius: var(--radius-lg);
      background: none;
      transition: transform 0.15s ease;
    }

    .chat-fab__robot {
      display: block;
      width: auto;
      height: 96px;
      filter: drop-shadow(0 4px 8px rgba(0, 0, 0, 0.35));
    }

    .chat-fab:hover { transform: translateY(-3px); }
    .chat-fab:active { transform: translateY(0); }

    /* Without a processed report there is nothing to ask. */
    .chat-fab--locked:hover { transform: none; }

    .chat-fab--locked .chat-fab__robot {
      filter: grayscale(1) drop-shadow(0 4px 8px rgba(0, 0, 0, 0.35));
      opacity: 0.75;
    }

    /* The robot leans in and waves while it invites to ask; a few seconds, once per project. */
    .chat-fab--greeting .chat-fab__robot {
      transform-origin: 50% 100%;
      animation: robot-wave 1.5s ease-in-out 3;
    }

    .chat-fab__bubble {
      position: absolute;
      top: 10px;
      right: calc(100% + 12px);
      padding: 8px 14px;
      font-size: var(--texto-base);
      font-weight: var(--peso-seminegrita);
      white-space: nowrap;
      color: #fff;
      background: var(--marca-700);
      border-radius: 14px 14px 2px 14px;
      box-shadow: var(--shadow-lg);
      transform-origin: 100% 100%;
      animation: bubble-in 0.35s cubic-bezier(0.34, 1.56, 0.64, 1) both;
    }

    .chat-fab__lock {
      position: absolute;
      right: 0;
      bottom: 0;
      display: grid;
      place-items: center;
      width: 28px;
      height: 28px;
      font-size: 16px;
      color: var(--ink-secondary);
      border: 1px solid var(--border);
      border-radius: 50%;
      background: var(--card);
    }

    @media (prefers-reduced-motion: reduce) {
      .chat-fab { transition: none; }
      .chat-fab:hover { transform: none; }
      .chat-fab--greeting .chat-fab__robot, .chat-fab__bubble { animation: none; }
    }

    @media (max-width: 639.98px) { .chat-fab__robot { height: 76px; } }

    @keyframes robot-wave {
      0%, 100% { transform: rotate(0) translateY(0); }
      25% { transform: rotate(-7deg) translateY(-5px); }
      50% { transform: rotate(0) translateY(0); }
      75% { transform: rotate(6deg) translateY(-5px); }
    }

    @keyframes bubble-in { from { opacity: 0; transform: scale(0.5); } to { opacity: 1; transform: none; } }
  `,
})
export class ChatLauncher {
  readonly projectId = input.required<number>();
  readonly available = input.required<boolean>();
  readonly chatOpen = input.required<boolean>();
  readonly lockedReason = input.required<string>();

  readonly open = output<void>();

  protected readonly greeting = signal(false);

  constructor() {
    effect((onCleanup) => {
      this.projectId();
      this.greeting.set(this.available());
      const timer = setTimeout(() => this.greeting.set(false), GREETING_MS);
      onCleanup(() => clearTimeout(timer));
    });
    effect(() => {
      if (this.chatOpen()) {
        this.greeting.set(false);
      }
    });
  }
}
