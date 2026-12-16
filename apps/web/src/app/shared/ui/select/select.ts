import { Component, computed, input, model } from '@angular/core';

import { ZenFormControl } from '../form-control';
import { ZenHint } from '../hint';
import { ZenIcon } from '../icon';
import { ChevronDownIcon } from '../icon/icons';
import { ZenLabel } from '../label';

@Component({
  selector: 'zen-select',
  templateUrl: './select.html',
  styleUrl: './select.scss',
  imports: [ZenHint, ZenIcon, ZenLabel],
})
export class ZenSelect extends ZenFormControl<string | number> {
  readonly value = model<string | number>('');
  readonly ariaLabel = input<string | null>(null);

  protected readonly selectValue = computed(() => {
    const v = this.value();
    return v !== null && v !== undefined ? String(v) : '';
  });

  protected readonly chevronDownIcon = ChevronDownIcon;

  protected onSelectChange(rawValue: string): void {
    if (this.disabled()) return;
    if (rawValue === '') {
      this.onInput('');
      return;
    }
    const current = this.value();
    if (typeof current === 'number') {
      const num = Number(rawValue);
      this.onInput(Number.isNaN(num) ? rawValue : num);
      return;
    }
    this.onInput(rawValue);
  }
}
