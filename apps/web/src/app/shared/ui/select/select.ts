import { Component, computed, input, model } from '@angular/core';

import { ZenFormControl } from '../form-control';
import { ZenHint } from '../hint';
import { ZenIcon } from '../icon';
import { ChevronDownIcon } from '../icon/icons';
import { ZenLabel } from '../label';

@Component({
  selector: 'zen-select',
  template: `
    @if (label()) {
      <zen-label [disabled]="disabled()" [for]="id()" [required]="required()">{{ label() }}</zen-label>
    }
    <div class="zen-select-wrapper" [class.is-disabled]="disabled()" [class.is-invalid]="shouldShowError()">
      <select
        #selectRef
        [attr.aria-describedby]="describedBy() || null"
        [attr.aria-invalid]="shouldShowError() || null"
        [attr.aria-label]="ariaLabel() || null"
        [disabled]="disabled()"
        [id]="id()"
        [required]="required()"
        [value]="selectValue()"
        (change)="onSelectChange(selectRef.value)"
      >
        <ng-content />
      </select>
      <span aria-hidden="true" class="zen-select-arrow">
        <zen-icon [icon]="chevronDownIcon" [size]="16" />
      </span>
    </div>
    @if (shouldShowError()) {
      @for (error of errors(); track $index) {
        <zen-hint severity="error">{{ error.message }}</zen-hint>
      }
    } @else if (hint()) {
      <zen-hint>{{ hint() }}</zen-hint>
    }
  `,
  styleUrl: './select.scss',
  imports: [ZenHint, ZenIcon, ZenLabel],
  host: {
    '[attr.data-size]': 'size()',
    '[attr.data-surface]': 'surface()',
  },
})
export class ZenSelect extends ZenFormControl<string | number> {
  readonly value = model<string | number>('');
  readonly ariaLabel = input<string | null>(null);
  readonly size = input<'sm' | 'md'>('md');
  readonly surface = input<'card' | 'sunken' | null>(null);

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
