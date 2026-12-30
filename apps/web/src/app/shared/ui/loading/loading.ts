import { Component, input } from '@angular/core';

import { ZenIcon, type ZenIconInput } from '@ui/icon';
import { LoaderCircleIcon } from '@ui/icon/icons';

/**
 * Overlay wrapper that dims its projected content while `loading` is true, keeping the content
 * mounted so the wrapper never changes size.
 */
@Component({
  selector: 'zen-loading',
  imports: [ZenIcon],
  templateUrl: './loading.html',
  styleUrl: './loading.scss',
  host: {
    '[attr.aria-busy]': 'loading()',
  },
})
export class ZenLoading {
  readonly loading = input.required<boolean>();
  readonly icon = input<ZenIconInput>(LoaderCircleIcon);
  readonly iconSize = input<number>(20);
  readonly label = input('');
}
