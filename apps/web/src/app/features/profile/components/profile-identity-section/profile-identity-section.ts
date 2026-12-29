import { Component, input } from '@angular/core';
import { Field, FormField } from '@angular/forms/signals';
import { TranslocoPipe } from '@jsverse/transloco';

import { ZenInput } from '@ui/input';

@Component({
  selector: 'app-profile-identity-section',
  templateUrl: './profile-identity-section.html',
  styleUrl: './profile-identity-section.scss',
  imports: [FormField, TranslocoPipe, ZenInput],
})
export class ProfileIdentitySection {
  readonly displayName = input.required<Field<string>>();
}
