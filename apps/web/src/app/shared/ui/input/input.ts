import {
  booleanAttribute,
  Component,
  computed,
  effect,
  ElementRef,
  input,
  model,
  output,
  signal,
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
})
export class ZenInput extends ZenFormControl<string | number | null> {
  readonly value = model<string | number | null>('');
  readonly placeholder = input<string>('');
  readonly type = input<'text' | 'email' | 'url' | 'password' | 'number' | 'search' | 'time'>('text');
  readonly step = input<string | number | null | undefined>(null);
  readonly min = input<string | number | null | undefined>(null);
  readonly max = input<string | number | null | undefined>(null);
  readonly maxLength = input<string | number | null | undefined>(null);
  /** Native `inputmode` hint (e.g. `numeric`), so mobile keyboards match the expected input. */
  readonly inputmode = input<string | null>(null);
  readonly autofocus = input(false, { transform: booleanAttribute });
  readonly prefixIcon = input<string | null>(null);
  readonly suffixIcon = input<string | null>(null);
  readonly ariaLabel = input<string | null>(null);
  readonly clearLabel = input<string>('Clear');
  readonly clearable = input(false, { transform: booleanAttribute });
  /**
   * Message shown while the native control is in its "suffering from bad input"
   * state (e.g. a partially filled `time` input whose sanitized value is `''`).
   * Without this, partial entries silently submit as empty and lose data.
   */
  readonly badInputMessage = input<string>('');

  readonly clear = output<void>();
  readonly inputElement = viewChild<ElementRef<HTMLInputElement>>('inputRef');

  /**
   * Live `validity.badInput` flag of the native input; refreshed on every input event.
   * A plain public signal (like ZenChip's `selected`) — consumers only read it.
   */
  readonly nativeBadInput = signal(false);

  protected readonly showBadInputError = computed(() => this.nativeBadInput() && this.badInputMessage().length > 0);
  protected readonly showFieldError = computed(() => this.shouldShowError() || this.showBadInputError());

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
    this.syncNativeValidity();
    if (this.type() === 'number') {
      const num = rawVal === '' ? null : Number(rawVal);
      this.onInput(num);
    } else {
      this.onInput(rawVal);
    }
  }

  onClear(): void {
    if (this.disabled()) return;
    this.nativeBadInput.set(false);
    this.onInput(this.type() === 'number' ? null : '');
    this.clear.emit();
  }

  /**
   * Re-reads `validity.badInput` from the native element. Partial `time` entries
   * (e.g. minutes only) emit no `input` events at all in Chromium, so the blur
   * handler is what catches them before submit.
   */
  protected syncNativeValidity(): void {
    this.nativeBadInput.set(this.inputElement()?.nativeElement.validity.badInput ?? false);
  }
}
