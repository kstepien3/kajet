import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'zen-page-header',
  template: `
    <div class="page-header-container">
      <div class="page-header-heading">
        @if (title()) {
          <h1 class="page-header-title">{{ title() }}</h1>
        }
        @if (subtitle()) {
          <p class="page-header-subtitle">{{ subtitle() }}</p>
        }
      </div>
      <div class="page-header-actions">
        <ng-content select="[actions]" />
        <ng-content />
      </div>
    </div>
  `,
  styleUrl: './page-header.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ZenPageHeader {
  readonly title = input<string>('');
  readonly subtitle = input<string>('');
}
