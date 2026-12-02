import {
  booleanAttribute,
  computed,
  contentChild,
  Directive,
  input,
  ModelSignal,
  output,
  TemplateRef,
} from '@angular/core';
import type { ValidationError } from '@angular/forms/signals';
import { FormValueControl } from '@angular/forms/signals';

let nextUniqueId = 0;

@Directive({
  host: {
    '[attr.id]': 'null',
    '(focusout)': 'touch.emit()',
  },
})
export abstract class ZenFormControl<Value> implements FormValueControl<Value> {
  readonly id = input<string>(`zen-control-${nextUniqueId++}`);
  readonly label = input<string>('');
  readonly hint = input<string>('');
  readonly warn = input<string>('');
  readonly describedBy = input<string | null>(null);

  readonly errorTemplate = contentChild<TemplateRef<{ $implicit: ValidationError.WithOptionalFieldTree }>>('error');

  readonly errors = input<readonly ValidationError.WithOptionalFieldTree[]>([]);
  readonly disabled = input(false);
  readonly readonly = input(false, { transform: booleanAttribute });
  readonly hidden = input<boolean>(false);
  readonly invalid = input<boolean>(false);
  readonly pending = input<boolean>(false);
  readonly touched = input<boolean>(false);
  readonly dirty = input(false);
  readonly name = input('');
  readonly required = input(false, { transform: booleanAttribute });
  readonly touch = output<void>();

  readonly shouldShowError = computed(() => {
    return this.invalid() && (this.touched() || this.dirty()) && this.errors().length > 0;
  });

  abstract readonly value: ModelSignal<Value>;

  focus(_options?: FocusOptions): void {
    // Default no-op for FormValueControl contract
  }

  reset(): void {
    // Default no-op for FormValueControl contract
  }

  onInput(value: Value): void {
    if (this.disabled()) return;

    this.value.set(value);
  }
}
