import {
  booleanAttribute,
  Component,
  computed,
  effect,
  ElementRef,
  input,
  model,
  output,
  viewChild,
} from '@angular/core';
import { ZenIcon } from '@ui/icon';
import { XIcon } from '@ui/icon/icons';

import { ZenFormControl } from '../form-control';
import { ZenHint } from '../hint';
import { ZenLabel } from '../label';

@Component({
  selector: 'zen-input',
  imports: [ZenHint, ZenLabel, ZenIcon],
  templateUrl: './input.html',
  styleUrl: './input.scss',
  host: {
    '[attr.data-size]': 'size()',
    '[attr.data-surface]': 'surface()',
    '[attr.data-radius]': 'radius()',
  },
})
export class ZenInput extends ZenFormControl<string | number | null> {
  readonly value = model<string | number | null>('');
  readonly placeholder = input<string>('');
  readonly type = input<'text' | 'email' | 'url' | 'password' | 'number' | 'search' | 'time'>('text');
  readonly size = input<'sm' | 'md'>('md');
  readonly surface = input<'card' | 'sunken' | null>(null);
  readonly radius = input<'default' | '2xl'>('default');
  readonly step = input<string | number | null | undefined>(null);
  readonly min = input<string | number | null | undefined>(null);
  readonly max = input<string | number | null | undefined>(null);
  readonly maxLength = input<string | number | null | undefined>(null);
  readonly autofocus = input(false, { transform: booleanAttribute });
  readonly prefixIcon = input<string | null>(null);
  readonly suffixIcon = input<string | null>(null);
  readonly ariaLabel = input<string | null>(null);
  readonly clearLabel = input<string>('Clear');
  readonly clearable = input(false, { transform: booleanAttribute });

  readonly clear = output<void>();
  readonly inputElement = viewChild<ElementRef<HTMLInputElement>>('inputRef');

  protected readonly inputValue = computed(() => {
    const v = this.value();
    if (this.type() === 'time' && v === '24:00') return '00:00';
    return v ?? '';
  });

  protected readonly xIcon = XIcon;

  constructor() {
    super();
    effect(() => {
      if (this.autofocus()) {
        queueMicrotask(() => {
          const el = this.inputElement()?.nativeElement;
          el?.focus();
          el?.select();
        });
      }
    });
  }

  onNativeInput(rawVal: string): void {
    if (this.disabled()) return;
    if (this.type() === 'number') {
      const num = rawVal === '' ? null : Number(rawVal);
      this.onInput(num);
    } else {
      this.onInput(rawVal);
    }
  }

  onClear(): void {
    if (this.disabled()) return;
    this.onInput(this.type() === 'number' ? null : '');
    this.clear.emit();
  }
}
