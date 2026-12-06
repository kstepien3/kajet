import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ZenChip } from './chip';
import { type ChipGroupValue, type ChipOption } from './chip.tokens';
import { ZenChipGroup } from './chip-group';

describe('ZenChip and ZenChipGroup', () => {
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
        class="standalone-chip"
        color="success"
        type="button"
        variant="filled"
        zen-chip
        [(selected)]="standaloneSelected"
      >
        #quick
      </button>
    `,
    imports: [ZenChip, ZenChipGroup],
  })
  class HostComponent {
    readonly selectionMode = signal<'single' | 'multiple'>('single');
    readonly clearable = signal(true);
    readonly disabled = signal(false);
    readonly color = signal<'primary' | 'success' | 'neutral'>('primary');
    readonly options = signal<readonly ChipOption[]>([
      { value: 'breakfast', label: 'Breakfast' },
      { value: 'lunch_dinner', label: 'Lunch' },
    ]);
    readonly groupValue = signal<ChipGroupValue>('breakfast');
    readonly standaloneSelected = signal(false);
  }

  async function setup(options?: { selectionMode?: 'single' | 'multiple'; value?: ChipGroupValue }) {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(HostComponent);
    const host = fixture.componentInstance;
    if (options?.selectionMode) host.selectionMode.set(options.selectionMode);
    if (options?.value !== undefined) host.groupValue.set(options.value);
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
});
