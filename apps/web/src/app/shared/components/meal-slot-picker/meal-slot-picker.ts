import { booleanAttribute, Component, computed, input, model } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import type { MealSlot } from '@kajet/shared-contracts';
import { ZenButton } from '@ui/button';
import { ZenFormControl } from '@ui/form-control';
import { ZenHint } from '@ui/hint';
import { ZenIcon } from '@ui/icon';
import { ZenLabel } from '@ui/label';

import { MEAL_SLOT_OPTIONS } from '../meal-slot.meta';

@Component({
  selector: 'app-meal-slot-picker',
  imports: [TranslocoPipe, ZenButton, ZenHint, ZenIcon, ZenLabel],
  templateUrl: './meal-slot-picker.html',
  styleUrl: './meal-slot-picker.scss',
})
export class MealSlotPicker extends ZenFormControl<MealSlot | null> {
  readonly value = model<MealSlot | null>(null);
  readonly selectedSlots = model<readonly MealSlot[]>([]);
  readonly multiple = input(false, { transform: booleanAttribute });
  readonly showAll = input(false, { transform: booleanAttribute });
  readonly layout = input<'wrap' | 'grid'>('wrap');
  readonly surface = input<'card' | 'sunken'>('card');
  readonly ariaLabel = input<string | null>(null);
  readonly testIdPrefix = input('meal-slot-picker');

  protected readonly slotOptions = MEAL_SLOT_OPTIONS;
  protected readonly labelId = computed(() => `${this.id()}-label`);
  protected readonly isAllActive = computed(() =>
    this.multiple() ? this.selectedSlots().length === 0 : this.value() === null
  );
  protected readonly selectedSlotMap = computed<Partial<Record<MealSlot, boolean>>>(() => {
    if (!this.multiple()) {
      const active = this.value();
      return active ? { [active]: true } : {};
    }
    const map: Partial<Record<MealSlot, boolean>> = {};
    for (const slot of this.selectedSlots()) {
      map[slot] = true;
    }
    return map;
  });

  protected selectSlot(slot: MealSlot | null): void {
    if (this.disabled() || this.readonly()) return;

    this.touch.emit();

    if (slot === null) {
      if (this.multiple()) {
        this.selectedSlots.set([]);
      } else {
        this.onInput(null);
      }
      return;
    }

    if (this.multiple()) {
      const current = this.selectedSlots();
      this.selectedSlots.set(current.includes(slot) ? current.filter(item => item !== slot) : [...current, slot]);
      return;
    }

    if (!this.showAll() && !this.required() && this.value() === slot) {
      this.onInput(null);
      return;
    }

    this.onInput(slot);
  }
}
