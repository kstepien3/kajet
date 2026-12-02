import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

@Component({
  selector: 'zen-page-header',
  template: `
    <div class="page-header-container">
      <div class="page-header-heading">
        @if (breadcrumbs().length > 0) {
          <nav [attr.aria-label]="breadcrumbLabel()">
            <ol class="breadcrumbs-list">
              @for (crumb of breadcrumbs(); track crumb; let i = $index; let isLast = $last) {
                <li class="crumb-item">
                  @if (i > 0) {
                    <span aria-hidden="true" class="crumb-separator">/</span>
                  }
                  <span [class.crumb-active]="isLast">{{ crumb }}</span>
                </li>
              }
            </ol>
          </nav>
        }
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
  readonly segments = input<string[] | null>(null);
  readonly rootSegment = input<string>('');
  readonly title = input<string>('');
  readonly subtitle = input<string>('');
  readonly breadcrumbLabel = input<string>('Breadcrumb');

  protected readonly breadcrumbs = computed(() => {
    const custom = this.segments();
    if (custom && custom.length > 0) {
      return custom;
    }
    const root = this.rootSegment();
    const t = this.title();
    if (!root) {
      return [];
    }
    return t ? [root, t] : [root];
  });
}
