import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ChatLauncher, GREETING_MS } from './chat-launcher';

describe('ChatLauncher', () => {
  let fixture: ComponentFixture<ChatLauncher>;
  const bubble = () => fixture.nativeElement.querySelector('.chat-fab__bubble');
  const set = (inputs: Record<string, unknown>) => {
    Object.entries(inputs).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
    fixture.detectChanges();
  };

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({ imports: [ChatLauncher], providers: [provideTranslateService()] });
    fixture = TestBed.createComponent(ChatLauncher);
    set({ projectId: 7, available: false, chatOpen: false, lockedReason: 'no report' });
  });
  afterEach(() => vi.useRealTimers());

  it('greets for a few seconds when the chat becomes available, once per project', () => {
    expect(bubble()).toBeNull();
    set({ available: true });
    expect(bubble()).not.toBeNull();

    vi.advanceTimersByTime(GREETING_MS);
    fixture.detectChanges();
    expect(bubble()).toBeNull();

    set({ chatOpen: true });
    set({ chatOpen: false });
    expect(bubble()).toBeNull();

    set({ projectId: 8 });
    expect(bubble()).not.toBeNull();
  });

  it('stops greeting when the chat is opened', () => {
    set({ available: true });
    set({ chatOpen: true });
    set({ chatOpen: false });
    expect(bubble()).toBeNull();
  });
});
