import { NgOptimizedImage } from '@angular/common';
import { Component, input } from '@angular/core';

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
  host: {
    '[attr.data-size]': 'size()',
  },
})
export class ZenAvatar {
  readonly src = input<string>('');
  readonly alt = input<string>('');
  readonly size = input<'sm' | 'md' | 'lg'>('md');
}
