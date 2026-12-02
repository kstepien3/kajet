import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'zen-avatar',
  imports: [NgOptimizedImage],
  template: `
    @if (src()) {
      <img fill [alt]="alt()" [ngSrc]="src()" />
    } @else {
      <ng-content />
    }
  `,
  styleUrl: './avatar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ZenAvatar {
  readonly src = input<string>('');
  readonly alt = input<string>('');
}
