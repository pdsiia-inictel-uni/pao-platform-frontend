import { TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { describe, expect, it } from 'vitest';
import { IndexProgress } from './index-progress';

describe('IndexProgress', () => {
  it('shows the percentage, and a moving bar while it is unknown', () => {
    TestBed.configureTestingModule({ imports: [IndexProgress], providers: [provideTranslateService()] });
    const fixture = TestBed.createComponent(IndexProgress);
    fixture.detectChanges();
    const bar = fixture.nativeElement.querySelector('progress') as HTMLProgressElement;
    expect(bar.hasAttribute('value')).toBe(false);
    expect(fixture.nativeElement.querySelector('.percent')).toBeNull();

    fixture.componentRef.setInput('percent', 46);
    fixture.detectChanges();
    expect(bar.getAttribute('value')).toBe('46');
    expect(fixture.nativeElement.textContent).toContain('46 %');
  });
});
