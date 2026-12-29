import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';

import type { MealSlot } from '@kajet/shared-contracts';

import { MealSlotBadge } from './meal-slot-badge';

describe('MealSlotBadge', () => {
  async function setup(inputs?: { slot?: MealSlot | 'all' | null; size?: 'sm' | 'md' }) {
    await TestBed.configureTestingModule({
      imports: [MealSlotBadge],
    }).compileComponents();

    const transloco = TestBed.inject(TranslocoService);
    const fixture = TestBed.createComponent(MealSlotBadge);
    if (inputs?.slot !== undefined) fixture.componentRef.setInput('slot', inputs.slot);
    if (inputs?.size !== undefined) fixture.componentRef.setInput('size', inputs.size);
    await fixture.whenStable();

    return { fixture, el: fixture.nativeElement as HTMLElement, transloco };
  }

  it('should render nothing when slot is null', async () => {
    const { el } = await setup({ slot: null });

    expect(el.textContent?.trim()).toBe('');
    expect(el.querySelector('[data-testid="meal-slot-badge"]')).toBeNull();
  });

  it('should render zen-badge with slot attribute, icon, and translated label in en and pl', async () => {
    const { fixture, el, transloco } = await setup({ slot: 'breakfast' });

    const badge = el.querySelector<HTMLElement>('zen-badge[data-testid="meal-slot-badge"]');
    expect(badge).not.toBeNull();
    expect(badge?.getAttribute('data-slot')).toBe('breakfast');
    expect(badge?.getAttribute('data-variant')).toBe('subtle');
    expect(badge?.getAttribute('data-size')).toBe('sm');
    expect(badge?.querySelector('zen-icon svg')).not.toBeNull();
    expect(badge?.textContent?.trim()).toBe('Breakfast');

    transloco.setActiveLang('pl');
    await fixture.whenStable();

    expect(badge?.textContent?.trim()).toBe('Śniadanie');
  });

  it('should switch to md size when size input is md', async () => {
    const { el } = await setup({ slot: 'supper', size: 'md' });

    const badge = el.querySelector<HTMLElement>('zen-badge[data-testid="meal-slot-badge"]');
    expect(badge?.getAttribute('data-slot')).toBe('supper');
    expect(badge?.getAttribute('data-size')).toBe('md');
    expect(badge?.textContent?.trim()).toBe('Supper');
  });

  it('should render Any meal badge in en and pl when slot is all', async () => {
    const { fixture, el, transloco } = await setup({ slot: 'all' });

    const badge = el.querySelector<HTMLElement>('zen-badge[data-testid="meal-slot-badge"]');
    expect(badge?.getAttribute('data-slot')).toBe('all');
    expect(badge?.textContent?.trim()).toBe('Any meal');

    transloco.setActiveLang('pl');
    await fixture.whenStable();

    expect(badge?.textContent?.trim()).toBe('Dowolny posiłek');
  });
});
