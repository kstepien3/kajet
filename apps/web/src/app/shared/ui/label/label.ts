import { booleanAttribute, ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type ZenLabelSize = 'sm' | 'md' | 'lg';

@Component({
  selector: 'zen-label',
  template: `
    <label [attr.for]="targetId()">
      <ng-content />
      @if (required()) {
        <span aria-hidden="true" class="required">*</span>
      }
    </label>
  `,
  styleUrl: './label.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.data-size]': 'size()',
    '[attr.data-disabled]': 'disabled() ? "" : null',
  },
})
export class ZenLabel {
  readonly for = input<string>('');
  readonly id = input<string>('');
  readonly required = input(false, { transform: booleanAttribute });
  readonly size = input<ZenLabelSize>('md');
  readonly disabled = input(false, { transform: booleanAttribute });

  protected readonly targetId = computed(() => this.for() || this.id());
}
