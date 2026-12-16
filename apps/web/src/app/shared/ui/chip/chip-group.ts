import { Component, computed, forwardRef, input, model } from '@angular/core';

import { ZenFormControl } from '../form-control';
import { ZenHint } from '../hint';
import { ZenLabel } from '../label';
import { ZenChip } from './chip';
import {
  type ChipColor,
  type ChipGroupValue,
  type ChipOption,
  type ChipPrimitive,
  type ChipSize,
  type ChipVariant,
  ZEN_CHIP_GROUP,
  type ZenChipGroupContext,
} from './chip.tokens';

/**
 * Manages a group of single- or multi-select chips/pills.
 */
@Component({
  selector: 'zen-chip-group',
  templateUrl: './chip-group.html',
  styleUrl: './chip-group.scss',
  imports: [ZenHint, ZenLabel, ZenChip],
  providers: [
    {
      provide: ZEN_CHIP_GROUP,
      useExisting: forwardRef(() => ZenChipGroup),
    },
  ],
})
export class ZenChipGroup extends ZenFormControl<ChipGroupValue> implements ZenChipGroupContext {
  readonly ariaLabel = input<string | null>(null);
  readonly selectionMode = input<'single' | 'multiple'>('single');
  readonly clearable = input(true);
  readonly size = input<ChipSize>('sm');
  readonly variant = input<ChipVariant>('subtle');
  readonly color = input<ChipColor>('primary');
  readonly options = input<readonly ChipOption[]>([]);
  readonly value = model<ChipGroupValue>(null);

  readonly labelId = computed(() => `${this.id()}-label`);

  isOptionSelected(val: ChipPrimitive | undefined): boolean {
    if (val === undefined) return false;
    const current = this.value();
    if (this.selectionMode() === 'multiple') {
      return Array.isArray(current) && current.includes(val);
    }
    return current === val;
  }

  selectOption(val: ChipPrimitive): void {
    if (this.disabled()) return;

    if (this.selectionMode() === 'multiple') {
      const rawCurrent = this.value();
      const current: readonly ChipPrimitive[] = Array.isArray(rawCurrent) ? rawCurrent : [];
      const exists = current.includes(val);
      const next = exists ? current.filter(item => item !== val) : [...current, val];
      this.onInput(next);
      return;
    }

    if (this.value() === val) {
      if (this.clearable()) {
        this.onInput(null);
      }
    } else {
      this.onInput(val);
    }
  }
}
