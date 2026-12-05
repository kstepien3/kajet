import { Component, input } from '@angular/core';
import { Field, FormField } from '@angular/forms/signals';
import { TranslocoPipe } from '@jsverse/transloco';
import type { Language, UnitSystem } from '@kajet/shared-contracts';
import { ZenSelect } from '@ui/select';

import { AppLanguage } from '@/core/translations';

@Component({
  selector: 'app-profile-preferences-section',
  templateUrl: './profile-preferences-section.html',
  styleUrl: './profile-preferences-section.scss',
  imports: [FormField, TranslocoPipe, ZenSelect],
})
export class ProfilePreferencesSection {
  readonly language = input.required<Field<Language>>();
  readonly unitSystem = input.required<Field<UnitSystem>>();

  protected readonly appLanguage = AppLanguage;
}
