import { Component, input } from '@angular/core';

@Component({
  selector: 'zen-page-header',
  templateUrl: './page-header.html',
  styleUrl: './page-header.scss',
})
export class ZenPageHeader {
  readonly title = input<string>('');
  readonly subtitle = input<string>('');
}
