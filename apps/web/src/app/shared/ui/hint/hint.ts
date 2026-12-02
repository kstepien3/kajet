import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type ZenHintSeverity = 'info' | 'warning' | 'error' | 'danger' | 'success' | 'neutral' | 'primary';

@Component({
  selector: 'zen-hint',
  template: '<ng-content />',
  styleUrl: './hint.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.data-severity]': 'severity()',
    '[attr.role]': 'severity() === "error" || severity() === "danger" ? "alert" : "status"',
  },
})
export class ZenHint {
  readonly severity = input<ZenHintSeverity>('neutral');
}
