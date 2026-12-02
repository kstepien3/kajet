import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'zen-card',
  template: `
    <ng-content select="[card-header]" />
    <div class="zen-card-body">
      <ng-content select="[card-title]" />
      <ng-content select="[card-subtitle]" />
      <ng-content />
    </div>
    <div class="zen-card-footer"><ng-content select="[card-footer]" /></div>
  `,
  styleUrl: './card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.data-size]': 'size()',
    '[attr.data-variant]': 'variant()',
  },
})
export class ZenCard {
  readonly size = input<'sm' | 'md' | 'lg'>('md');
  readonly variant = input<'elevated' | 'outlined' | 'flat'>('elevated');
}
