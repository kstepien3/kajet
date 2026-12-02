import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'zen-focus',
  template: '<ng-content />',
  styleUrl: './focus.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ZenFocus {}
