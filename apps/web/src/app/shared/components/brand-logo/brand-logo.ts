import { NgTemplateOutlet } from '@angular/common';
import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';

@Component({
  selector: 'app-brand-logo',
  templateUrl: './brand-logo.html',
  styleUrl: './brand-logo.scss',
  imports: [NgTemplateOutlet, RouterLink, TranslocoPipe],
})
export class KajetBrandLogo {
  readonly size = input<number>(32);
  readonly link = input<string | null>('/');
}
