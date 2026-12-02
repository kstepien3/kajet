import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, TemplateRef } from '@angular/core';
import type { ValidationError } from '@angular/forms/signals';
import { ZenHint } from '@ui/hint';

@Component({
  selector: 'zen-form-feedback',
  imports: [NgTemplateOutlet, ZenHint],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (shouldShowError()) {
      @for (error of errors(); track $index) {
        <zen-hint severity="error">
          @if (errorTemplate(); as tpl) {
            <ng-container *ngTemplateOutlet="tpl; context: { $implicit: error }" />
          } @else {
            {{ error.message }}
          }
        </zen-hint>
      }
    } @else if (warn()) {
      <zen-hint severity="warning">{{ warn() }}</zen-hint>
    } @else if (hint()) {
      <zen-hint>{{ hint() }}</zen-hint>
    }
  `,
})
export class ZenFormFeedback {
  readonly shouldShowError = input(false);
  readonly errors = input<readonly ValidationError.WithOptionalFieldTree[]>([]);
  readonly errorTemplate = input<TemplateRef<{ $implicit: ValidationError.WithOptionalFieldTree }> | undefined>(
    undefined
  );
  readonly warn = input('');
  readonly hint = input('');
}
