import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ZenChip } from './chip';
import { type ChipGroupValue, type ChipOption } from './chip.tokens';
import { ZenChipGroup } from './chip-group';

describe('ZenChip and ZenChipGroup', () => {
  async function setup(options?: {
    selectionMode?: 'single' | 'multiple';
    value?: ChipGroupValue;
    standaloneVariant?: 'filled' | 'solid';
  }) {
    @Component({
      template: `
        <zen-chip-group
          ariaLabel="Meal slots"
          [clearable]="clearable()"
          [color]="color()"
          [disabled]="disabled()"
          [options]="options()"
          [selectionMode]="selectionMode()"
          [(value)]="groupValue"
        />
        <button
          borderless
          class="standalone-chip"
          color="success"
          hoverColor="success"
          size="xs"
          surface="sunken"
          type="button"
          zen-chip
          [variant]="standaloneVariant()"
          [(selected)]="standaloneSelected"
        >
          #quick
        </button>
      `,
      imports: [ZenChip, ZenChipGroup],
    })
    class LocalHostComponent {
      readonly selectionMode = signal<'single' | 'multiple'>(options?.selectionMode ?? 'single');
      readonly clearable = signal(true);
      readonly disabled = signal(false);
      readonly color = signal<'primary' | 'success' | 'neutral'>('primary');
      readonly options = signal<readonly ChipOption[]>([
        { value: 'breakfast', label: 'Breakfast' },
        { value: 'lunch_dinner', label: 'Lunch' },
      ]);
      readonly groupValue = signal<ChipGroupValue>(options?.value ?? 'breakfast');
      readonly standaloneVariant = signal<'filled' | 'solid'>(options?.standaloneVariant ?? 'filled');
      readonly standaloneSelected = signal(false);
    }

    await TestBed.configureTestingModule({
      imports: [LocalHostComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(LocalHostComponent);
    const host = fixture.componentInstance;
    await fixture.whenStable();

    const groupChips = fixture.nativeElement.querySelectorAll(
      'zen-chip-group button[zen-chip]'
    ) as NodeListOf<HTMLButtonElement>;
    const standalone = fixture.nativeElement.querySelector('button.standalone-chip') as HTMLButtonElement;

    return { fixture, host, groupChips, standalone };
  }

  it('should support single and multiple selection modes cleanly', async () => {
    const { fixture, host, groupChips } = await setup({ selectionMode: 'multiple', value: ['breakfast'] });

    expect(groupChips[0].getAttribute('aria-pressed')).toBe('true');
    expect(groupChips[1].getAttribute('aria-pressed')).toBe('false');

    groupChips[1].click();
    await fixture.whenStable();

    expect(host.groupValue()).toEqual(['breakfast', 'lunch_dinner']);
    expect(groupChips[1].classList.contains('is-selected')).toBe(true);

    groupChips[0].click();
    await fixture.whenStable();

    expect(host.groupValue()).toEqual(['lunch_dinner']);
  });

  it('should support standalone toggle and color variant attributes', async () => {
    const { fixture, host, standalone } = await setup();

    expect(standalone.getAttribute('data-color')).toBe('success');
    expect(standalone.getAttribute('aria-pressed')).toBe('false');

    standalone.click();
    await fixture.whenStable();

    expect(host.standaloneSelected()).toBe(true);
    expect(standalone.getAttribute('aria-pressed')).toBe('true');
  });

  it('should support solid variant attribute for active filter pills', async () => {
    const { standalone } = await setup({ standaloneVariant: 'solid' });

    expect(standalone.getAttribute('data-variant')).toBe('solid');
    expect(standalone.getAttribute('data-color')).toBe('success');
    expect(standalone.getAttribute('data-size')).toBe('xs');
    expect(standalone.getAttribute('data-surface')).toBe('sunken');
    expect(standalone.getAttribute('data-hover-color')).toBe('success');
    expect(standalone.hasAttribute('data-borderless')).toBe(true);
  });
});
