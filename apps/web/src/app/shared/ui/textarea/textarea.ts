import { Component, computed, input, model } from '@angular/core';

import { ZenFormControl } from '../form-control';
import { ZenHint } from '../hint';
import { ZenLabel } from '../label';

@Component({
  selector: 'zen-textarea',
  imports: [ZenHint, ZenLabel],
  templateUrl: './textarea.html',
  styleUrl: './textarea.scss',
  host: {
    '[attr.data-surface]': 'surface()',
  },
})
export class ZenTextarea extends ZenFormControl<string> {
  readonly value = model<string>('');
  readonly placeholder = input<string>('');
  readonly rows = input<number>(3);
  readonly maxLength = input<string | number | null | undefined>(null);
  readonly ariaLabel = input<string | null>(null);
  readonly surface = input<'card' | 'sunken' | null>(null);

  protected readonly textareaValue = computed(() => this.value() ?? '');

  onNativeInput(rawVal: string): void {
    if (this.disabled()) return;
    this.onInput(rawVal);
  }
}
