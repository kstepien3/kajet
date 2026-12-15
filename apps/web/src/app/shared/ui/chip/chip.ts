import { booleanAttribute, Component, computed, inject, input, model } from '@angular/core';

import { type ChipColor, type ChipPrimitive, type ChipSize, type ChipVariant, ZEN_CHIP_GROUP } from './chip.tokens';

/**
 * Interactive pill / chip button component supporting standalone toggle or `zen-chip-group` orchestration.
 */
@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'button[zen-chip]',
  template: `
    <ng-content />
  `,
  styleUrl: './chip.scss',
  host: {
    type: 'button',
    '[attr.value]': 'value() !== undefined ? value() : null',
    '[attr.role]': 'role()',
    '[attr.aria-checked]': 'ariaChecked()',
    '[attr.aria-pressed]': 'ariaPressed()',
    '[attr.data-size]': 'effectiveSize()',
    '[attr.data-variant]': 'effectiveVariant()',
    '[attr.data-color]': 'effectiveColor()',
    '[attr.data-selected]': 'isSelected() ? "" : null',
    '[attr.data-borderless]': 'borderless() ? "" : null',
    '[attr.data-surface]': 'surface()',
    '[attr.data-hover-color]': 'hoverColor()',
    '[class.is-selected]': 'isSelected()',
    '[attr.disabled]': 'effectiveDisabled() ? "" : null',
    '(click)': 'onClick()',
  },
})
export class ZenChip {
  readonly value = input<ChipPrimitive | undefined>(undefined);
  readonly selected = model(false);
  readonly disabled = input(false);
  readonly size = input<ChipSize | null>(null);
  readonly variant = input<ChipVariant | null>(null);
  readonly color = input<ChipColor | null>(null);
  readonly hoverColor = input<ChipColor | null>(null);
  readonly surface = input<'card' | 'sunken' | null>(null);
  readonly borderless = input(false, { transform: booleanAttribute });

  protected readonly effectiveSize = computed(() => this.size() ?? this.#group?.size() ?? 'sm');
  protected readonly effectiveVariant = computed(() => this.variant() ?? this.#group?.variant() ?? 'subtle');
  protected readonly effectiveColor = computed(() => this.color() ?? this.#group?.color() ?? 'primary');
  protected readonly effectiveDisabled = computed(() => this.disabled() || (this.#group?.disabled() ?? false));

  protected readonly isSelected = computed(() => {
    if (this.#group) {
      return this.#group.isOptionSelected(this.value());
    }
    return this.selected();
  });

  protected readonly role = computed(() => {
    if (this.#group && this.#group.selectionMode() === 'single') {
      return 'radio';
    }
    return null;
  });

  protected readonly ariaChecked = computed(() => {
    if (this.#group && this.#group.selectionMode() === 'single') {
      return this.isSelected() ? 'true' : 'false';
    }
    return null;
  });

  protected readonly ariaPressed = computed(() => {
    if (this.#group && this.#group.selectionMode() === 'multiple') {
      return this.isSelected() ? 'true' : 'false';
    }
    if (!this.#group) {
      return this.selected() ? 'true' : 'false';
    }
    return null;
  });

  readonly #group = inject(ZEN_CHIP_GROUP, { optional: true });

  protected onClick(): void {
    if (this.effectiveDisabled()) return;

    const currentVal = this.value();
    if (this.#group && currentVal !== undefined) {
      this.#group.selectOption(currentVal);
    } else {
      this.selected.update(s => !s);
    }
  }
}
