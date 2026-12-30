import { Component, input } from '@angular/core';

import { ZenCard } from '@ui/card';
import { ZenIcon } from '@ui/icon';
import { ZenPageHeader } from '@ui/page-header';

@Component({
  selector: 'app-placeholder-page',
  imports: [ZenPageHeader, ZenCard, ZenIcon],
  templateUrl: './placeholder-page.html',
  styleUrl: './placeholder-page.scss',
})
export class PlaceholderPage {
  readonly title = input.required<string>();
  readonly subtitle = input.required<string>();
  readonly cardTitle = input.required<string>();
  readonly cardBody = input.required<string>();
  readonly icon = input.required<string>();
  readonly accent = input<'primary' | 'sage'>('primary');
}
