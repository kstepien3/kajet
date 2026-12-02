import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ZenCard } from '@ui/card';
import { ZenIcon } from '@ui/icon';
import { ZenPageHeader } from '@ui/page-header';

@Component({
  selector: 'app-placeholder-page',
  imports: [ZenPageHeader, ZenCard, ZenIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="feature-placeholder">
      <zen-page-header [rootSegment]="rootSegment()" [subtitle]="subtitle()" [title]="title()">
        <ng-content select="[actions]" />
      </zen-page-header>

      <zen-card size="lg">
        <div class="placeholder-body">
          <span class="placeholder-icon" [attr.data-accent]="accent()">
            <zen-icon [icon]="icon()" [size]="28" />
          </span>
          <h2 card-title>{{ cardTitle() }}</h2>
          <p card-subtitle>{{ cardBody() }}</p>
        </div>
      </zen-card>
    </div>
  `,
  styles: [
    `
      .feature-placeholder {
        display: flex;
        flex-direction: column;
        gap: 1.5rem;
      }

      .placeholder-body {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 0.625rem;
      }

      .placeholder-icon {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 3rem;
        height: 3rem;
        border-radius: var(--radius-lg, 0.625rem);
        background: color-mix(in srgb, var(--primary) 12%, transparent);
        color: var(--primary);

        &[data-accent='sage'] {
          background: color-mix(in srgb, var(--sage) 14%, transparent);
          color: var(--sage);
        }
      }
    `,
  ],
})
export class PlaceholderPage {
  readonly rootSegment = input.required<string>();
  readonly title = input.required<string>();
  readonly subtitle = input.required<string>();
  readonly cardTitle = input.required<string>();
  readonly cardBody = input.required<string>();
  readonly icon = input.required<string>();
  readonly accent = input<'primary' | 'sage'>('primary');
}
