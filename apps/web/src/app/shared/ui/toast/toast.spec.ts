import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { ZenToastContainer, ZenToastService } from './index';

describe('ZenToast', () => {
  async function setup() {
    await TestBed.configureTestingModule({
      imports: [ZenToastContainer],
    }).compileComponents();

    const fixture = TestBed.createComponent(ZenToastContainer);
    const service = TestBed.inject(ZenToastService);
    await fixture.whenStable();

    return { fixture, service };
  }

  it('should show toast notifications, support manual dismiss, and auto-dismiss after duration', async () => {
    const { fixture, service } = await setup();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      service.show({ message: 'Profile saved', variant: 'success', durationMs: 3000 });
      await fixture.whenStable();

      const toast = fixture.nativeElement.querySelector('[data-testid="zen-toast-item"]') as HTMLElement;
      expect(toast).not.toBeNull();
      expect(toast.textContent).toContain('Profile saved');
      expect(toast.getAttribute('data-variant')).toBe('success');

      vi.advanceTimersByTime(3000);
      await fixture.whenStable();

      expect(fixture.nativeElement.querySelector('[data-testid="zen-toast-item"]')).toBeNull();

      service.show({ message: 'Something went wrong', variant: 'danger', durationMs: 0 });
      await fixture.whenStable();

      const dismissBtn = fixture.nativeElement.querySelector('[data-testid="zen-toast-dismiss"]') as HTMLButtonElement;
      expect(dismissBtn).not.toBeNull();
      dismissBtn.click();
      await fixture.whenStable();

      expect(fixture.nativeElement.querySelector('[data-testid="zen-toast-item"]')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
