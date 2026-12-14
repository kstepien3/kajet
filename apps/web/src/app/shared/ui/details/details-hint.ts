import { Directive, inject, TemplateRef } from '@angular/core';

export interface ZenDetailsHintContext {
  $implicit: boolean;
  open: boolean;
  toggle: () => void;
}

@Directive({
  selector: 'ng-template[zenDetailsHint]',
})
export class ZenDetailsHint {
  readonly templateRef = inject<TemplateRef<ZenDetailsHintContext>>(TemplateRef);
}
