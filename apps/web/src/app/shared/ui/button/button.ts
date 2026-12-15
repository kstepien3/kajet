import { Component, ElementRef, inject, input } from '@angular/core';

@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'button[zen-button], button[zen-btn], a[zen-button], a[zen-btn]',
  template: '<ng-content />',
  styleUrl: './button.scss',
  host: {
    '[attr.type]': 'isAnchor ? null : type()',
    '[attr.data-size]': 'size()',
    '[attr.data-variant]': 'variant()',
    '[attr.data-color]': 'color()',
    '[attr.data-shape]': 'shape()',
    '[attr.data-surface]': 'surface()',
  },
})
export class ZenButton {
  readonly type = input<'button' | 'submit' | 'reset'>('button');
  readonly size = input<'sm' | 'md' | 'lg' | 'xl'>('md');
  readonly color = input<'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info'>('neutral');
  readonly variant = input<'solid' | 'outline' | 'filled' | 'ghost' | 'link' | 'surface' | 'subtle'>('solid');
  readonly shape = input<'default' | 'square' | 'circle'>('default');
  readonly surface = input<'card' | 'sunken'>('card');

  protected readonly isAnchor = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement.tagName.toLowerCase() === 'a';
}
